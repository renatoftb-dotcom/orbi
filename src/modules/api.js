// v2 PostgreSQL — Sprint 2
// ═══════════════════════════════════════════════════════════════
// VICKE — API Client
// Centraliza comunicação HTTP com o backend. Todas as chamadas:
// - Enviam Authorization header automático (lê vicke-token do localStorage)
// - Tratam 401 com auto-logout (flag anti-cascata evita N reloads)
// - Retornam data desembrulhado (ou lançam Error em caso de falha)
// ═══════════════════════════════════════════════════════════════

// API_URL vem de shared.jsx (que lê VITE_API_URL ou usa fallback prod).
// Mantemos esta referência local pra não importar shared em cada chamada.
const _API_URL = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL)
  || "https://orbi-production-5f5c.up.railway.app";

// Flag pra evitar múltiplos reloads em cascata quando várias requisições
// retornam 401 ao mesmo tempo (ex: loadAllData faz 8 chamadas em paralelo)
let _sessionExpiredHandled = false;

async function req(method, path, body) {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("vicke-token") : null;
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${_API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  // Handler global de 401: token expirado/inválido → limpa e volta pra login.
  // Não aplicamos isto a /auth/login (onde 401 significa senha errada).
  if (res.status === 401 && !path.startsWith("/auth/")) {
    if (!_sessionExpiredHandled) {
      _sessionExpiredHandled = true;
      try {
        localStorage.removeItem("vicke-token");
        localStorage.removeItem("vicke-user");
      } catch {}
      if (typeof location !== "undefined") location.reload();
    }
    throw new Error("Sessão expirada — faça login novamente");
  }

  const json = await res.json();
  if (!json.ok) {
    // Anexa status e tipo no Error pra que componentes possam distinguir
    // "sem permissão" (403) de outros erros e mostrar mensagem específica.
    // Ex: PainelEmpresas mostra "você não é master" em vez de erro genérico.
    const erro = new Error(json.error || "Erro na API");
    erro.status = res.status;
    erro.code   = res.status === 403 ? "FORBIDDEN" : res.status === 409 ? "CONFLITO" : "API_ERROR";
    // 409: o servidor manda junto o registro como está agora, para juntar
    if (json.conflito) { erro.conflito = true; erro.atual = json.data; }
    throw erro;
  }
  return json.data;
}

const get  = (path)        => req("GET",    path);
const post = (path, body)  => req("POST",   path, body);
const put  = (path, body)  => req("PUT",    path, body);
const del  = (path)        => req("DELETE", path);

// ── API pública ────────────────────────────────────────────────
const api = {
  clientes: {
    list:   ()       => get("/api/clientes"),
    get:    (id)     => get(`/api/clientes/${id}`),
    save:   (c)      => post("/api/clientes", c),
    update: (id, c)  => put(`/api/clientes/${id}`, c),
    delete: (id)     => del(`/api/clientes/${id}`),
    // Acesso do cliente final à obra dele (login próprio, perfil "cliente").
    acesso: {
      get:      (id)         => get(`/api/clientes/${id}/acesso`),
      criar:    (id, email)  => post(`/api/clientes/${id}/acesso`, { email }),
      ativar:   (id, ativo)  => put(`/api/clientes/${id}/acesso`, { ativo }),
      resetar:  (id)         => put(`/api/clientes/${id}/acesso`, { resetarSenha: true }),
      // entra como o cliente: o servidor devolve um token de visita de 2h
      entrar:   (id)         => post(`/api/clientes/${id}/acesso/entrar`, {}),
    },
  },

  // Investidores do empreendimento (mútuo): o login de cada um ao portal.
  investidores: {
    acesso: {
      get:     (cid, inv)        => get(`/api/clientes/${cid}/investidores/${inv}/acesso`),
      // senha provisória digitada pelo escritório; emTeste: entra sem trocar
      criar:   (cid, inv, email, senha, emTeste) => post(`/api/clientes/${cid}/investidores/${inv}/acesso`, { email, senha, emTeste: !!emTeste }),
      ativar:  (cid, inv, ativo) => put(`/api/clientes/${cid}/investidores/${inv}/acesso`, { ativo }),
      emTeste: (cid, inv, emTeste) => put(`/api/clientes/${cid}/investidores/${inv}/acesso`, { emTeste: !!emTeste }),
      resetar: (cid, inv, senha) => put(`/api/clientes/${cid}/investidores/${inv}/acesso`, { resetarSenha: true, ...(senha ? { senha } : {}) }),
      // apaga o login do investidor (simulação ou investidor excluído)
      apagar:  (cid, inv) => del(`/api/clientes/${cid}/investidores/${inv}/acesso`),
    },
    // o portal exatamente como o investidor vê (só admin do escritório)
    portal: (cid, inv) => get(`/api/clientes/${cid}/investidores/${inv}/portal`),
  },
  // O que o investidor logado vê (só o portal dele).
  investidor: {
    portal: () => get("/api/investidor/portal"),
    // o investidor completa RG, endereço, telefone e a conta para a devolução
    dados: (d) => put("/api/investidor/dados", d),
    // leu o contrato e a nota: { aprovado: true } ou { aprovado: false, mensagem }
    aprovacao: (d) => post("/api/investidor/aprovacao", d),
    // a transferência feita: data, valor e o comprovante (multipart)
    deposito: async ({ arquivo, data, valor }) => {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("vicke-token") : null;
      const fd = new FormData();
      fd.append("arquivo", arquivo, arquivo.name || "comprovante");
      if (data) fd.append("data", data);
      if (valor) fd.append("valor", String(valor));
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${_API_URL}/api/investidor/deposito`, { method: "POST", headers, body: fd });
      const json = await res.json().catch(() => ({ ok: false, error: "Não consegui enviar o comprovante." }));
      if (!json.ok) { const e = new Error(json.error || "Não consegui enviar o comprovante."); e.status = res.status; throw e; }
      return json.data;
    },
  },

  fornecedores: {
    list:   ()       => get("/api/fornecedores"),
    save:   (f)      => post("/api/fornecedores", f),
    update: (id, f)  => put(`/api/fornecedores/${id}`, f),
    delete: (id)     => del(`/api/fornecedores/${id}`),
  },

  materiais: {
    list:   ()       => get("/api/materiais"),
    save:   (m)      => post("/api/materiais", m),
    delete: (id)     => del(`/api/materiais/${id}`),
  },

  obras: {
    list:   ()       => get("/api/obras"),
    save:   (o)      => post("/api/obras", o),
    delete: (id)     => del(`/api/obras/${id}`),
  },

  // Projetar: o desenho de cada projeto (paredes, pavimentos, estrutura…)
  projetosDesenho: {
    list:   ()       => get("/api/projetos-desenho"),
    save:   (p)      => post("/api/projetos-desenho", p),
    delete: (id)     => del(`/api/projetos-desenho/${encodeURIComponent(id)}`),
  },

  lancamentos: {
    list:   ()       => get("/api/lancamentos"),
    save:   (l)      => post("/api/lancamentos", l),
    // Importação da planilha do escritório: vai em lotes, não um a um.
    batch:  (lista)  => post("/api/lancamentos/batch", { lancamentos: lista }),
    delete: (id)     => del(`/api/lancamentos/${id}`),
  },

  orcamentos: {
    list:       (clienteId) => get(`/api/orcamentos${clienteId ? `?clienteId=${clienteId}` : ""}`),
    save:       (o)         => post("/api/orcamentos", o),
    update:     (id, o)     => put(`/api/orcamentos/${id}`, o),
    delete:     (id)        => del(`/api/orcamentos/${id}`),
    get:        (id)        => get(`/api/orcamentos/${id}`),
    // Documentação do serviço (orçamento ganho): uma ação por vez, aplicada
    // no servidor em cima do gravado. Volta { documentacao, _versao }.
    documentacao: (id, acao) => post(`/api/orcamentos/${id}/documentacao`, acao),
  },

  // Briefing do cliente (formulário por link). O preenchimento pelo cliente
  // é público e fica em briefing.jsx; aqui, o lado do escritório.
  // Convite para o prestador se cadastrar sozinho (um link por escritório)
  prestadorConvites: {
    atual:    () => get("/api/prestador-convites"),
    gerar:    () => post("/api/prestador-convites", {}),
    desligar: () => del("/api/prestador-convites"),
  },

  // Portal do empreiteiro: um link por empreiteiro, com as obras liberadas
  portalEmpreiteiros: {
    list:    ()               => get("/api/portal-empreiteiros"),
    criar:   (fornecedorId)   => post("/api/portal-empreiteiros", { fornecedorId }),
    obras:   (token, obras, etapasPorObra) => put(`/api/portal-empreiteiros/${encodeURIComponent(token)}`, etapasPorObra ? { obras, etapasPorObra } : { obras }),
    resumo:  ()               => get("/api/portal-empreiteiros/resumo"),
    revogar: (token)          => del(`/api/portal-empreiteiros/${encodeURIComponent(token)}`),
    orcamentosDaObra: (obraId) => get(`/api/portal-empreiteiros/obra/${encodeURIComponent(obraId)}`),
    modelo3d:        (obraId)  => get(`/api/portal-empreiteiros/obra/${encodeURIComponent(obraId)}/modelo3d`),
    mandarModelo3d:  (obraId, modelo, projetoId) => post(`/api/portal-empreiteiros/obra/${encodeURIComponent(obraId)}/modelo3d`, { modelo, projetoId }),
    apagarModelo3d:  (obraId)  => del(`/api/portal-empreiteiros/obra/${encodeURIComponent(obraId)}/modelo3d`),
  },

  briefings: {
    list:  ()             => get("/api/briefings"),
    criar: (orcId)        => post("/api/briefings", { orcId }),
    acao:  (token, acao)  => put(`/api/briefings/${encodeURIComponent(token)}`, { acao }),
  },

  receitas: {
    list:           (filtros)    => get(`/api/receitas${filtros ? `?${new URLSearchParams(filtros)}` : ""}`),
    save:           (r)          => post("/api/receitas", r),
    batch:          (receitas)   => post("/api/receitas/batch", { receitas }),
    delete:         (id)         => del(`/api/receitas/${id}`),
    deleteByOrc:    (orcId)      => del(`/api/receitas/por-orcamento/${orcId}`),
  },

  // Escritório agora inclui logo no mesmo payload (get/save atômicos).
  // O backend separa internamente: logo vai pra coluna dedicada, resto
  // pro JSONB. Pro frontend, é um objeto só.
  escritorio: {
    get:    ()  => get("/api/escritorio"),
    save:   (e) => put("/api/escritorio", e),
    // memorial descritivo de acabamentos que o escritório reaproveita (só md_*)
    memorialPadrao: (m) => put("/api/escritorio/memorial-padrao", { memorial: m }),
  },

  // Logo continua disponível via endpoint dedicado (compat), mas
  // a rota /api/escritorio também retorna logo junto — preferir ela
  // nos fluxos de boot/carregamento pra evitar request extra.
  logo: {
    get:    ()     => get("/api/logo"),
    save:   (data) => put("/api/logo", { data }),
    clear:  ()     => put("/api/logo", { data: null }),
  },

  // ── UPLOADS (Cloudinary) ────────────────────────────────────
  // Substituirá gradualmente o padrão antigo de base64 no Postgres.
  // 3 categorias: 'logo', 'capa_escritorio', 'imagem_projeto'.
  // Limites por categoria checados no backend; frontend valida tamanho
  // antes pra dar feedback rápido.
  uploads: {
    // Envia File/Blob via multipart. Retorna { url, public_id, width, height, bytes, formato }.
    // Diferente das outras chamadas: NÃO usa req() porque precisa de FormData
    // (multipart) em vez de JSON. Token vai no header como sempre.
    send: async (arquivo, categoria) => {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("vicke-token") : null;
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      fd.append("categoria", categoria);
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      // NÃO seta Content-Type — o browser monta o boundary do multipart sozinho.
      const res = await fetch(`${_API_URL}/api/uploads`, {
        method: "POST",
        headers,
        body: fd,
      });
      if (res.status === 401 && !_sessionExpiredHandled) {
        _sessionExpiredHandled = true;
        try { localStorage.removeItem("vicke-token"); localStorage.removeItem("vicke-user"); } catch {}
        if (typeof location !== "undefined") location.reload();
        throw new Error("Sessão expirada — faça login novamente");
      }
      const json = await res.json();
      if (!json.ok) {
        const erro = new Error(json.error || "Erro no upload");
        erro.status = res.status;
        throw erro;
      }
      return json.data;
    },
    // Remove imagem pelo public_id (do Cloudinary + marca inativa no log).
    remove: (public_id) => req("DELETE", "/api/uploads", { public_id }),
    // Lista uploads ativos da empresa (debug/admin). Retorna { uploads, quotas }.
    list:   (categoria) => get(`/api/uploads${categoria ? `?categoria=${encodeURIComponent(categoria)}` : ""}`),
  },

  // ── IA: leitura do orçamento da loja e do pedido do pedreiro ──
  // Só para os escritórios liberados no servidor. Quando falha, o erro traz
  // `motivo` ("token", "limite", "nao_liberada"...) e quem chamou decide cair
  // no leitor por regras.
  //
  // A leitura roda em segundo plano no servidor: o envio responde na hora
  // com o número da leitura, e daqui se pergunta de tempos em tempos como
  // ela está. Assim um orçamento de várias páginas pode levar os minutos que
  // precisar, e uma queda de sinal no meio não perde nada — a próxima
  // pergunta pega de onde parou.
  ia: {
    status: () => get("/api/ia/status"),
    _INTERVALO_MS: 1500,
    _TEMPO_MAX_MS: 6 * 60 * 1000,        // o servidor desiste em 5; aqui, um pouco depois
    _SEM_SINAL_MAX_MS: 90 * 1000,         // quanto tempo sem conseguir perguntar antes de desistir

    _cabecalho: () => {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("vicke-token") : null;
      return token ? { Authorization: `Bearer ${token}` } : {};
    },

    _erroDe: (res, json, oque) => {
      // Resposta que nem JSON é costuma ser rota que não existe no servidor
      // publicado (404) ou queda (502). Dizer o código evita caçar fantasma.
      const erro = new Error((json && json.error) || `O servidor respondeu erro ${res ? res.status : "?"} na leitura ${oque}.`);
      erro.status = res ? res.status : 0;
      erro.motivo = (json && json.motivo) || "falha";
      return erro;
    },

    // Abre a leitura e acompanha até o fim. aoProgresso recebe
    // { etapa, itens, decorridoMs } a cada pergunta.
    // opts.tempoMaxMs: leituras grandes (a leitura por campos espera até 13 min)
    _ler: async (rota, fd, oque, aoProgresso, opts) => {
      const tempoMax = (opts && opts.tempoMaxMs) || api.ia._TEMPO_MAX_MS;
      fd.append("modo", "fila");
      let res, json = null;
      // Sem resposta nenhuma quase sempre é o servidor reiniciando (cada
      // publicação no Railway derruba o processo por alguns segundos) ou o
      // sinal piscando. Tenta de novo sozinho antes de desistir.
      const esperas = [3000, 6000, 10000];
      const comecouEnvio = Date.now();
      for (let tentativa = 0; ; tentativa++) {
        try {
          res = await fetch(`${_API_URL}${rota}`, { method: "POST", headers: api.ia._cabecalho(), body: fd });
          try { json = await res.json(); } catch (e) { json = null; }
          break;
        } catch (e) {
          if (tentativa >= esperas.length) {
            const erro = new Error("Não consegui falar com o servidor — tentei 4 vezes em 20 segundos. Ele pode estar reiniciando depois de uma publicação; espere um minuto e tente de novo.");
            erro.motivo = "rede"; throw erro;
          }
          if (typeof aoProgresso === "function") aoProgresso({ etapa: "reconectando", itens: null, decorridoMs: Date.now() - comecouEnvio });
          await new Promise((z) => setTimeout(z, esperas[tentativa]));
        }
      }
      if (!json || !json.ok) throw api.ia._erroDe(res, json, oque);
      // servidor antigo, sem fila: a resposta já é o resultado
      if (!json.data || !json.data.leituraId) return json.data;

      const id = json.data.leituraId;
      const comecou = Date.now();
      let semSinalDesde = null;
      for (;;) {
        await new Promise((z) => setTimeout(z, api.ia._INTERVALO_MS));
        if (Date.now() - comecou > tempoMax) {
          const erro = new Error(`A leitura ${oque} passou de ${Math.round(tempoMax / 60000)} minutos.`);
          erro.motivo = "tempo"; throw erro;
        }
        let r = null, j = null;
        try {
          r = await fetch(`${_API_URL}/api/ia/leituras/${encodeURIComponent(id)}`, { headers: api.ia._cabecalho() });
          try { j = await r.json(); } catch (e) { j = null; }
        } catch (e) {
          // sem sinal: continua tentando por um tempo — a leitura segue no servidor
          if (!semSinalDesde) semSinalDesde = Date.now();
          if (Date.now() - semSinalDesde > api.ia._SEM_SINAL_MAX_MS) {
            const erro = new Error("Fiquei sem conexão com o servidor por muito tempo durante a leitura."); erro.motivo = "rede"; throw erro;
          }
          if (typeof aoProgresso === "function") aoProgresso({ etapa: "sem_sinal", itens: null, decorridoMs: Date.now() - comecou });
          continue;
        }
        semSinalDesde = null;
        if (!j || !j.ok) throw api.ia._erroDe(r, j, oque);
        const d = j.data || {};
        if (typeof aoProgresso === "function") aoProgresso({ etapa: d.etapa, itens: d.itens, decorridoMs: d.decorridoMs });
        if (d.estado === "pronto") return d.resultado;
        if (d.estado === "erro") {
          const erro = new Error(d.erro || `A IA não conseguiu fazer a leitura ${oque}.`); erro.motivo = d.motivo || "falha"; throw erro;
        }
      }
    },

    // IFC importado: a lista dos tipos de peça (o arquivo não sobe) e até duas
    // imagens da conferência → { sugestoes: [{ chave, destino, material, motivo, certeza }], resumo }
    revisarIfc: async ({ tipos, diferencas, deFora, imagens }, aoProgresso) => {
      const fd = new FormData();
      (imagens || []).slice(0, 2).forEach((b, i) => fd.append("imagens", b, `ifc-${i + 1}.jpg`));
      fd.append("estado", JSON.stringify({ tipos, diferencas, deFora }));
      return api.ia._ler("/api/ia/revisar-ifc", fd, "da importação", aoProgresso);
    },

    // Imagem realista da fachada, a partir do 3D do Projetar
    imagens: {
      status: () => get("/api/ia/imagens/status"),
      lista: (projetoId) => get(`/api/ia/imagens?projeto=${encodeURIComponent(projetoId)}`),
      excluir: (id) => del(`/api/ia/imagens/${encodeURIComponent(id)}`),
      // quatro folhas com 16 vistas numeradas → { opcoes: [{ vista: 1 a 8, altura: "olhos" | "alta", motivo }] }, da melhor para a pior
      melhorAngulo: async (folhas) => { const fd = new FormData(); folhas.forEach((f, i) => fd.append("folhas", f, `vistas-${i + 1}.jpg`)); return api.ia._ler("/api/ia/imagens/angulo", fd, "do ângulo"); },
      ajustar: async (id, texto, aoProgresso, materiais, troca) => { const fd = new FormData(); fd.append("texto", texto || ""); fd.append("troca", JSON.stringify(troca || {})); for (const m of materiais || []) { fd.append("materiais", m.blob, m.id + ".jpg"); fd.append("materiaisDe", m.id); } return api.ia._ler(`/api/ia/imagens/${encodeURIComponent(id)}/ajustar`, fd, "do ajuste", aoProgresso, { tempoMaxMs: 15 * 60 * 1000 }); },
      gerar: async ({ captura, referencia, materiais, projeto, fatos, opcoes, proporcao }, aoProgresso) => {
        const fd = new FormData();
        fd.append("captura", captura, "3d.jpg"); if (referencia) fd.append("referencia", referencia, "referencia.jpg"); for (const m of materiais || []) { fd.append("materiais", m.blob, m.id + ".jpg"); fd.append("materiaisDe", m.id); }
        fd.append("projeto", projeto); fd.append("proporcao", proporcao);
        fd.append("fatos", JSON.stringify(fatos || {})); fd.append("opcoes", JSON.stringify(opcoes || {}));
        return api.ia._ler("/api/ia/imagens", fd, "da imagem", aoProgresso, { tempoMaxMs: 15 * 60 * 1000 }); // análise, geração, conferência e correção
      },
    },

    // O pedido pode vir como texto colado, como arquivo, ou os dois.
    lerPedido: async ({ arquivo, texto }, aoProgresso) => {
      const fd = new FormData();
      if (arquivo) fd.append("arquivo", arquivo);
      fd.append("texto", texto || "");
      return api.ia._ler("/api/ia/ler-pedido", fd, "do pedido", aoProgresso);
    },

    // Qualquer papel de despesa: nota, comprovante, cupom, recibo, foto.
    // Volta { documentos: [...] } — um por papel achado no arquivo.
    lerDocumento: async (arquivo, aoProgresso, texto) => {
      const fd = new FormData();
      if (arquivo) fd.append("arquivo", arquivo);
      if (texto) fd.append("texto", texto);
      return api.ia._ler("/api/ia/ler-documento", fd, "do papel", aoProgresso);
    },

    // Documentos do cliente (cartão CNPJ, RG, CPF, print de conversa): até 6
    // arquivos e o texto colado. Volta { cadastro: {...} } para a tela conferir.
    lerCadastro: async ({ arquivos, texto }, aoProgresso) => {
      const fd = new FormData();
      for (const a of arquivos || []) fd.append("arquivos", a, a.name || "documento");
      if (texto) fd.append("texto", texto);
      return api.ia._ler("/api/ia/ler-cadastro", fd, "dos documentos", aoProgresso);
    },

    // Boletos das parcelas: até 12 arquivos; a IA separa cada boleto e lê a
    // linha digitável (o servidor confere os dígitos). Volta { boletos: [...] }.
    lerBoletos: async ({ arquivos }, aoProgresso) => {
      const fd = new FormData();
      for (const a of arquivos || []) fd.append("arquivos", a, a.name || "boleto");
      return api.ia._ler("/api/ia/ler-boletos", fd, "dos boletos", aoProgresso);
    },

    // Papéis da obra (projeto, alvará, memorial, ART/RRT, contrato, print):
    // até 6 arquivos e o texto colado. Volta { obra: {...} } para a tela conferir.
    lerObra: async ({ arquivos, texto }, aoProgresso) => {
      const fd = new FormData();
      for (const a of arquivos || []) fd.append("arquivos", a, a.name || "arquivo");
      if (texto) fd.append("texto", texto);
      return api.ia._ler("/api/ia/ler-obra", fd, "dos papéis da obra", aoProgresso);
    },

    // Projeto (pranchas) de um serviço: conjunto e unidades com áreas e
    // fração ideal. Volta { projeto: { conjunto, unidades, documentos } }.
    // Leitura por campos (incorporação): a miniatura da prancha → rotação e
    // regiões; depois os recortes + alvará + matrícula → campos com confiança
    regioesDoProjeto: async (imagem, aoProgresso) => {
      const fd = new FormData();
      fd.append("imagem", imagem, "prancha.jpg");
      return api.ia._ler("/api/ia/projeto-regioes", fd, "da prancha", aoProgresso);
    },
    lerCampos: async ({ visao, imagens, projeto, alvara, matricula, outros, campos, camposDaUnidade, unidadesEsperadas, foco, rapido }, aoProgresso) => {
      const fd = new FormData();
      if (visao) fd.append("visao", visao, "visao.jpg");
      (imagens || []).forEach((im, i) => fd.append("imagens", im.blob, `recorte-${i + 1}.jpg`));
      if (projeto) fd.append("projeto", projeto);
      if (alvara) fd.append("alvara", alvara);
      if (matricula) fd.append("matricula", matricula);
      // os demais documentos das peças: { file, nome, legenda }
      const os = (outros || []).filter((o) => o && o.file).slice(0, 8);
      os.forEach((o) => fd.append("outros", o.file));
      fd.append("estado", JSON.stringify({ ...(foco ? { foco } : {}), ...(rapido ? { rapido: true } : {}), outros: os.map((o) => ({ nome: o.nome || "", legenda: o.legenda || "" })), legendas: (imagens || []).map((im) => im.legenda || ""), nomes: (imagens || []).map((im, i) => im.nome || `R${i + 1}`), campos: campos || [], camposDaUnidade: camposDaUnidade || [],
        ...(Number(unidadesEsperadas) > 0 ? { unidadesEsperadas: Number(unidadesEsperadas) } : {}) }));
      // em rodadas, como o agente do chat: até 6 rodadas de até 8 min cada
      return api.ia._ler("/api/ia/ler-campos", fd, "dos documentos", aoProgresso, { tempoMaxMs: 40 * 60 * 1000 });
    },
    // O parecer do pacote a partir do que cada documento trouxe (sem arquivo)
    diagnostico: async ({ fatos, divergencias, achados, modeloId, servico }, aoProgresso) => {
      const fd = new FormData();
      // achados: a conferência do VICKE (regras em código) — a IA explica, não decide
      fd.append("estado", JSON.stringify({ fatos: fatos || {}, divergencias: divergencias || [], achados: achados || [], modeloId: modeloId || "", servico: servico || "" }));
      return api.ia._ler("/api/ia/diagnostico", fd, "do diagnóstico", aoProgresso, { tempoMaxMs: 10 * 60 * 1000 });
    },
    // a nota de devolução do cartório (arquivos e/ou o texto colado) → { nota: { protocolo, datas, exigencias } }
    notaDevolucao: async ({ arquivos, texto }, aoProgresso) => {
      const fd = new FormData();
      for (const a of arquivos || []) fd.append("arquivos", a, a.name || "nota");
      if (texto) fd.append("texto", texto);
      return api.ia._ler("/api/ia/nota-devolucao", fd, "da nota de devolução", aoProgresso);
    },
    lerProjeto: async (arquivo, aoProgresso) => {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      return api.ia._ler("/api/ia/ler-projeto", fd, "do projeto", aoProgresso);
    },

    // Pedido escrito na janela "Diversos" do orçamento: volta { diversos:
    // { servicos: [{ id, valor }], valorUnico, total, mensagem, duvida } }.
    comandoDiversos: async ({ pedido, catalogo, atual }, aoProgresso) => {
      const fd = new FormData();
      fd.append("pedido", pedido || "");
      fd.append("estado", JSON.stringify({ catalogo: catalogo || [], atual: atual || {} }));
      return api.ia._ler("/api/ia/diversos", fd, "do pedido", aoProgresso);
    },

    // Pedido escrito na tela "Pagamento por etapa": volta { pagamento: {
    // etapasArquitetura: [{ id, pct }], divisoes: [{ linhaId, etapas: [{ nome, pct }] }], mensagem, duvida } }.
    comandoPagamento: async ({ pedido, linhas }, aoProgresso) => {
      const fd = new FormData();
      fd.append("pedido", pedido || "");
      fd.append("estado", JSON.stringify({ linhas: linhas || [] }));
      return api.ia._ler("/api/ia/pagamento-etapas", fd, "do pedido", aoProgresso);
    },

    // Condições do contrato escritas pelo escritório: volta { contrato: {
    // condicoes: [{ clausula, titulo, substitui, texto }], observacoes, mensagem } }.
    // Com rascunho + historico, é um ajuste da conversa: volta a lista inteira atualizada.
    // Assistente do imóvel: conversa e ações propostas (nada é gravado aqui)
    comandoImovel: async ({ pedido, contexto, historico }, aoProgresso) => {
      const fd = new FormData();
      fd.append("pedido", pedido || "");
      fd.append("estado", JSON.stringify({ contexto: contexto || {}, historico: historico || [] }));
      return api.ia._ler("/api/ia/imovel", fd, "da resposta", aoProgresso);
    },
    comandoContrato: async ({ pedido, clausulas, contexto, rascunho, historico, alteracao }, aoProgresso) => {
      const fd = new FormData();
      fd.append("pedido", pedido || "");
      fd.append("estado", JSON.stringify({ clausulas: clausulas || [], contexto: contexto || {}, rascunho: rascunho || [], historico: historico || [], ...(alteracao ? { alteracao: true } : {}) }));
      return api.ia._ler("/api/ia/contrato-condicoes", fd, "das condições", aoProgresso);
    },

    lerOrcamento: async (arquivo, itens, aoProgresso) => {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      fd.append("itens", JSON.stringify(itens || []));
      return api.ia._ler("/api/ia/ler-orcamento", fd, "do orçamento", aoProgresso);
    },
  },

  config: {
    get:  (chave)        => get(`/api/config/${chave}`),
    save: (chave, dados) => put(`/api/config/${chave}`, dados),
  },

  // ── ADMIN (só master) ──────────────────────────────────────
  admin: {
    empresas: {
      list:   ()           => get("/admin/empresas"),
      get:    (id)         => get(`/admin/empresas/${id}`),
      save:   (e)          => post("/admin/empresas", e),
      update: (id, e)      => put(`/admin/empresas/${id}`, e),
      delete: (id)         => del(`/admin/empresas/${id}`),
    },
    usuarios: {
      list:       ()           => get("/admin/usuarios"),
      save:       (u)          => post("/admin/usuarios", u),
      update:     (id, u)      => put(`/admin/usuarios/${id}`, u),
      delete:     (id)         => del(`/admin/usuarios/${id}`),
      // Reset administrativo: gera senha aleatória, retorna em texto puro.
      // Master pode resetar qualquer usuário (qualquer empresa). Backend
      // bloqueia self-reset (use /auth/trocar-senha pra trocar a própria).
      resetSenha: (id)         => post(`/admin/usuarios/${id}/reset-senha`),
    },
    mensagens: {
      // Caixa de email do Master (Sprint 3 Bloco E).
      // ?filtro=nao-lidas filtra só não lidas; sem param retorna todas.
      list:        (filtro) => get(`/admin/mensagens${filtro ? `?filtro=${filtro}` : ""}`),
      get:         (id)     => get(`/admin/mensagens/${id}`),
      marcarLida:  (id)     => put(`/admin/mensagens/${id}/lida`, {}),
      marcarNaoLida:(id)    => put(`/admin/mensagens/${id}/nao-lida`, {}),
      delete:      (id)     => del(`/admin/mensagens/${id}`),
      responder:   (id, dados) => post(`/admin/mensagens/${id}/responder`, dados),
    },
    manutencao: ()         => post("/admin/manutencao"),
    // Backup externo (R2): situação e ensaio de restauração
    backupExterno: {
      status:  () => get("/admin/backup-externo"),
      ensaio:  () => get("/admin/backup-externo/ensaio"),
      ensaiar: () => post("/admin/backup-externo/ensaio", {}),
    },
    dashboard:  ()         => get("/admin/dashboard"),

    // Caixa de feedback in-app — listagem master com filtros, controle de status.
    // Diferente de admin.mensagens (que é caixa de email externo via Resend webhook).
    feedback: {
      list: (filtros = {}) => {
        const qs = new URLSearchParams();
        if (filtros.categoria) qs.set("categoria", filtros.categoria);
        if (filtros.status)    qs.set("status", filtros.status);
        if (filtros.busca)     qs.set("busca", filtros.busca);
        const s = qs.toString();
        return get(`/admin/feedback${s ? "?" + s : ""}`);
      },
      get:    (id)        => get(`/admin/feedback/${id}`),
      update: (id, dados) => put(`/admin/feedback/${id}`, dados),
      delete: (id)        => del(`/admin/feedback/${id}`),
    },

    // CUB — Custo Unitário Básico (Sprint 1)
    cub: {
      list:      ()           => get("/api/cub"),                    // todos os valores
      listEstado:(uf)         => get(`/api/cub/${uf}`),              // valores de um estado
      // Valor atual (mais recente) pra uma combinação estado/categoria/padrão.
      // Usado no onboarding (mostra exemplo de cálculo) e no orçamento (Sprint 3).
      // Padrão default = "Normal" (NBR 12721); UI pode mostrar como "Médio".
      atual:     (estado, categoria = "R-1", padrao = "Normal") =>
                   get(`/api/cub/atual?estado=${encodeURIComponent(estado)}&categoria=${encodeURIComponent(categoria)}&padrao=${encodeURIComponent(padrao)}`),
      atualizar: (estados)    => post("/admin/cub/atualizar", estados ? { estados } : {}),
      log:       (limit = 50) => get(`/admin/cub/log?limit=${limit}`),
      status:    ()           => get("/admin/cub/status"),
    },

    // SINAPI — produtividade (HH), preço da hora e insumos, coletados no backend
    sinapi: {
      parametros: ()        => get("/api/sinapi/parametros"),
      atualizar:  (forcar)  => post("/admin/sinapi/atualizar", { forcar: !!forcar }),
      status:     ()        => get("/admin/sinapi/status"),
    },
  },

  // ── LICITAÇÕES — radar das abertas no PNCP (só empresas liberadas) ──
  licitacoes: {
    listar: (filtros) => get("/api/licitacoes?" + new URLSearchParams(filtros || {})),
    buscar: ()        => post("/api/licitacoes/buscar", {}),
    // a documentação do escritório: { perfil, docs }
    perfil:       ()  => get("/api/licitacoes/perfil"),
    salvarPerfil: (p) => put("/api/licitacoes/perfil", p),
    // leitura do edital pela IA (guardada no servidor) e o resultado dela
    analise:  (id)    => get("/api/licitacoes/analise?id=" + encodeURIComponent(id)),
    analisar: (id, aoProgresso) => {
      const fd = new FormData(); fd.append("id", id);
      return api.ia._ler("/api/licitacoes/analisar", fd, "do edital", aoProgresso, { tempoMaxMs: 14 * 60 * 1000 });
    },
  },

  // ── ONBOARDING (Sprint 3 — modelo pricing baseado em CUB) ──
  // Tela bloqueante pra empresas novas: 6 perguntas + estado + calibragem.
  // Resultado: pct_matriz_calculado / pct_calibrado salvos na empresa.
  onboarding: {
    // Retorna a matriz de ratings (faixas + labels) pra renderizar opções.
    matriz:   ()       => get("/api/onboarding/matriz"),
    // Body: { profissao, porte, experiencia, referencia, padrao_projetos,
    //         capital, estado, valor_calibrado? }
    concluir: (dados)  => post("/api/onboarding/concluir", dados),
  },

  // ── DEV MODE (rotas de reset gated por escritorio.dev_mode no backend) ──
  // Disponível só pra empresas em modo dev (Vicke Dev). UI esconde os
  // botões pra outras empresas; backend re-checa.
  dev: {
    resetOrcamentos:         () => post("/api/dev/reset/orcamentos", {}),
    resetOnboardingEmpresa:  () => post("/api/dev/reset/onboarding-empresa", {}),
    resetOnboardingOrcamento:() => post("/api/dev/reset/onboarding-orcamento", {}),
    resetTudo:               () => post("/api/dev/reset/tudo", {}),
  },

  // ── CUB top-level (atalho pra usar fora do contexto admin) ──
  // Permite api.cub.atual(...) sem ter que digitar api.admin.cub.atual.
  // Usado pelo onboarding e pelo orçamento (Sprint 3).
  cub: {
    atual: (estado, categoria = "R-1", padrao = "Normal") =>
             get(`/api/cub/atual?estado=${encodeURIComponent(estado)}&categoria=${encodeURIComponent(categoria)}&padrao=${encodeURIComponent(padrao)}`),
  },

  // ── EMPRESA/USUÁRIOS (admin do escritório) ─────────────────
  empresa: {
    usuarios: {
      list:       ()           => get("/empresa/usuarios"),
      save:       (u)          => post("/empresa/usuarios", u),
      update:     (id, u)      => put(`/empresa/usuarios/${id}`, u),
      delete:     (id)         => del(`/empresa/usuarios/${id}`),
      // Admin de empresa só reseta colegas da própria empresa (backend valida).
      // Não pode resetar usuário master nem a si mesmo.
      resetSenha: (id)         => post(`/empresa/usuarios/${id}/reset-senha`),
    },
  },

  // ── AUTH (qualquer usuário autenticado) ────────────────────
  auth: {
    me:           ()                          => get("/auth/me"),
    // Troca da própria senha. Exige senha atual pra prevenir abuso de
    // sessão sequestrada. Zera precisa_trocar_senha se a flag estiver setada.
    trocarSenha:  (senha_atual, senha_nova)   => post("/auth/trocar-senha", { senha_atual, senha_nova }),

    // Recuperação de senha self-service (público — sem token JWT).
    // recuperar: usuário pede via email; backend manda link com token único.
    // redefinir: usuário usa o token do link pra setar senha nova.
    recuperar:    (email)                     => post("/auth/recuperar-senha", { email }),
    redefinir:    (token, senha_nova)         => post("/auth/redefinir-senha", { token, senha_nova }),
  },

  // ── TERMOS DE USO (aceite do escritório; o texto está em legal.jsx) ──
  termos: {
    situacao: ()       => get("/empresa/termos"),
    aceitar:  (versao) => post("/empresa/termos/aceitar", { versao }),
  },

  // ── FEEDBACK IN-APP (qualquer usuário autenticado) ─────────
  // Botão flutuante no app dispara aqui. Backend grava em feedback_app
  // com snapshot de quem enviou + empresa.
  feedback: {
    enviar: (categoria, texto) => post("/feedback", { categoria, texto }),
  },

  // Histórico: a versão de antes de cada gravação (admin). Ver server.js.
  // Senha de liberação (só administrador): separada do login, para lançar
  // num mês já fechado sem reabri-lo. Definir/trocar pede a senha de login.
  liberacao: {
    status:   ()                       => get("/api/senha-liberacao"),
    definir:  (senha_login, senha_nova) => post("/api/senha-liberacao", { senha_login, senha_nova }),
    conferir: (senha, motivo)          => post("/api/senha-liberacao/conferir", { senha, motivo }),
  },
  historico: {
    listar:    (tabela, registro) => get(`/api/historico?tabela=${encodeURIComponent(tabela || "escritorio")}${registro ? `&registro=${encodeURIComponent(registro)}` : ""}`),
    ler:       (id)               => get(`/api/historico/${encodeURIComponent(id)}`),
    restaurar: (id, so)           => post(`/api/historico/${encodeURIComponent(id)}/restaurar`, so ? { so } : {}),
  },

  backup: {
    exportar: () => get("/api/backup"),
    importar: (dados) => post("/api/backup/importar", dados),
  },

  health: () => get("/api/health"),
};

// ── Carrega todos os dados de uma vez ──────────────────────────
// Substitui o DB.get("obramanager-v1") do sistema antigo.
// Escritório agora vem com logo embutido (um só request).
// Sprint 3: também carrega CUB (Baixo/Normal/Alto) do estado da empresa
// em paralelo, pra ficar disponível no orçamento desde o boot.
// Se estado for null (empresa sem onboarding), pula a busca do CUB
// — orçamento usa fallback R$ 45 fixo nesse caso.
// O acesso do cliente final só enxerga uma lista curta de caminhos no backend
// (clientes, obras, fornecedores, escritório, orçamentos, CUB). Pedir
// /materiais, /lancamentos ou /receitas devolve 403 e derrubava o
// carregamento inteiro — o app caía no SEED e o cliente via "Acesso sem obra
// vinculada". Para ele, essas listas vêm vazias; o painel da obra não usa
// nenhuma delas.
function ehAcessoDeCliente() {
  try {
    const u = JSON.parse(localStorage.getItem("vicke-user") || "null");
    return u?.perfil === "cliente";
  } catch { return false; }
}

async function loadAllData(estado = null) {
  const cliente = ehAcessoDeCliente();
  const soEscritorio = (fn) => (cliente ? Promise.resolve([]) : fn());
  // As permissões por módulo valem as de agora (o admin pode ter mudado
  // depois do login): o menu e os botões leem o que o servidor manda aqui.
  if (!cliente) {
    try {
      const eu = await api.auth.me();
      if (eu && typeof guardarPermissoes === "function") guardarPermissoes(eu.data || eu);
    } catch (e) { /* sem resposta: fica o que já estava guardado */ }
  }
  // Promises base (sempre carregadas)
  const promisesBase = [
    api.clientes.list(),
    api.fornecedores.list(),
    soEscritorio(() => api.materiais.list()),
    api.obras.list(),
    soEscritorio(() => api.lancamentos.list()),
    api.orcamentos.list(),
    soEscritorio(() => api.receitas.list()),
    api.escritorio.get(),
    // Parâmetros SINAPI (globais; null enquanto o backend não coletou)
    api.admin.sinapi.parametros().catch(() => null),
  ];

  // Promises do CUB (só se estado disponível).
  // Carrega categorias específicas por tipo de projeto:
  // - R-1 para Residencial/Clínica (padrões: Baixo, Normal, Alto)
  // - CSL-8 para Conj. Comercial (padrões: Normal, Alto + fallback Baixo→Normal)
  // - PP-4 para Apartamento (Prédio Popular; padrões: Baixo, Normal)
  // - GI para Galpão (padrão único)
  const cubPromises = estado ? [
    // R-1 (Residencial/Clínica)
    api.cub.atual(estado, "R-1", "Baixo").catch(() => null),
    api.cub.atual(estado, "R-1", "Normal").catch(() => null),
    api.cub.atual(estado, "R-1", "Alto").catch(() => null),
    // CSL-8 (Conj. Comercial)
    api.cub.atual(estado, "CSL-8", "Normal").catch(() => null),
    api.cub.atual(estado, "CSL-8", "Alto").catch(() => null),
    // PP-4 (Apartamento — Prédio Popular, até 4 pavimentos)
    api.cub.atual(estado, "PP-4", "Baixo").catch(() => null),
    api.cub.atual(estado, "PP-4", "Normal").catch(() => null),
    // R-8 (Residencial multifamiliar acima de 4 pavimentos)
    api.cub.atual(estado, "R-8", "Baixo").catch(() => null),
    api.cub.atual(estado, "R-8", "Normal").catch(() => null),
    api.cub.atual(estado, "R-8", "Alto").catch(() => null),
    // GI (Galpão)
    api.cub.atual(estado, "GI", "Único").catch(() => null),
  ] : Array(8).fill(Promise.resolve(null));

  const [
    clientes,
    fornecedores,
    materiais,
    obras,
    lancamentos,
    orcamentosProjeto,
    receitasFinanceiro,
    escritorio,
    sinapi,
    r1Baixo, r1Normal, r1Alto,
    csl8Normal, csl8Alto,
    pp4Baixo, pp4Normal,
    r8Baixo, r8Normal, r8Alto,
    giUnico,
  ] = await Promise.all([...promisesBase, ...cubPromises]);

  // DEBUG: mostra valores brutos antes de processar


  // Monta objeto cub estruturado por categoria.
  // Cada categoria pode ter padrões nulos se a API falhar.
  // getPrecoBaseDinamico já lida com isso retornando fallback fixo.
  let cub = null;
  if (estado && (r1Baixo || r1Normal || r1Alto || csl8Normal || csl8Alto || pp4Baixo || pp4Normal
      || r8Baixo || r8Normal || r8Alto || giUnico)) {
    cub = {
      estado,
      R1: {
        Baixo: r1Baixo?.data || r1Baixo,
        Normal: r1Normal?.data || r1Normal,
        Alto: r1Alto?.data || r1Alto,
      },
      CSL8: {
        Normal: csl8Normal?.data || csl8Normal,
        Alto: csl8Alto?.data || csl8Alto,
      },
      PP4: {
        Baixo: pp4Baixo?.data || pp4Baixo,
        Normal: pp4Normal?.data || pp4Normal,
      },
      R8: {
        Baixo: r8Baixo?.data || r8Baixo,
        Normal: r8Normal?.data || r8Normal,
        Alto: r8Alto?.data || r8Alto,
      },
      GI: {
        Unico: giUnico?.data || giUnico,
      },
    };
  }

  return {
    clientes,
    fornecedores,
    materiais,
    obras,
    lancamentos,
    orcamentosProjeto,
    // Os projetos em andamento (Etapas) nascem do orçamento ganho e moram
    // nele (orc.projeto) — não há tabela própria. Sem isto, o projeto criado
    // no "Ganho" sumia ao recarregar a página.
    projetos: projetosDosOrcamentos(orcamentosProjeto),
    receitasFinanceiro,
    // escritorio já vem com { ...dados, logo } do backend
    escritorio: escritorio || {},
    cub,
    sinapi: sinapi || null,
  };
}

// ── Salva diffs entre newData e oldData ────────────────────────
// Calcula o que mudou e só envia os itens modificados pro backend.
// Cada módulo é independente — erro em um não afeta os outros.
// Quem mudou e quem sumiu, em uma passada por lista.
// A comparação ingênua (um find dentro de um filter) custa n² — com os
// milhares de lançamentos do histórico do escritório, marcar UM lançamento
// como conferido varria a lista inteira para cada item e travava a tela.
// Com um índice por id, é uma passada só.
function _mudadosERemovidos(novos, velhos) {
  const antes = new Map((velhos || []).map(v => [v && v.id, v]));
  const agora = new Map((novos || []).map(n => [n && n.id, n]));
  const mudados = (novos || []).filter(n => {
    const v = antes.get(n && n.id);
    return !v || JSON.stringify(v) !== JSON.stringify(n);
  });
  const removidos = (velhos || []).filter(v => !agora.has(v && v.id));
  return { mudados, removidos };
}

// ── Projetos (Etapas) guardados dentro do orçamento ganho ──────────
function projetosDosOrcamentos(orcs) {
  return (orcs || []).filter(o => o && o.status === "ganho" && !(o.projeto && o.projeto.finalizado)).map(o => ({
    id: "PRJ-" + o.id,
    orcId: o.id,
    clienteId: o.clienteId,
    tipo: o.tipo, subtipo: o.subtipo, padrao: o.padrao, tamanho: o.tamanho,
    referencia: o.referencia || "",
    areaTotal: (o.resultado && o.resultado.areaTotal) || 0,
    colunaEtapa: "briefing",
    criadoEm: o.ganhoEm || "",
    ...(o.projeto || {}),
  }));
}
// O que a tela mudou nos projetos volta para o orçamento de onde ele veio:
// coluna, prazo e o resto; projeto que saiu da lista (finalizado, foi para
// Obras) fica marcado como finalizado no orçamento.
const PRJ_DERIVADOS = ["orcId", "clienteId", "tipo", "subtipo", "padrao", "tamanho", "referencia", "areaTotal"];
function orcamentosComProjetos(orcs, projetos) {
  if (!Array.isArray(projetos)) return orcs || [];
  const porOrc = new Map(projetos.filter(p => p && p.orcId).map(p => [p.orcId, p]));
  return (orcs || []).map(o => {
    if (!o || o.status !== "ganho") return o;
    const p = porOrc.get(o.id);
    if (!p) return o.projeto && o.projeto.finalizado ? o : { ...o, projeto: { ...(o.projeto || {}), finalizado: true } };
    const proprio = {};
    Object.keys(p).forEach(k => { if (PRJ_DERIVADOS.indexOf(k) < 0) proprio[k] = p[k]; });
    return { ...o, projeto: proprio };
  });
}

// ── Juntar duas mudanças no mesmo registro ──────────────────────
// Duas pessoas mexeram na mesma obra: `base` é o que as duas leram,
// `nosso` o que este app quer gravar, `deles` o que já está gravado.
// Campo que só um lado mudou fica com a mudança desse lado; lista de itens
// com id (contas, cotações, contratos, entradas) junta item a item — conta
// paga lá e cotação criada aqui ficam as duas. Só quando os dois mudaram o
// MESMO campo vale o nosso (o último a gravar). Item apagado de um lado e
// alterado do outro fica — melhor sobrar do que sumir.
function _igualJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function mesclar3(base, nosso, deles) {
  if (_igualJson(nosso, base)) return deles;
  if (_igualJson(deles, base)) return nosso;
  if (_igualJson(nosso, deles)) return nosso;
  const ehObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  if (ehObj(nosso) && ehObj(deles)) {
    const b = ehObj(base) ? base : {};
    const out = {};
    const chaves = [...Object.keys(deles), ...Object.keys(nosso).filter((k) => !(k in deles))];
    for (const k of chaves) {
      const temN = k in nosso, temD = k in deles, temB = k in b;
      if (!temN && temB && temD && _igualJson(deles[k], b[k])) continue; // nós tiramos
      if (!temD && temB && temN && _igualJson(nosso[k], b[k])) continue; // eles tiraram
      if (!temN) { out[k] = deles[k]; continue; }
      if (!temD) { out[k] = nosso[k]; continue; }
      out[k] = mesclar3(b[k], nosso[k], deles[k]);
    }
    return out;
  }
  const soComId = (arr) => Array.isArray(arr) && arr.every((x) => x && typeof x === "object" && x.id != null);
  if (soComId(nosso) && soComId(deles) && (nosso.length || deles.length)) {
    const B = new Map((soComId(base) ? base : []).map((x) => [x.id, x]));
    const N = new Map(nosso.map((x) => [x.id, x]));
    const D = new Map(deles.map((x) => [x.id, x]));
    const ids = [...deles.map((x) => x.id), ...nosso.map((x) => x.id).filter((id) => !D.has(id))];
    const out = [];
    for (const id of ids) {
      const b = B.get(id), n = N.get(id), d = D.get(id);
      if (!n && b) { if (d && !_igualJson(d, b)) out.push(d); continue; }
      if (!d && b) { if (n && !_igualJson(n, b)) out.push(n); continue; }
      if (!n) { out.push(d); continue; }
      if (!d) { out.push(n); continue; }
      out.push(mesclar3(b, n, d));
    }
    return out;
  }
  return nosso;
}

// Grava um registro com versão. Recusado por versão velha (409): junta a
// nossa mudança com a que está gravada e tenta de novo (até 3 vezes).
// Devolve o registro como ficou gravado — com a versão nova e, se houve
// junção, com as mudanças da outra pessoa —, para o app se atualizar.
async function _gravarComVersao(salvar, base, nosso, aoJuntar) {
  let alvo = nosso;
  let basePara = base;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const gravado = await salvar(alvo);
      return { ...alvo, ...(gravado && typeof gravado === "object" && gravado._versao != null ? { _versao: gravado._versao } : {}) };
    } catch (e) {
      if (!e || !e.conflito || !e.atual) throw e;
      const deles = e.atual;
      const junto = mesclar3(basePara || {}, alvo, deles);
      junto._versao = deles._versao;
      if (typeof aoJuntar === "function") aoJuntar(alvo, deles);
      basePara = deles;
      alvo = junto;
    }
  }
  throw new Error("Não consegui gravar: o registro está sendo alterado ao mesmo tempo por outra pessoa. Tente de novo.");
}

async function saveAllData(newData, oldData = {}, opcoes = {}) {
  const tasks = [];
  // o que voltou do servidor diferente do que mandamos (versão nova,
  // mudanças de outra pessoa juntadas): o app aplica na tela
  const atualizados = { obras: {}, lancamentos: {}, clientes: {}, orcamentosProjeto: {}, escritorio: null };
  const aoJuntar = opcoes.aoJuntar;
  // A versão que vai junto é a do último estado que ESTE app gravou ou leu
  // (`base`), não a que ficou presa no registro: uma tela que guardou uma
  // cópia do orçamento (ou do cliente) antes da última gravação mandaria uma
  // versão velha e daria "outra pessoa alterou" sem ninguém ter mexido.
  const comVersaoDaBase = (reg, base) => (base && base._versao != null && reg && reg._versao !== base._versao)
    ? { ...reg, _versao: base._versao } : reg;
  // Grava um registro de lista com versão; o que voltou vai para `atualizados`.
  const comVersao = (lista, salvar, base, reg0, tipo, nome) => { const reg = comVersaoDaBase(reg0, base); return _gravarComVersao(salvar, base, reg,
    (nosso, deles) => aoJuntar && aoJuntar({ tipo, nome: nome(deles) || nome(nosso) || "" }))
    .then((final) => { atualizados[lista][reg.id] = final; }); };

  // Clientes
  const clientesNovos = (newData.clientes || []).filter(
    c => !oldData.clientes?.find(o => o.id === c.id && JSON.stringify(o) === JSON.stringify(c))
  );
  const clientesRemovidos = (oldData.clientes || []).filter(
    o => !newData.clientes?.find(c => c.id === o.id)
  );
  clientesNovos.forEach(c => tasks.push(comVersao("clientes", (x) => api.clientes.save(x),
    (oldData.clientes || []).find(a => a && a.id === c.id) || null, c, "cliente", (x) => x && x.nome)));
  clientesRemovidos.forEach(c => tasks.push(api.clientes.delete(c.id)));

  // Fornecedores
  const fornsNovos = (newData.fornecedores || []).filter(
    f => !oldData.fornecedores?.find(o => o.id === f.id && JSON.stringify(o) === JSON.stringify(f))
  );
  const fornsRemovidos = (oldData.fornecedores || []).filter(
    o => !newData.fornecedores?.find(f => f.id === o.id)
  );
  fornsNovos.forEach(f => tasks.push(api.fornecedores.save(f)));
  fornsRemovidos.forEach(f => tasks.push(api.fornecedores.delete(f.id)));

  // Orçamentos (com o projeto de Etapas dentro do ganho)
  const orcsNovosTodos = orcamentosComProjetos(newData.orcamentosProjeto, newData.projetos);
  const orcsVelhosTodos = orcamentosComProjetos(oldData.orcamentosProjeto, oldData.projetos);
  const orcsNovos = orcsNovosTodos.filter(
    o => !orcsVelhosTodos.find(a => a.id === o.id && JSON.stringify(a) === JSON.stringify(o))
  );
  const orcsRemovidos = (oldData.orcamentosProjeto || []).filter(
    a => !newData.orcamentosProjeto?.find(o => o.id === a.id)
  );
  orcsNovos.forEach(o => tasks.push(comVersao("orcamentosProjeto", (x) => api.orcamentos.save(x),
    orcsVelhosTodos.find(a => a && a.id === o.id) || null, o, "orcamento", (x) => x && (x.referencia || x.titulo || x.nome))));
  orcsRemovidos.forEach(o => tasks.push(api.orcamentos.delete(o.id)));

  // Receitas
  const recNovos = (newData.receitasFinanceiro || []).filter(
    r => !oldData.receitasFinanceiro?.find(a => a.id === r.id && JSON.stringify(a) === JSON.stringify(r))
  );
  const recRemovidos = (oldData.receitasFinanceiro || []).filter(
    a => !newData.receitasFinanceiro?.find(r => r.id === a.id)
  );
  recNovos.forEach(r => tasks.push(api.receitas.save(r)));
  recRemovidos.forEach(r => tasks.push(api.receitas.delete(r.id)));

  // Obras
  const obrasNovas = (newData.obras || []).filter(
    o => !oldData.obras?.find(a => a.id === o.id && JSON.stringify(a) === JSON.stringify(o))
  );
  const obrasRemovidas = (oldData.obras || []).filter(
    a => !newData.obras?.find(o => o.id === a.id)
  );
  obrasNovas.forEach(o => {
    const base = (oldData.obras || []).find(a => a && a.id === o.id) || null;
    tasks.push(_gravarComVersao((x) => api.obras.save(x), base, comVersaoDaBase(o, base),
      (nosso, deles) => aoJuntar && aoJuntar({ tipo: "obra", nome: deles.nome || nosso.nome || "" }))
      .then((final) => { atualizados.obras[o.id] = final; }));
  });
  obrasRemovidas.forEach(o => tasks.push(api.obras.delete(o.id)));

  // Lançamentos
  const { mudados: lancsNovos, removidos: lancsRemovidos } =
    _mudadosERemovidos(newData.lancamentos, oldData.lancamentos);
  const lancsAntes = new Map((oldData.lancamentos || []).map(a => [a && a.id, a]));
  lancsNovos.forEach(l => tasks.push(comVersao("lancamentos", (x) => api.lancamentos.save(x),
    lancsAntes.get(l.id) || null, l, "lancamento", (x) => x && x.descricao)));
  lancsRemovidos.forEach(l => tasks.push(api.lancamentos.delete(l.id)));

  // Materiais / Insumos — faltava aqui: o catálogo semeado ou editado em
  // Insumos ficava só em memória e sumia no reload.
  const { mudados: matsNovos, removidos: matsRemovidos } =
    _mudadosERemovidos(newData.materiais, oldData.materiais);
  matsNovos.forEach(m => tasks.push(api.materiais.save(m)));
  matsRemovidos.forEach(m => tasks.push(api.materiais.delete(m.id)));

  // Escritório (inclui logo agregado no mesmo objeto)
  if (newData.escritorio && JSON.stringify(newData.escritorio) !== JSON.stringify(oldData.escritorio)) {
    tasks.push(_gravarComVersao((x) => api.escritorio.save(x), oldData.escritorio || {}, comVersaoDaBase(newData.escritorio, oldData.escritorio),
      () => aoJuntar && aoJuntar({ tipo: "escritorio", nome: "escritório" }))
      .then((final) => { atualizados.escritorio = final; }));
  }

  // allSettled: uma gravação recusada não pode impedir as outras de
  // terminarem (e de devolverem a versão nova); o erro sobe no fim.
  const resultados = await Promise.allSettled(tasks);
  const falha = resultados.find((r) => r.status === "rejected");
  if (falha) { const e = falha.reason || new Error("falha ao gravar"); e.atualizados = atualizados; throw e; }
  return atualizados;
}
// ── Importar backup (JSON) por cima do que já está no sistema ──────
// O save compara a tela com o servidor e APAGA o que sumiu da lista. Importar
// o arquivo como os dados inteiros apagava tudo o que não estava nele (um
// arquivo só com obras levava clientes, lançamentos e orçamentos embora).
// Aqui o arquivo entra por cima dos dados atuais: registro do arquivo
// substitui o de mesmo id, registro novo entra, e nada é apagado.
// Devolve { erro } se o arquivo não tem cara de backup, ou { dados, contagem }.
const LISTAS_IMPORTACAO = [
  ["clientes", "Clientes"], ["fornecedores", "Fornecedores"], ["materiais", "Insumos"], ["obras", "Obras"],
  ["lancamentos", "Lançamentos"], ["orcamentosProjeto", "Orçamentos"], ["receitasFinanceiro", "Receitas"],
];
// as que todo backup (do app ou do servidor) traz: sem elas não é um backup
const LISTAS_IMPORTACAO_PRINCIPAIS = ["clientes", "obras", "lancamentos", "orcamentosProjeto"];
function mesclarImportacao(atual, arquivo) {
  const ehObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  if (!ehObj(arquivo)) return { erro: "O arquivo não é um backup do VICKE." };
  const faltam = LISTAS_IMPORTACAO_PRINCIPAIS.filter((k) => !(k in arquivo));
  if (faltam.length) return { erro: "O arquivo não é um backup completo: falta " + faltam.join(", ") + "." };
  for (const k of LISTAS_IMPORTACAO.map((l) => l[0]).concat(["projetos"])) {
    if (!(k in arquivo)) continue;
    if (!Array.isArray(arquivo[k])) return { erro: `No arquivo, "${k}" não é uma lista.` };
    if (arquivo[k].some((x) => !ehObj(x) || x.id == null || x.id === "")) return { erro: `No arquivo, "${k}" tem registro sem id.` };
  }
  if (arquivo.escritorio != null && !ehObj(arquivo.escritorio)) return { erro: 'No arquivo, "escritorio" não é um cadastro.' };

  const base = atual || {};
  // O _versao do arquivo é de quando ele foi exportado: o registro que
  // substitui um atual leva a versão do atual (senão a gravação dava conflito).
  const porId = (lista, doArquivo) => {
    const out = Array.isArray(lista) ? lista.slice() : [];
    const idx = new Map(out.map((x, i) => [x && x.id, i]));
    let novos = 0, atualizados = 0;
    for (const reg0 of doArquivo) {
      const { _versao, ...reg } = reg0;
      const i = idx.get(reg.id);
      if (i === undefined) { idx.set(reg.id, out.length); out.push(reg); novos++; }
      else { const v = out[i] && out[i]._versao; out[i] = v != null ? { ...reg, _versao: v } : reg; atualizados++; }
    }
    return { lista: out, novos, atualizados };
  };
  const dados = { ...base };
  const contagem = [];
  for (const [k, rotulo] of LISTAS_IMPORTACAO) {
    if (!Array.isArray(arquivo[k])) continue;
    const m = porId(base[k], arquivo[k]);
    dados[k] = m.lista;
    contagem.push({ chave: k, rotulo, total: arquivo[k].length, novos: m.novos, atualizados: m.atualizados });
  }
  // Projetos (Etapas) moram no orçamento ganho: o save os devolve ao
  // orçamento, e projeto que falta na lista vira "finalizado". Ficam os
  // atuais, por cima os dos orçamentos que vieram no arquivo e, por último,
  // os projetos do próprio arquivo — nenhum some.
  if (Array.isArray(arquivo.orcamentosProjeto) || Array.isArray(arquivo.projetos)) {
    let prj = Array.isArray(base.projetos) ? base.projetos : projetosDosOrcamentos(base.orcamentosProjeto);
    const doArquivo = projetosDosOrcamentos((arquivo.orcamentosProjeto || []).map((o) => (dados.orcamentosProjeto || []).find((x) => x && x.id === o.id) || o));
    prj = porId(prj, doArquivo).lista;
    if (Array.isArray(arquivo.projetos)) prj = porId(prj, arquivo.projetos).lista;
    dados.projetos = prj;
  }
  let escritorio = false;
  if (ehObj(arquivo.escritorio)) {
    const { _versao, ...esc } = arquivo.escritorio;
    const atualEsc = ehObj(base.escritorio) ? base.escritorio : {};
    dados.escritorio = { ...atualEsc, ...esc, ...(atualEsc._versao != null ? { _versao: atualEsc._versao } : {}) };
    escritorio = true;
  }
  return { dados, contagem, escritorio };
}
// O texto da confirmação: quanto de cada tipo entra e quanto substitui.
function resumoDaImportacao(previa) {
  const linhas = (previa.contagem || []).filter((c) => c.total > 0).map((c) =>
    `${c.rotulo}: ${c.total}` + (c.novos || c.atualizados
      ? ` (${[c.novos ? `${c.novos} ${c.novos === 1 ? "novo" : "novos"}` : "", c.atualizados ? `${c.atualizados} ${c.atualizados === 1 ? "substitui o atual" : "substituem os atuais"}` : ""].filter(Boolean).join(", ")})`
      : ""));
  if (previa.escritorio) linhas.push("Escritório: os campos do arquivo substituem os atuais");
  if (!linhas.length) linhas.push("O arquivo não tem registros.");
  return linhas.join("\n") + "\n\nNada do que já está no sistema é apagado: o que não está no arquivo continua como está.";
}

// ── Papéis privados ─────────────────────────────────────────────
// Comprovante, nota e proposta guardados no armazenamento não abrem mais
// pelo endereço que está nos dados: o app pede ao backend um link curto
// (15 min) para cada um, só de quem é do escritório dono. Logo e imagens de
// projeto continuam abrindo direto.
const _RE_PAPEL_PRIVADO = /^https:\/\/res\.cloudinary\.com\/[^/]+\/(raw|image)\/(upload|authenticated)\/(s--[^/]+--\/)?(v\d+\/)?vicke\/[^/]+\/(comprovantes|cotacoes|propostas|projetos-obra)\//;
function papelEhPrivado(url) { return _RE_PAPEL_PRIVADO.test(String(url || "")); }
const _linksDePapel = new Map();   // url → { link, ate }
// Pede de uma vez os links que faltam. Devolve { url: link } — o papel que
// o backend recusou fica de fora.
async function linksDosPapeis(urls, nomes) {
  const agora = Date.now();
  const saida = {};
  const faltam = [];
  for (const u of [...new Set((urls || []).filter(Boolean))]) {
    if (!papelEhPrivado(u)) { saida[u] = u; continue; }
    const c = _linksDePapel.get(u);
    if (c && c.ate > agora) saida[u] = c.link; else faltam.push(u);
  }
  for (let i = 0; i < faltam.length; i += 200) {
    const lote = faltam.slice(i, i + 200);
    const r = await post("/api/arquivos/links", { urls: lote, nomes: nomes || {} });
    // um minuto de folga antes de vencer
    const ate = new Date(r.validoAte).getTime() - 60 * 1000;
    for (const u of lote) if (r.links && r.links[u]) { saida[u] = r.links[u]; _linksDePapel.set(u, { link: r.links[u], ate }); }
  }
  return saida;
}
async function linkDoPapel(url, nome) {
  if (!url) return "";
  if (!papelEhPrivado(url)) return url;
  const m = await linksDosPapeis([url], nome ? { [url]: nome } : undefined);
  if (!m[url]) { const e = new Error("Você não tem acesso a este papel"); e.status = 403; throw e; }
  return m[url];
}
// fetch do papel, venha ele privado ou público
async function buscarPapel(url, nome) {
  return fetch(await linkDoPapel(url, nome));
}
