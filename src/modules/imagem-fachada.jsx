// imagem-fachada.jsx — o 3D do Projetar vira uma imagem realista da fachada.
//
// O navegador faz só três coisas: fotografa o 3D limpo (sem grade, seleção nem
// etiquetas) no ângulo da tela, junta o que o projeto sabe (telha, portas e
// janelas que aparecem dali) e mostra o resultado ao lado do 3D. O pedido em si
// é escrito no servidor (imagem-projeto.js), a partir de listas fechadas, com a
// ordem de não mudar a geometria. As imagens ficam guardadas por projeto.

const IF_PROPORCOES = [["21:9", 21 / 9], ["16:9", 16 / 9], ["3:2", 1.5], ["4:3", 4 / 3], ["1:1", 1]];
// a proporção aceita mais perto da janela do 3D; tela em pé (celular) sai quadrada,
// senão a casa ficaria pequena no meio de muito céu
function ifProporcao(w, h) {
  if (w > 0 && h > w) return IF_PROPORCOES.find((p) => p[1] === 1);
  const r = Math.log((w || 4) / (h || 3));
  return IF_PROPORCOES.reduce((m, p) => (Math.abs(Math.log(p[1]) - r) < Math.abs(Math.log(m[1]) - r) ? p : m));
}
// abertura da câmera (graus) na nova proporção: os lados nunca são cortados; na tela
// em pé, sobra de céu e chão é que sai
function ifCampo(fov, antes, depois) {
  if (depois >= antes && antes >= 1) return fov;
  return (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (antes / depois)) * 180) / Math.PI;
}

const IF_OPCOES = [
  { id: "hora", rotulo: "Horário", itens: [["dia", "Dia de sol"], ["tarde", "Fim de tarde"], ["noite", "Noite"], ["nublado", "Dia nublado"]] },
  { id: "paredes", rotulo: "Cor das paredes", itens: [["branco", "Branco"], ["areia", "Areia"], ["cinza", "Cinza claro"], ["grafite", "Grafite"], ["terracota", "Terracota"]] },
  { id: "detalhe", rotulo: "Detalhe na fachada", itens: [["nenhum", "Só pintura"], ["madeira", "Madeira"], ["pedra", "Pedra"], ["concreto", "Concreto"]] },
  { id: "paisagismo", rotulo: "Paisagismo", itens: [["simples", "Só gramado"], ["completo", "Com jardim"], ["nenhum", "Sem jardim"]] },
  { id: "entorno", rotulo: "Entorno", itens: [["lote", "Sem vizinhos"], ["rua", "Rua de bairro"], ["condominio", "Condomínio"]] },
];
const ifOpcoesDe = (o) => Object.fromEntries(IF_OPCOES.map((g) => [g.id, g.itens.some(([id]) => id === (o || {})[g.id]) ? o[g.id] : g.itens[0][0]]));
const ifTextoOpcoes = (o) => { const v = ifOpcoesDe(o); return IF_OPCOES.map((g) => g.itens.find(([id]) => id === v[g.id])[1]).join(" · "); };

// O que o projeto sabe. pavs: [{ id, paredes, areas }]; vistas: { "pav|id": { x, y } }
// só com as aberturas que aparecem no ângulo (null = não deu para saber).
function ifFatos(pavs, vistas, desc) {
  const telhas = new Set(), elementos = new Set(), aberturas = [];
  const doSolido = { grama: "grama", piscina: "piscina", rua: "rua", entorno: "calcada", contencao: "contencao", revestimento: "revestimento", pilar: "pilar", parede: "platibanda" };
  for (const p of pavs || []) {
    for (const a of p.areas || []) {
      if (!a || !a.pts || a.pts.length < 3) continue;
      if (a.tipo === "telhado") telhas.add(desc.telha(a));
      else if (a.tipo === "terreno") elementos.add("terreno");
      else if (a.tipo === "solido" && doSolido[a.uso]) elementos.add(doSolido[a.uso]);
      else if (a.tipo === "contrapiso" && ["pedra", "deck", "porcelanato"].includes(a.acab)) elementos.add("piso_" + a.acab);
    }
    if (vistas) for (const w of p.paredes || []) for (const o of w.ab || []) {
      const v = vistas[p.id + "|" + o.id]; if (!v) continue;
      aberturas.push({ ...desc.abertura(o), larg: o.larg, alt: o.alt, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, ...(v.parcial ? { parcial: true } : {}) });
    }
  }
  aberturas.sort((a, b) => a.x - b.x);
  return { telhas: [...telhas], elementos: [...elementos], ...(vistas ? { aberturas } : {}) };
}

// Quais portas e janelas aparecem da câmera, e onde na imagem (0 a 1, a partir
// do canto de cima à esquerda). Um raio da câmera até 35 pontos de cada uma: a que
// está toda atrás de parede, telhado ou de outra esquadria não conta; a que aparece
// só em parte conta, marcada como parcial (senão a IA teria ordem de apagá-la).
function ifAberturasVisiveis(THREE, grupo, camera) {
  grupo.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const malhas = [], porChave = new Map(), tam = new THREE.Vector3();
  const pavDe = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.pav) return q.userData.pav; return ""; };
  grupo.traverse((o) => {
    if (!o.isMesh || o.visible === false) return;
    const ch = o.userData && o.userData.chave;
    o.userData.ifId = typeof ch === "string" && ch[0] === "o" ? pavDe(o) + "|" + ch.slice(1) : null;
    malhas.push(o);
    if (!o.userData.ifId) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const d = o.geometry.boundingBox.getSize(tam).length(), m = porChave.get(o.userData.ifId);
    if (!m || d > m.d) porChave.set(o.userData.ifId, { o, d });
  });
  const raio = new THREE.Raycaster(), saida = {}, de = camera.position.clone();
  for (const [id, { o }] of porChave) {
    const b = o.geometry.boundingBox, P = (fx, fy) => o.localToWorld(new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + (b.max.y - b.min.y) * fy, (b.min.z + b.max.z) / 2));
    let vistos = 0, sx = 0, sy = 0;
    for (let q = 0; q < 35; q++) {
      const fx = 0.04 + 0.92 * ((q % 7) / 6), fy = 0.04 + 0.92 * (Math.floor(q / 7) / 4);
      const p = P(fx, fy), n = p.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) continue;
      const dir = p.clone().sub(de), dist = dir.length(); raio.set(de, dir.normalize()); raio.far = dist + 0.01;
      const h = raio.intersectObjects(malhas, false).find((q) => q.object.userData.ifId !== id);
      if (!h || h.distance > dist - 0.03) { vistos++; sx += n.x; sy += n.y; }
    }
    if (vistos < 2) continue;
    saida[id] = { x: (sx / vistos + 1) / 2, y: (1 - sy / vistos) / 2, ...(vistos < 21 ? { parcial: true } : {}) }; // o meio do que aparece
  }
  return saida;
}

// A foto do 3D: a mesma câmera, na proporção aceita, em tamanho de impressão.
// montar() refaz a cena limpa. Quem chama refaz a cena da tela depois.
function ifFotografar(THREE, T, montar) {
  const tela = T.renderer.getSize(new THREE.Vector2()), asp = tela.x / Math.max(1, tela.y), [nome, prop] = ifProporcao(tela.x, tela.y);
  const W = prop >= 1 ? 1600 : Math.round(1600 * prop), H = prop >= 1 ? Math.round(1600 / prop) : 1600;
  const cam = T.camera.clone(), fundo = T.scene.background, lados = T.lados ? T.lados.visible : false;
  try {
    montar();
    T.group.traverse((o) => { if (o.type === "GridHelper") o.visible = false; });
    if (T.lados) T.lados.visible = false;
    T.scene.background = new THREE.Color(0xffffff);
    e3Sombras(THREE, T.group, T.renderer, T.luz);
    cam.fov = ifCampo(T.camera.fov, asp, prop); cam.aspect = prop; cam.updateProjectionMatrix();
    T.renderer.setSize(W, H, false); T.renderer.render(T.scene, cam);
    const url = T.renderer.domElement.toDataURL("image/jpeg", 0.92);
    return { url, proporcao: nome, vistas: ifAberturasVisiveis(THREE, T.group, cam) };
  } finally {
    T.scene.background = fundo; if (T.lados) T.lados.visible = lados;
    T.renderer.setSize(tela.x, tela.y, false);
  }
}
const ifBlob = (dataUrl) => { const [cab, b64] = String(dataUrl).split(","), bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: (cab.match(/data:([^;]+)/) || [])[1] || "image/jpeg" }); };

// baixa com "Imagem ilustrativa" escrito no canto
async function ifBaixar(url, nome) {
  const r = await buscarPapel(url, nome); if (!r.ok) throw new Error("Não foi possível baixar a imagem agora.");
  const bmp = await createImageBitmap(await r.blob()), c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
  const t = Math.max(14, Math.round(bmp.width / 90)); x.font = `500 ${t}px system-ui, sans-serif`; x.textAlign = "right"; x.textBaseline = "bottom";
  x.lineWidth = Math.max(2, t / 6); x.strokeStyle = "rgba(0,0,0,0.55)"; x.fillStyle = "#ffffff";
  x.strokeText("Imagem ilustrativa", c.width - t, c.height - t * 0.8); x.fillText("Imagem ilustrativa", c.width - t, c.height - t * 0.8);
  const blob = await new Promise((z) => c.toBlob(z, "image/jpeg", 0.95)), u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = `${String(nome || "fachada").replace(/[\\/:*?"<>|]/g, " ")}.jpg`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}

// A janela. Fica montada enquanto uma imagem está sendo gerada, mesmo fechada:
// fechar não perde a imagem. capturar() devolve { url, proporcao, fatos }.
function ImagemFachada({ aberta, projetoId, projetoNome, isMobile, capturar, onFechar, onGerando }) {
  const [st, setSt] = useState(null), [foto, setFoto] = useState(null), [opc, setOpc] = useState(ifOpcoesDe(null));
  const [lista, setLista] = useState(null), [links, setLinks] = useState({}), [ver, setVer] = useState(null);
  const [etapa, setEtapa] = useState(""), [erro, setErro] = useState(""), [seg, setSeg] = useState(0);
  const vivo = useRef(true), escolheu = useRef(false);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const buscarLinks = async (l) => { const us = l.flatMap((i) => [i.url, i.original]).filter(Boolean); if (!us.length) return; try { const m = await linksDosPapeis(us); if (vivo.current) setLinks((x) => ({ ...x, ...m })); } catch (e) {} };
  const carregar = async () => {
    try {
      const [s, l] = await Promise.all([api.ia.imagens.status(), api.ia.imagens.lista(projetoId)]); if (!vivo.current) return;
      setSt(s); setLista(l || []); if (!escolheu.current && l && l[0]) setOpc(ifOpcoesDe(l[0].opcoes)); await buscarLinks(l || []);
      return l || [];
    } catch (e) { if (vivo.current) { setLista((x) => x || []); setErro(e.message || "Não foi possível abrir as imagens deste projeto."); } }
  };
  // cada vez que abre: foto nova do ângulo da tela
  useEffect(() => {
    if (!aberta || etapa) return;
    setErro(""); setVer(null); carregar();
    try { setFoto(capturar()); } catch (e) { setFoto(null); setErro(e.message || "Não foi possível fotografar o 3D."); }
  }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!etapa) return undefined; const t0 = Date.now(); setSeg(0); const t = setInterval(() => setSeg(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t); }, [!!etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  const gerar = async () => {
    setErro(""); setEtapa("enviando"); onGerando(true);
    const antes = new Set((lista || []).map((i) => i.id));
    try {
      const nova = await api.ia.imagens.gerar({ captura: ifBlob(foto.url), projeto: projetoId, fatos: foto.fatos, opcoes: opc, proporcao: foto.proporcao }, (p) => { if (vivo.current && p && p.etapa) setEtapa(p.etapa); });
      const l = await carregar(); if (vivo.current) setVer(((l || []).find((i) => i.id === nova.id) || nova).id);
    } catch (e) {
      // a conexão caiu no meio: a imagem pode ter ficado pronta no servidor
      const l = ["rede", "tempo", "perdida"].includes(e.motivo) ? await carregar() : null, nova = (l || []).find((i) => !antes.has(i.id));
      if (vivo.current) { if (nova) setVer(nova.id); else setErro(e.message || "Não foi possível gerar a imagem."); }
    } finally { if (vivo.current) { setEtapa(""); onGerando(false); } }
  };
  const excluir = async (im) => {
    if (!(await dialogo.confirmar({ titulo: "Excluir esta imagem?", mensagem: "Ela sai do projeto e não dá para recuperar.", confirmar: "Excluir" }))) return;
    try { await api.ia.imagens.excluir(im.id); setVer(null); await carregar(); } catch (e) { setErro(e.message || "Não foi possível excluir."); }
  };
  if (!aberta) return null;

  const btn = { padding: "8px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 14, fontWeight: 500, cursor: "pointer", minHeight: 38, fontFamily: "inherit" };
  const azul = (ok) => ({ ...btn, background: ok ? "#0474f4" : "#8a94a3", borderColor: ok ? "#0474f4" : "#8a94a3", color: "#fff", fontWeight: 600, cursor: ok ? "pointer" : "default" });
  const quadro = { width: "100%", display: "block", borderRadius: 8, border: "1px solid #e5e7eb", background: "#f3f4f6" }, leg = { fontSize: 12.5, color: "#4b5563", marginTop: 6 };
  const im = ver && (lista || []).find((i) => i.id === ver), falta = !st ? "" : !st.configurada ? "Falta cadastrar a chave do Google no servidor. Depois disso o botão libera." : !st.podeGerar ? "Seu acesso permite ver as imagens, não gerar." : st.usadas >= st.limite ? `O limite de ${st.limite} imagens no mês foi atingido.` : "";
  const pode = !!st && !falta && !!foto && !etapa, nAb = foto && foto.fatos && foto.fatos.aberturas ? foto.fatos.aberturas.length : null;
  const passo = { enviando: "Enviando o 3D", reconectando: "Reconectando ao servidor", sem_sinal: "Sem conexão, tentando de novo", guardando: "Guardando a imagem" }[etapa] || "Gerando a imagem";
  const duas = { display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 14, alignItems: "start" };
  const quando = (d) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  const img = (url, alt) => (links[url] ? <img src={links[url]} alt={alt} style={quadro} /> : <div style={{ ...quadro, aspectRatio: "4 / 3", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#6b7280" }}>Carregando…</div>);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 8 : 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Imagem da fachada" data-if-janela="1" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 1040, maxHeight: "92vh", overflowY: "auto", padding: isMobile ? 14 : 20, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Imagem da fachada</div>
          <button style={btn} onClick={onFechar}>Fechar</button>
        </div>
        {im ? (
          <div>
            <div style={duas}>
              <div>{im.original ? img(im.original, "3D do VICKE") : null}<div style={leg}>3D do VICKE</div></div>
              <div>{img(im.url, "Imagem ilustrativa da fachada")}<div style={leg}>Imagem ilustrativa · {quando(im.criadoEm)}</div></div>
            </div>
            <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 10, lineHeight: 1.5 }}>{ifTextoOpcoes(im.opcoes)}. Compare com o 3D antes de mostrar ao cliente: a IA pode trocar um detalhe.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <button style={azul(!!links[im.url])} disabled={!links[im.url]} onClick={() => ifBaixar(im.url, `Fachada - ${projetoNome || "projeto"}`).catch((e) => setErro(e.message))}>Baixar</button>
              <button style={btn} onClick={() => setVer(null)}>Gerar outra</button>
              <button style={{ ...btn, color: "#b91c1c" }} onClick={() => excluir(im)}>Excluir</button>
            </div>
          </div>
        ) : (
          <div style={{ ...duas, gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
            <div>
              {foto ? <img src={foto.url} alt="3D no ângulo da tela" data-if-foto="1" style={quadro} /> : <div style={{ ...quadro, aspectRatio: "4 / 3" }} />}
              <div style={leg}>É este ângulo que vira imagem. Para mudar, feche e gire o 3D.</div>
              {nAb != null && <div data-if-aberturas={nAb} style={{ ...leg, marginTop: 2 }}>{nAb === 0 ? "Nenhuma porta ou janela aparece deste ângulo." : `${nAb} ${nAb === 1 ? "porta ou janela aparece" : "portas e janelas aparecem"} deste ângulo.`} A IA recebe ordem de não criar outras.</div>}
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                {IF_OPCOES.map((g) => (
                  <div key={g.id} style={{ minWidth: 0 }}>
                    <label htmlFor={"if-" + g.id} style={{ display: "block", fontSize: 12.5, color: "#4b5563", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{g.rotulo}</label>
                    <select id={"if-" + g.id} value={opc[g.id]} disabled={!!etapa} onChange={(e) => { const v = e.target.value; escolheu.current = true; setOpc((o) => ({ ...o, [g.id]: v })); }}
                      style={{ width: "100%", boxSizing: "border-box", padding: "9px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827" }}>
                      {g.itens.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <button data-if-gerar="1" style={azul(pode)} disabled={!pode} onClick={gerar}>{etapa ? `${passo}… ${seg}s` : "Gerar imagem"}</button>
              {etapa ? <div role="status" style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 }}>Costuma levar menos de um minuto. Pode fechar esta janela e continuar desenhando: a imagem fica guardada aqui.</div>
                : st && !falta ? <div style={{ fontSize: 12.5, color: "#4b5563" }}>{st.usadas} de {st.limite} imagens usadas neste mês.</div> : null}
              {falta && <div data-if-falta="1" style={{ fontSize: 13, color: "#111827", background: "#f3f4f6", borderRadius: 8, padding: "8px 10px", lineHeight: 1.45 }}>{falta}</div>}
            </div>
          </div>
        )}
        {erro && <div role="alert" style={{ fontSize: 13.5, color: "#b91c1c", marginTop: 12, lineHeight: 1.45 }}>{erro}</div>}
        {lista && lista.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", marginBottom: 8 }}>Imagens deste projeto</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 100 : 140}px, 1fr))`, gap: 8 }}>
              {lista.map((i) => (
                <button key={i.id} data-if-item={i.id} onClick={() => setVer(i.id)} aria-pressed={ver === i.id} title={ifTextoOpcoes(i.opcoes)} style={{ padding: 0, border: ver === i.id ? "2px solid #0474f4" : "2px solid transparent", borderRadius: 10, background: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                  {links[i.url] ? <img src={links[i.url]} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 8, display: "block" }} /> : <div style={{ width: "100%", aspectRatio: "4 / 3", background: "#f3f4f6", borderRadius: 8 }} />}
                  <div style={{ fontSize: 11.5, color: "#4b5563", padding: "4px 2px" }}>{quando(i.criadoEm)}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
