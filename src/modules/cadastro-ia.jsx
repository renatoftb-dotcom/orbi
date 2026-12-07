// ═══════════════════════════════════════════════════════════════
// CADASTRO DO CLIENTE A PARTIR DE DOCUMENTOS
// Cartão CNPJ, RG, CPF, CNH, comprovante de endereço, imagem ou print de
// conversa: a IA lê (POST /api/ia/ler-cadastro) e devolve um cadastro só.
// A tela mostra campo a campo o que achou — com o valor que será trocado —
// e a pessoa escolhe o que entra. Nada é gravado até clicar em Salvar.
// ═══════════════════════════════════════════════════════════════

// ── Cadastro por IA: parte pura ────────────────────────────────
// Os campos do formulário que a leitura preenche
const CI_CAMPOS = [
  { k: "tipo", de: "tipoPessoa", rotulo: "Tipo de pessoa", mostrar: (v) => (v === "PJ" ? "Pessoa jurídica" : "Pessoa física") },
  { k: "nome", rotulo: "Nome / razão social" },
  { k: "cpfCnpj", rotulo: "CPF / CNPJ" },
  { k: "email", rotulo: "E-mail" },
  { k: "representanteNome", rotulo: "Representante legal" },
  { k: "representanteCpf", rotulo: "CPF do representante" },
  { k: "cep", rotulo: "CEP" },
  { k: "logradouro", rotulo: "Logradouro" },
  { k: "numero", rotulo: "Número" },
  { k: "complemento", rotulo: "Complemento" },
  { k: "bairro", rotulo: "Bairro" },
  { k: "cidade", rotulo: "Cidade" },
  { k: "estado", rotulo: "Estado" },
];
// O que não tem campo no formulário vai para as observações
const CI_EXTRAS = [
  { k: "nomeFantasia", rotulo: "Nome fantasia" },
  { k: "inscricaoEstadual", rotulo: "Inscrição estadual" },
  { k: "rg", rotulo: "RG" },
  { k: "nascimento", rotulo: "Nascimento", mostrar: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v) },
  { k: "estadoCivil", rotulo: "Estado civil" },
  { k: "profissao", rotulo: "Profissão" },
  { k: "nacionalidade", rotulo: "Nacionalidade" },
  { k: "outros", rotulo: "Outros" },
];
const ciTexto = (v) => String(v == null ? "" : v).trim();
const ciIgual = (a, b) => ciTexto(a).toLowerCase().replace(/\s+/g, " ") === ciTexto(b).toLowerCase().replace(/\s+/g, " ");
const ciDigitos = (v) => String(v || "").replace(/\D/g, "");

// O que a leitura muda no formulário: um item por campo, contato ou dado extra
function ciPropostas(form, lido) {
  const f = form || {}, l = lido || {};
  const out = [];
  for (const c of CI_CAMPOS) {
    const novo = ciTexto(l[c.de || c.k]);
    if (!novo || ciIgual(novo, f[c.k])) continue;
    if (c.k === "cpfCnpj" && ciDigitos(novo) === ciDigitos(f.cpfCnpj)) continue;
    if (c.k === "representanteCpf" && ciDigitos(novo) === ciDigitos(f.representanteCpf)) continue;
    out.push({ id: "campo:" + c.k, tipo: "campo", k: c.k, rotulo: c.rotulo, novo, mostrar: c.mostrar ? c.mostrar(novo) : novo,
      atual: ciTexto(f[c.k]) ? (c.mostrar ? c.mostrar(ciTexto(f[c.k])) : ciTexto(f[c.k])) : "", marcado: true });
  }
  const jaTem = new Set((f.contatos || []).map((x) => ciDigitos(x && x.telefone)).filter(Boolean));
  (l.contatos || []).forEach((ct, i) => {
    const d = ciDigitos(ct && ct.telefone);
    if (d.length < 8 || jaTem.has(d)) return;
    jaTem.add(d);
    out.push({ id: "contato:" + i, tipo: "contato", rotulo: "Contato", contato: { nome: ciTexto(ct.nome), telefone: ciTexto(ct.telefone), cargo: ciTexto(ct.cargo), whatsapp: !!ct.whatsapp },
      mostrar: [ciTexto(ct.nome), ciTexto(ct.telefone), ciTexto(ct.cargo), ct.whatsapp ? "WhatsApp" : ""].filter(Boolean).join(" · "), atual: "", marcado: true });
  });
  for (const c of CI_EXTRAS) {
    const novo = ciTexto(l[c.k]);
    if (!novo) continue;
    const linha = `${c.rotulo}: ${c.mostrar ? c.mostrar(novo) : novo}`;
    if (String(f.observacoes || "").indexOf(linha) >= 0) continue;
    out.push({ id: "extra:" + c.k, tipo: "extra", k: c.k, rotulo: c.rotulo, linha, mostrar: c.mostrar ? c.mostrar(novo) : novo, atual: "", marcado: true });
  }
  return out;
}

// O formulário com os itens marcados aplicados. `novoId` dá o id do contato novo.
function ciAplicar(form, propostas, novoId, hojeBR) {
  const f = { ...(form || {}) };
  const marcados = (propostas || []).filter((p) => p && p.marcado);
  for (const p of marcados) if (p.tipo === "campo") f[p.k] = p.k === "estado" ? p.novo.toUpperCase() : p.novo;
  const contatosNovos = marcados.filter((p) => p.tipo === "contato").map((p) => p.contato);
  if (contatosNovos.length) {
    let lista = (f.contatos || []).slice();
    for (const c of contatosNovos) {
      const vazio = lista.findIndex((x) => x && !ciTexto(x.nome) && !ciTexto(x.telefone));
      const novo = { cargo: "", whatsapp: false, ...c };
      if (vazio >= 0) lista[vazio] = { ...lista[vazio], ...novo };
      else lista.push({ id: typeof novoId === "function" ? novoId() : "ct" + Date.now().toString(36) + lista.length, ...novo });
    }
    f.contatos = lista;
  }
  const extras = marcados.filter((p) => p.tipo === "extra").map((p) => p.linha);
  if (extras.length) {
    const cab = `Dados lidos dos documentos${hojeBR ? " em " + hojeBR : ""}:`;
    const obs = ciTexto(f.observacoes);
    f.observacoes = (obs ? obs + "\n\n" : "") + cab + "\n" + extras.join("\n");
  }
  return f;
}

// ── Cadastro da obra lido por IA ───────────────────────────────
// Projeto, alvará, memorial, ART/RRT, contrato: o que a leitura muda no
// formulário da obra. O endereço só entra se for diferente do da obra (ou do
// cliente, quando a obra usa o endereço dele) e aí vira "endereço diferente".
const coBR = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v);
const coM2 = (v) => `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m²`;
const CO_CAMPOS = [
  { k: "nome", rotulo: "Nome da obra" },
  { k: "descricao", rotulo: "Descrição" },
  { k: "responsavel", rotulo: "Responsável" },
  { k: "dataInicio", rotulo: "Data de início", mostrar: coBR },
  { k: "dataFim", rotulo: "Data de conclusão", mostrar: coBR },
  { k: "areaConstruida", rotulo: "Área construída", num: true, mostrar: coM2 },
  { k: "areaTerreno", rotulo: "Área do terreno", num: true, mostrar: coM2 },
  { k: "pavimentos", rotulo: "Pavimentos", num: true, mostrar: (v) => String(v) },
  { k: "tipologia", rotulo: "Tipologia" },
  { k: "alvaraNumero", rotulo: "Alvará de construção" },
  { k: "alvaraData", rotulo: "Data do alvará", mostrar: coBR },
];
const CO_ENDERECO = ["cep", "logradouro", "numero", "complemento", "bairro", "cidade", "estado"];
function coEnderecoTexto(e) {
  const x = e || {};
  return [x.logradouro, x.numero && `nº ${x.numero}`, x.complemento, x.bairro, [x.cidade, x.estado].filter(Boolean).join("/"), x.cep && `CEP ${x.cep}`].filter((v) => ciTexto(v)).join(", ");
}
function coPropostas(form, lido, cliente) {
  const f = form || {}, l = lido || {};
  const out = [];
  for (const c of CO_CAMPOS) {
    const bruto = l[c.k];
    if (c.num ? !(Number(bruto) > 0) : !ciTexto(bruto)) continue;
    const novo = c.num ? Number(bruto) : ciTexto(bruto);
    if (c.num ? Number(f[c.k]) === novo : ciIgual(novo, f[c.k])) continue;
    const atual = c.num ? (Number(f[c.k]) > 0 ? c.mostrar(Number(f[c.k])) : "") : (ciTexto(f[c.k]) ? (c.mostrar ? c.mostrar(ciTexto(f[c.k])) : ciTexto(f[c.k])) : "");
    out.push({ id: "campo:" + c.k, tipo: "campo", k: c.k, rotulo: c.rotulo, novo, mostrar: c.mostrar ? c.mostrar(novo) : novo, atual, marcado: true });
  }
  if (ciTexto(l.logradouro) || ciTexto(l.cep)) {
    const novo = {}; for (const k of CO_ENDERECO) novo[k] = k === "estado" ? ciTexto(l[k]).toUpperCase() : ciTexto(l[k]);
    const base = f.enderecoProprio ? f : (cliente || {});
    const mesmo = ciDigitos(novo.cep) && ciDigitos(novo.cep) === ciDigitos(base.cep) && ciIgual(novo.numero, base.numero)
      || (ciIgual(novo.logradouro, base.logradouro) && ciIgual(novo.numero, base.numero) && (!novo.cidade || ciIgual(novo.cidade, base.cidade)));
    if (!mesmo) out.push({ id: "endereco", tipo: "endereco", rotulo: "Endereço da obra", endereco: novo, mostrar: coEnderecoTexto(novo),
      atual: coEnderecoTexto(base) ? `${coEnderecoTexto(base)}${f.enderecoProprio ? "" : " (do cliente)"}` : "", marcado: true });
  }
  if (ciTexto(l.outros)) out.push({ id: "extra:outros", tipo: "extra", rotulo: "Outros dados", linha: ciTexto(l.outros), mostrar: ciTexto(l.outros), atual: "", marcado: true });
  return out;
}
function coAplicar(form, propostas, hojeBR) {
  const f = { ...(form || {}) };
  for (const p of (propostas || []).filter((x) => x && x.marcado)) {
    if (p.tipo === "campo") f[p.k] = p.novo;
    else if (p.tipo === "endereco") { Object.assign(f, p.endereco); f.enderecoProprio = true; }
    else if (p.tipo === "extra") {
      const cab = `Dados lidos dos papéis da obra${hojeBR ? " em " + hojeBR : ""}:`;
      f.descricao = (ciTexto(f.descricao) ? ciTexto(f.descricao) + "\n\n" : "") + cab + "\n" + p.linha;
    }
  }
  return f;
}
// ── Cadastro por IA: fim da parte pura ─────────────────────────

const CI_ACEITA = "application/pdf,image/jpeg,image/png,image/webp";
const CI_MAX_ARQUIVOS = 6;
const CI_MAX_BYTES = 10 * 1024 * 1024;
const CI_ETAPAS = { fila: "Na fila da IA…", ligando: "Preparando a leitura…", lendo: "Lendo os documentos…", conferindo: "Conferindo os dados…",
  reconectando: "Reconectando ao servidor…", sem_sinal: "Sem sinal — a leitura continua no servidor…" };

function LeitorDeCadastro({ form, setForm, isMobile, modo, cliente }) {
  const obra = modo === "obra";
  const ia = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const [arquivos, setArquivos] = useState([]);
  const [texto, setTexto] = useState("");
  const [comTexto, setComTexto] = useState(false);
  const [lendo, setLendo] = useState(null);       // { etapa, desde }
  const [erro, setErro] = useState("");
  const [propostas, setPropostas] = useState(null);
  const [lidos, setLidos] = useState([]);         // o que a IA disse que cada papel é
  const [aplicado, setAplicado] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const [reduzindo, setReduzindo] = useState("");
  const inputRef = useRef(null);

  const juntar = async (lista) => {
    let novos = Array.from(lista || []).filter(Boolean);
    if (!novos.length) return;
    setErro(""); setAplicado("");
    // acima de 10 MB: uma cópia menor, feita aqui no navegador, vai só para a
    // leitura (o arquivo original não sai do computador nem é guardado)
    const ehPdf = (f) => /pdf$/i.test(f.type || "") || /\.pdf$/i.test(f.name || "");
    const grandes = novos.filter((f) => f.size > CI_MAX_BYTES && (ehPdf(f) || /^image\/(jpeg|png|webp)$/.test(f.type)));
    if (grandes.length && typeof epReduzirArquivo === "function") {
      const mb = (b) => `${(b / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
      setReduzindo(grandes.map((f) => `${f.name} (${mb(f.size)})`).join(", "));
      const saida = [];
      for (const f of novos) {
        if (grandes.indexOf(f) < 0) { saida.push(f); continue; }
        let r = f;
        try { r = await epReduzirArquivo(f, obra); } catch (e) { r = f; }
        saida.push(r && ehPdf(f) && !r.type ? new File([r], f.name, { type: "application/pdf" }) : r);
      }
      novos = saida.map((f) => (ehPdf(f) && f.type !== "application/pdf" ? new File([f], f.name, { type: "application/pdf" }) : f));
      setReduzindo("");
    }
    const recusados = novos.filter((f) => !/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type) || f.size > CI_MAX_BYTES);
    const bons = novos.filter((f) => recusados.indexOf(f) < 0);
    setArquivos((atual) => {
      const todos = atual.concat(bons.map((f, i) => ({ id: Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5),
        arquivo: f, nome: f.name || (f.type.indexOf("image/") === 0 ? "imagem colada.png" : "arquivo") })));
      if (todos.length > CI_MAX_ARQUIVOS) setErro(`Até ${CI_MAX_ARQUIVOS} arquivos por leitura: fiquei com os ${CI_MAX_ARQUIVOS} primeiros.`);
      return todos.slice(0, CI_MAX_ARQUIVOS);
    });
    if (recusados.length) {
      const grande = recusados.filter((f) => f.size > CI_MAX_BYTES);
      setErro(grande.length === recusados.length
        ? `Não consegui deixar ${grande.map((f) => f.name || "o arquivo").join(", ")} com menos de 10 MB para a leitura. Separe as pranchas principais (a do carimbo e a do quadro de áreas) em um PDF menor.`
        : `Não entrou: ${recusados.map((f) => f.name || "arquivo").join(", ")}. Use PDF, JPG, PNG ou WEBP.`);
    }
  };
  const colar = (e) => {
    const itens = Array.from((e.clipboardData && e.clipboardData.items) || []);
    const imgs = itens.filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean);
    if (imgs.length) { e.preventDefault(); juntar(imgs); }
  };
  const ler = async () => {
    if (lendo || (!arquivos.length && !texto.trim())) return;
    setErro(""); setAplicado(""); setPropostas(null);
    setLendo({ etapa: "ligando", desde: Date.now() });
    try {
      const pedido = { arquivos: arquivos.map((a) => a.arquivo), texto: comTexto ? texto : "" };
      const prog = (p) => setLendo((x) => (x ? { ...x, etapa: (p && p.etapa) || x.etapa } : x));
      const r = obra ? await api.ia.lerObra(pedido, prog) : await api.ia.lerCadastro(pedido, prog);
      const lido = (r && (obra ? r.obra : r.cadastro)) || {};
      const lista = obra ? coPropostas(form, lido, cliente) : ciPropostas(form, lido);
      setLidos(lido.documentos || []);
      setPropostas(lista);
      if (!lista.length) setErro(obra ? "A leitura não trouxe nenhum dado novo para esta obra." : "A leitura não trouxe nenhum dado novo para este cadastro.");
    } catch (e) {
      setErro((e && e.message) || "Não consegui ler os documentos. Tente de novo.");
    } finally { setLendo(null); }
  };
  const aplicar = () => {
    const hoje = new Date(); const hojeBR = hoje.toLocaleDateString("pt-BR");
    const n = (propostas || []).filter((p) => p.marcado).length;
    setForm((f) => (obra ? coAplicar(f, propostas, hojeBR) : ciAplicar(f, propostas, typeof uid === "function" ? uid : null, hojeBR)));
    setPropostas(null); setArquivos([]); setTexto(""); setComTexto(false); setLidos([]);
    setAplicado(n === 1 ? `1 dado preenchido. Confira e clique em ${obra ? "Salvar obra" : "Salvar"}.` : `${n} dados preenchidos. Confira e clique em ${obra ? "Salvar obra" : "Salvar"}.`);
  };

  const azul = "#0474f4";
  const btn = { background: "#fff", color: "#111827", border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 9, height: 38, padding: "0 14px",
    fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const marcadas = (propostas || []).filter((p) => p.marcado).length;

  return (
    <div data-vk-cadastro-ia="1" onPaste={colar} style={{ border: `1.5px dashed ${arrastando ? azul : "rgba(38,36,33,0.22)"}`, borderRadius: 12,
      padding: isMobile ? "14px" : "16px 18px", background: arrastando ? "#eef5ff" : "#fafafb", marginBottom: 8 }}
      onDragOver={(e) => { e.preventDefault(); if (!arrastando) setArrastando(true); }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => { e.preventDefault(); setArrastando(false); if (ia) juntar(e.dataTransfer && e.dataTransfer.files); }}>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 4 }}>{obra ? "Preencher com o projeto" : "Preencher com documentos"}</div>
      <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5, marginBottom: 12 }}>
        {obra ? "Anexe o projeto, o alvará, o memorial, a ART/RRT, o contrato ou um print de conversa. A IA lê e preenche os dados da obra; você confere antes de aplicar."
          : "Anexe cartão CNPJ, RG, CPF, CNH, comprovante de endereço, imagem ou print de conversa. A IA lê e preenche os campos; você confere antes de aplicar."}
        {!isMobile && " Dá para arrastar os arquivos para cá ou colar um print (Ctrl+V)."}
      </div>
      {ia === false && (
        <div style={{ fontSize: 12.5, color: "#92400e" }}>A leitura por IA não está liberada para este escritório.</div>
      )}
      {ia !== false && !propostas && (
        <>
          <input ref={inputRef} type="file" multiple accept={CI_ACEITA} style={{ display: "none" }} data-vk-cadastro-ia-input="1"
            onChange={(e) => { juntar(e.target.files); e.target.value = ""; }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" style={btn} disabled={!!lendo || !!reduzindo || !ia} onClick={() => inputRef.current && inputRef.current.click()}>{obra ? "Anexar arquivos" : "Anexar documentos"}</button>
            <button type="button" style={{ ...btn, border: "none", background: "none", color: azul, padding: "0 6px" }} disabled={!!lendo}
              onClick={() => setComTexto((v) => !v)}>{comTexto ? "Sem texto colado" : "Colar texto da conversa"}</button>
          </div>
          {reduzindo && <div data-vk-cadastro-ia-reduzindo="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 10 }}>Preparando uma cópia menor para a leitura: {reduzindo}… O arquivo original fica no seu computador.</div>}
          {arquivos.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }} data-vk-cadastro-ia-arquivos="1">
              {arquivos.map((a) => (
                <span key={a.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", background: "#fff", border: "1px solid #e5e7eb",
                  borderRadius: 8, padding: "4px 6px 4px 10px", fontSize: 12, color: "#111827" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: isMobile ? 210 : 260 }}>{a.nome}</span>
                  <button type="button" aria-label={"Tirar " + a.nome} disabled={!!lendo} onClick={() => setArquivos((x) => x.filter((y) => y.id !== a.id))}
                    style={{ border: "none", background: "none", cursor: "pointer", color: "#4b5563", fontSize: 15, lineHeight: 1, padding: "0 4px" }}>×</button>
                </span>
              ))}
            </div>
          )}
          {comTexto && (
            <textarea data-vk-cadastro-ia-texto="1" value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} disabled={!!lendo}
              placeholder="Cole aqui o texto da conversa ou os dados que o cliente mandou"
              style={{ width: "100%", boxSizing: "border-box", marginTop: 10, border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 9, padding: "10px 12px",
                fontSize: 14, fontFamily: "'Inter', system-ui, sans-serif", resize: "vertical" }} />
          )}
          {(arquivos.length > 0 || (comTexto && texto.trim())) && (
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
              <button type="button" data-vk-cadastro-ia-ler="1" style={{ ...btnP, opacity: lendo || reduzindo ? 0.7 : 1 }} disabled={!!lendo || !!reduzindo} onClick={ler}>
                {lendo ? "Lendo…" : "Ler e preencher"}</button>
              {lendo && <span style={{ fontSize: 12, color: "#4b5563" }}>{CI_ETAPAS[lendo.etapa] || "Lendo os documentos…"}</span>}
            </div>
          )}
        </>
      )}
      {propostas && propostas.length > 0 && (
        <div data-vk-cadastro-ia-revisao="1">
          <div style={{ fontSize: 12.5, color: "#111827", fontWeight: 600, marginBottom: 2 }}>Confira o que a leitura encontrou</div>
          {lidos.length > 0 && <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 8 }}>Documentos lidos: {lidos.join(", ")}.</div>}
          <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden" }}>
            {propostas.map((p, i) => (
              <label key={p.id} data-vk-cadastro-ia-item={p.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 12px", cursor: "pointer",
                borderTop: i ? "1px solid #f1f5f9" : "none" }}>
                <input type="checkbox" checked={!!p.marcado} style={{ marginTop: 3, accentColor: "#111827" }}
                  onChange={(e) => setPropostas((lista) => lista.map((x) => (x.id === p.id ? { ...x, marcado: e.target.checked } : x)))} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.3 }}>
                    {p.rotulo}{p.tipo === "extra" ? (obra ? " · vai para a descrição" : " · vai para as observações") : p.tipo === "contato" ? " · novo contato" : p.tipo === "endereco" ? " · passa a ser o endereço da obra" : ""}</span>
                  <span style={{ display: "block", fontSize: 13.5, color: "#111827", wordBreak: "break-word" }}>{p.mostrar}</span>
                  {p.atual && <span style={{ display: "block", fontSize: 11.5, color: "#b45309" }}>Substitui: {p.atual}</span>}
                </span>
              </label>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" data-vk-cadastro-ia-aplicar="1" style={{ ...btnP, opacity: marcadas ? 1 : 0.5 }} disabled={!marcadas} onClick={aplicar}>
              {marcadas === 1 ? "Preencher 1 dado" : `Preencher ${marcadas} dados`}</button>
            <button type="button" style={btn} onClick={() => { setPropostas(null); setLidos([]); }}>Descartar</button>
          </div>
        </div>
      )}
      {erro && <div style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 10 }}>{erro}</div>}
      {aplicado && <div data-vk-cadastro-ia-ok="1" style={{ fontSize: 12.5, color: "#047857", marginTop: 10 }}>{aplicado}</div>}
    </div>
  );
}
