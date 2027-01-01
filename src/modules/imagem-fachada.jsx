// imagem-fachada.jsx — o 3D do Projetar vira uma imagem realista da fachada.
//
// O navegador faz só três coisas: fotografa o 3D limpo (sem grade, seleção nem
// etiquetas) no ângulo da tela, junta o que o projeto sabe (telha, portas e
// janelas que aparecem dali) e mostra o resultado ao lado do 3D. No servidor
// (imagem-projeto.js) o Claude olha o 3D e escreve a direção de arte, o Google
// gera, e o Claude confere a obra. As imagens ficam guardadas por projeto.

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

// "auto" é a primeira de cada grupo: quem decide é o Claude, olhando o 3D
const IF_OPCOES = [
  { id: "hora", rotulo: "Horário", itens: [["auto", "Padrão (nublado)"], ["dia", "Dia de sol"], ["tarde", "Fim de tarde"], ["noite", "Noite"], ["nublado", "Nublado, sóbrio"]] },
  { id: "paredes", rotulo: "Cor das paredes", itens: [["auto", "Cor do projeto"], ["branco", "Branco"], ["areia", "Areia"], ["cinza", "Cinza claro"], ["grafite", "Grafite"], ["terracota", "Terracota"]] },
  { id: "paisagismo", rotulo: "Paisagismo", itens: [["auto", "Com palmeiras"], ["baixo", "Baixo, sem palmeiras"], ["projeto", "Do projeto (IFC)"], ["simples", "Só gramado"], ["nenhum", "Sem jardim"]] },
  { id: "externo", rotulo: "Móveis externos", itens: [["auto", "Padrão (sem móveis)"], ["com", "Com móveis"], ["sem", "Sem móveis"]] },
  { id: "entorno", rotulo: "Entorno", itens: [["auto", "Padrão (condomínio)"], ["lote", "Sem vizinhos"], ["rua", "Rua de bairro"], ["condominio", "Condomínio"]] },
  { id: "carros", rotulo: "Carros na garagem", itens: [["auto", "Sem carros"], ["europeus", "BMW e Mercedes"], ["bmw", "BMW"], ["mercedes", "Mercedes"], ["porsche", "Porsche"]] }, // "auto" aqui é não
];
const ifOpcoesDe = (o) => Object.fromEntries(IF_OPCOES.map((g) => [g.id, g.itens.some(([id]) => id === (o || {})[g.id]) ? o[g.id] : g.itens[0][0]]));
// só o que a pessoa escolheu
const ifTextoOpcoes = (o) => { const v = ifOpcoesDe(o); return IF_OPCOES.filter((g) => v[g.id] !== "auto").map((g) => g.itens.find(([id]) => id === v[g.id])[1]).join(" · "); };

// O ângulo da foto: { modo, giro }. "tela" = o giro que está no 3D; "olhos" = na
// altura de quem está na rua; "alta" = de cima. giro: 0 a 7, de 45 em 45 graus em
// volta da obra (o desenho não diz qual lado é a rua, então dá a volta inteira).
// as vistas prontas, da altura da rua: [id, nome, giros a partir da frente (45° cada)]
const IF_VISTAS = [["esq", "Esquina esquerda", 1], ["frente", "Frente", 0], ["dir", "Esquina direita", 7]];
// o que dá para corrigir clicando na imagem pronta
// tamanho da área que muda: [id, nome, largura sobre a largura da foto] (altura = 3/4); igual ao servidor
const IF_AREAS = [["p", "Pequena", 0.14], ["m", "Média", 0.24], ["g", "Grande", 0.4]];
const IF_CORRIGIR = [["refazer", "Refazer como no 3D"], ["tirar", "Tirar isto"], ["planta", "Pôr planta"]];
const ifGiroDe = (theta) => ((Math.round(theta / (Math.PI / 4)) % 8) + 8) % 8;

// O revestimento que o arquiteto pôs no projeto, pelo nome da peça no arquivo. Cada
// um sai com a sua cor na foto, para a IA saber onde ele começa e termina.
const IF_REVEST = [["ripado", /ripad|\bbrise/, 0x8a5230], ["pedra", /moledo|pedra|arenito|canjiquinha|filete|travertino|basalto/, 0x8f8878], ["granito", /granito|marmore/, 0x5f6468], ["madeira", /madeira|ripad|freijo|cumaru|\bipe\b|\bmdf\b|deck/, 0xb9824e], ["tijolo", /tijol/, 0xa4553a], ["concreto", /concreto/, 0xa3a5a4], ["ceramica", /ceramic|porcelanat|pastilha/, 0xc9c1b4]];
const ifRevest = (nome) => { const t = String(nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return IF_REVEST.find((x) => x[1].test(t)) || null; };
const ifCorDaPeca = (a) => { const v = a && a.uso === "revestimento" && ifRevestDe(a); return v ? v[2] : null; };
const ifRevestDe = (a) => ifRevest([a && a.matIfc, a && a.nomeIfc].filter(Boolean).join(" ")); // o material diz mais que o nome da peça

// em quantos panos o vidro marcado na parede é dividido
const ifPanos = (larg) => Math.max(1, Math.round(larg / 1.6));

// O que o projeto sabe. pavs: [{ id, paredes, areas }]; vistas: { "pav|id": { x, y } }
// só com as aberturas que aparecem no ângulo (null = não deu para saber). pecas: as
// áreas ("pav|a3") que aparecem. O que não aparece não vai para o pedido: dizer que a
// casa tem piscina, numa foto de frente, fez a IA desenhar uma no jardim.
function ifFatos(pavs, vistas, desc, pecas, curvas, obra, extra) {
  const { acab, cobertas, plantas, pintura, muros, marcas, chao, placas } = extra || {}, degraus = ifDegraus(placas, pavs), pisos = ifPisosAoPe(chao, pavs);
  let telhadoEscondido = false; const caixas = [], cem = (c) => ({ x0: Math.round(c.x0 * 100), y0: Math.round(c.y0 * 100), x1: Math.round(c.x1 * 100), y1: Math.round(c.y1 * 100) });
  if (obra) caixas.push({ que: "obra", ...cem(obra) });
  const telhas = new Set(), elementos = new Set(), aberturas = [];
  const doSolido = { grama: "grama", piscina: "piscina", rua: "rua", entorno: "calcada", contencao: "contencao", revestimento: "revestimento", pilar: "pilar", parede: "platibanda" };
  for (const p of pavs || []) {
    for (const [ia, a] of (p.areas || []).entries()) {
      if (!a || !a.pts || a.pts.length < 3) continue;
      const cxp = pecas && pecas[p.id + "|a" + ia];
      if (pecas && !cxp) { if (a.tipo === "telhado") telhadoEscondido = true; continue; }
      const rv = a.tipo === "solido" && a.uso === "revestimento" && !(cobertas && cobertas.has(p.id + "|a" + ia)) && ifRevestDe(a);
      if (cxp && (rv || a.uso === "piscina") && (cxp.x1 - cxp.x0) * (cxp.y1 - cxp.y0) > 0.0004) {
        const que = rv ? "rev_" + rv[0] : "piscina", ja = que === "piscina" && caixas.find((c) => c.que === que), n = cem(cxp);
        if (ja) Object.assign(ja, { x0: Math.min(ja.x0, n.x0), y0: Math.min(ja.y0, n.y0), x1: Math.max(ja.x1, n.x1), y1: Math.max(ja.y1, n.y1) }); else caixas.push({ que, ...n });
      }
      if (a.tipo === "telhado") telhas.add(desc.telha(a));
      else if (a.tipo === "terreno") elementos.add("terreno");
      else if (cobertas && cobertas.has(p.id + "|a" + ia)) continue; // o arquiteto pôs outro acabamento nela
      else if (rv) elementos.add("rev_" + rv[0]);
      else if (a.tipo === "solido" && doSolido[a.uso]) elementos.add(doSolido[a.uso]);
      else if (a.tipo === "contrapiso" && ["pedra", "deck", "porcelanato"].includes(a.acab)) elementos.add("piso_" + a.acab);
    }
    if (vistas) for (const w of p.paredes || []) for (const o of w.ab || []) {
      const v = vistas[p.id + "|" + o.id]; if (!v) continue;
      aberturas.push({ ...desc.abertura(o), larg: o.larg, alt: o.alt, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, ...(v.parcial ? { parcial: true } : {}) });
    }
  }
  // o que o arquiteto definiu clicando na parede: vidro entra como janela fixa, o resto como acabamento
  for (const q of acab || []) {
    const c = pecas && pecas["|r" + q.i]; if (!c) continue;
    if (q.mat === "vidro") { if (vistas) aberturas.push({ tipo: "fixo", mat: "aluminio", cor: "preto", folhas: ifPanos(q.larg), larg: q.larg, alt: q.alt, x: Math.round((c.x0 + c.x1) * 50) / 100, y: Math.round((c.y0 + c.y1) * 50) / 100, y0: Math.round(c.y0 * 100), y1: Math.round(c.y1 * 100), ...(q.apoia ? { apoia: q.apoia } : {}), ...(q.acima ? { acima: q.acima } : {}) }); }
    else { elementos.add("ac_" + q.mat); caixas.push({ que: "ac_" + q.mat, ...cem(c) }); }
  }
  aberturas.sort((a, b) => a.x - b.x);
  return { ...(plantas && plantas.length ? { plantas } : {}), ...(pintura && pintura.cor ? { pintura: pintura.cor } : {}), ...(telhadoEscondido && !telhas.size ? { telhadoEscondido } : {}), telhas: [...telhas], elementos: [...elementos], ...(vistas ? { aberturas } : {}), ...(curvas && curvas.length ? { curvas } : {}), ...(muros && muros.length ? { muros } : {}), ...(degraus ? { degraus } : {}), ...(pisos.length ? { pisos } : {}), ...(marcas && marcas.length ? { jardim: marcas.map((q) => ({ id: q.id, x: Math.round(q.u * 100), y: Math.round(q.v * 100) })) } : {}), ...(caixas.length ? { caixas: caixas.slice(0, 24) } : {}) };
}

// Piso ao pé da parede, antes do gramado: a IA plantava em cima dele. colunas: o que a câmera
// vê de cima para baixo em cada coluna da foto, [{ u, l: [{ v, k: "pav|chave", x, z }] }] → [{ x0, x1, y0, y1, larg }]
function ifPisosAoPe(colunas, pavs) {
  const tipos = new Map(); for (const p of pavs || []) (p.areas || []).forEach((a, i) => a && tipos.set(p.id + "|a" + i, a.tipo === "contrapiso" ? "piso" : a.tipo === "terreno" || (a.tipo === "solido" && a.uso === "grama") ? "verde" : a.tipo === "solido" && !["rua", "entorno", "piscina"].includes(a.uso) ? "parede" : ""));
  const que = (k) => (/\|[pr]\d*/.test(k) ? "parede" : tipos.get(k) || ""), faixas = [];
  for (const c of colunas || []) {
    const t = c.l.map((q) => que(q.k)); let f = null;
    for (let i = t.length - 1; i > 0 && !f; i--) { if (t[i] !== "verde" || t[i - 1] !== "piso") continue; let a = i - 1; while (a > 0 && t[a - 1] === "piso") a--; if (a > 0 && t[a - 1] === "parede") f = { u: c.u, y0: c.l[a].v, y1: c.l[i - 1].v, larg: i - a > 1 ? Math.hypot(c.l[i - 1].x - c.l[a].x, c.l[i - 1].z - c.l[a].z) * (i - a) / (i - a - 1) : 0.5 }; }
    if (!f || f.larg < 0.3) continue; const g = faixas[faixas.length - 1], u = g && g[g.length - 1];
    if (u && f.u - u.u < 0.045 && Math.abs(f.y0 - u.y0) < 0.035 && Math.abs(f.y1 - u.y1) < 0.035) g.push(f); else faixas.push([f]);
  }
  const med = (l) => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)], c = (v) => Math.round(v * 100);
  return faixas.filter((g) => g.length > 1).map((g) => ({ x0: c(g[0].u), x1: c(g[g.length - 1].u), y0: c(Math.min(...g.map((q) => q.y0))), y1: c(Math.max(...g.map((q) => q.y1))), larg: Math.round(med(g.map((q) => q.larg)) * 10) / 10 })).slice(0, 8);
}

// A escada da entrada: placas de piso vizinhas, cada uma um pouco mais alta. Sem a posição dela, a IA
// punha os degraus na frente de outra parede. → { n, de, ate } (0 a 1, do mais baixo ao mais alto) ou null
function ifDegraus(placas, pavs) {
  const piso = new Set(); for (const p of pavs || []) (p.areas || []).forEach((a, i) => { if (a && a.tipo === "contrapiso") piso.add(p.id + "|a" + i); });
  const g = []; for (const q of (placas || []).filter((x) => piso.has(x.k)).sort((a, b) => a.alt - b.alt)) { const u = g.find((z) => { const f = z[z.length - 1], d = q.alt - f.alt; return Math.hypot(f.x - q.x, f.z - q.z) < 1.8 && d > 0.02 && d < 0.3; }); if (u) u.push(q); else g.push([q]); }
  const e = g.sort((a, b) => b.length - a.length)[0]; if (!e || e.length < 2) return null;
  const P = (q) => ({ x: Math.round(q.u * 100) / 100, y: Math.round(q.v * 100) / 100 }); return { n: e.length, de: P(e[0]), ate: P(e[e.length - 1]) };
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

// Os cantos de cada peça da obra: só o que faz sombra (rua, calçada e terreno ficam de fora).
function ifPontosDaObra(THREE, grupo) {
  const cx = new THREE.Box3(), um = new THREE.Box3(), pts = []; grupo.updateMatrixWorld(true);
  grupo.traverse((o) => {
    if (!o.isMesh || o.visible === false || !o.userData.chave || o.userData.semSombra) return;
    um.setFromObject(o); if (um.isEmpty()) return; cx.union(um);
    for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? um.max.x : um.min.x, i & 2 ? um.max.y : um.min.y, i & 4 ? um.max.z : um.min.z));
  });
  return { cx, pts };
}
// quanto a obra ocupa da foto, na largura e na altura: 1 = encosta na borda
function ifOcupa(THREE, cam, pts) {
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); let x = 0, y = 0; const p = new THREE.Vector3(), de = new THREE.Vector3(); cam.getWorldDirection(de);
  for (const q of pts) { if (p.copy(q).sub(cam.position).dot(de) < 0.2) return { x: 99, y: 99 }; p.copy(q).project(cam); x = Math.max(x, Math.abs(p.x)); y = Math.max(y, Math.abs(p.y)); }
  return { x, y };
}
// o retângulo da foto que a obra ocupa (0 a 1, a partir do canto de cima à esquerda)
function ifCaixaNaFoto(THREE, cam, pts) {
  const c = { x0: 1, y0: 1, x1: 0, y1: 0 }, p = new THREE.Vector3(), lim = (v) => Math.min(1, Math.max(0, v));
  for (const q of pts) { p.copy(q).project(cam); if (p.z > 1) continue; c.x0 = Math.min(c.x0, lim((p.x + 1) / 2)); c.x1 = Math.max(c.x1, lim((p.x + 1) / 2)); c.y0 = Math.min(c.y0, lim((1 - p.y) / 2)); c.y1 = Math.max(c.y1, lim((1 - p.y) / 2)); }
  return c;
}
// Põe a câmera no ângulo pedido, na distância em que a obra preenche a foto.
// "tela": o ângulo de quem está olhando; só aproxima, nunca afasta (se a pessoa
// chegou perto de um detalhe, é o detalhe que ela quer). Devolve false nesse caso.
function ifEnquadrar(THREE, cam, obra, ang, campoTela) {
  if (!obra.pts.length) return false;
  const c = obra.cx.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(), cheio = 0.92, ocupa = () => { const o = ifOcupa(THREE, cam, obra.pts); return Math.max(o.x, o.y); };
  if (ang.modo === "tela") {
    const ja = cam.clone(); ja.fov = campoTela; const o = ifOcupa(THREE, ja, obra.pts); if (Math.max(o.x, o.y) >= cheio) return false;
    cam.getWorldDirection(dir).negate();
  } else { const th = (ang.giro * Math.PI) / 4, i = ang.modo === "alta" ? 0.4 : 0; dir.set(Math.cos(th) * Math.cos(i), Math.sin(i), Math.sin(th) * Math.cos(i)); cam.fov = 36; }
  const por = (d) => { cam.position.copy(c).addScaledVector(dir, d); if (ang.modo === "olhos") cam.position.y = 3; cam.lookAt(c); return ocupa(); };
  let a = 2, b = 400; for (let k = 0; k < 26; k++) { const m = (a + b) / 2; if (por(m) > cheio) a = m; else b = m; }
  por(b); return true;
}
// O sol da foto vem de trás e da esquerda de quem fotografa: no 3D ele é fixo, e a
// frente da casa podia sair toda na sombra (parede clara virando cinza para a IA).
// De que lado vem o sol para nenhuma parede à vista ficar toda na sombra (de esquina, a lateral
// ficava): olha para onde as faces verticais visíveis apontam e escolhe o giro que ilumina mais.
function ifGiroDoSol(THREE, T, cam, c) {
  T.group.updateMatrixWorld(true); const malhas = [], raio = new THREE.Raycaster(), N = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false && o.userData.chave) malhas.push(o); });
  for (let i = 0; i < 26; i++) for (let j = 0; j < 12; j++) { raio.setFromCamera(new THREE.Vector2((i + 0.5) / 13 - 1, 1 - (j + 0.5) / 6), cam); const h = raio.intersectObjects(malhas, false)[0]; if (!h || !h.face) continue; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(raio.ray.direction) > 0) n.negate(); if (Math.abs(n.y) < 0.3) N.push(n); }
  const b = Math.atan2(cam.position.z - c.z, cam.position.x - c.x), nota = (g) => N.reduce((t, n) => t + Math.min(0.4, Math.max(-0.2, n.x * Math.cos(b + g) + n.z * Math.sin(b + g))), 0);
  return [0.5, 0.25, -0.25, -0.5, 0.8, -0.8, 1.1, -1.1].reduce((m, g) => (nota(g) > nota(m) + 0.5 ? g : m), 0.5);
}
function ifSol(THREE, T, obra, cam) {
  const s = T.luz && T.luz.sol; if (!s || !obra.pts.length) return; s.castShadow = true; // sombra fraca: forte, virava divisa de material; sem nenhuma, o beiral parecia no mesmo plano da parede
  const c = obra.cx.getCenter(new THREE.Vector3()), r = Math.max(4, obra.cx.getSize(new THREE.Vector3()).length() / 2), a = Math.atan2(cam.position.z - c.z, cam.position.x - c.x) + ifGiroDoSol(THREE, T, cam, c);
  s.position.copy(c).add(new THREE.Vector3(Math.cos(a) * 0.72, 0.62, Math.sin(a) * 0.72).normalize().multiplyScalar(r * 2.2)); s.updateMatrixWorld(); T.renderer.shadowMap.needsUpdate = true;
}
// A cena limpa, com a obra pronta; fazer(obra) fotografa. No fim, tudo volta como estava.
function ifCenaLimpa(THREE, T, montar, fazer) {
  const tela = T.renderer.getSize(new THREE.Vector2()), fundo = T.scene.background, lados = T.lados ? T.lados.visible : false, luzes = [];
  try {
    montar();
    T.group.traverse((o) => { if (o.type === "GridHelper") o.visible = false; });
    if (T.lados) T.lados.visible = false;
    T.scene.background = new THREE.Color(0xffffff);
    e3Sombras(THREE, T.group, T.renderer, T.luz);
    // luz quase igual em todas as faces: parede pintada na sombra saía no mesmo cinza da pedra,
    // e a IA punha pedra nela. As linhas de borda já mostram os volumes.
    T.scene.children.forEach((o) => { if (!o.isLight) return; luzes.push([o, o.intensity, o.groundColor ? o.groundColor.getHex() : null]); o.intensity = o.isHemisphereLight ? 0.84 : o === (T.luz && T.luz.sol) ? 0.26 : 0; if (o.groundColor) o.groundColor.setHex(0xf4f4f4); });
    return fazer(ifPontosDaObra(THREE, T.group), tela);
  } finally {
    luzes.forEach(([o, i, g]) => { o.intensity = i; if (g != null) o.groundColor.setHex(g); });
    T.scene.background = fundo; if (T.lados) T.lados.visible = lados;
    if (T.luz && T.luz.sol) T.luz.sol.castShadow = true;
    T.renderer.setSize(tela.x, tela.y, false);
  }
}

// ── Acabamento definido no clique ──────────────────────────────
// Guardado pelo ponto clicado e o lado da parede, e não pelo número da peça: vale
// depois de editar o desenho ou importar o IFC de novo, enquanto a parede estiver ali.
// { x, y, z: no desenho (metros), n: [x, y, z] para onde a face olha, mat }
const IF_ACAB = [["pedra", "Pedra moledo", 0x8f8878], ["ripado", "Madeira ripada", 0x8a5230], ["madeira", "Madeira lisa", 0xb9824e], ["granito", "Granito escuro", 0x5f6468], ["concreto", "Concreto aparente", 0xa3a5a4], ["tijolo", "Tijolo aparente", 0xa4553a], ["ceramica", "Porcelanato claro", 0xc9c1b4], ["branco", "Pintura branca", 0xffffff], ["grafite", "Pintura grafite", 0x3f444a], ["vidro", "Vidro fixo", 0x8fc7ea]];
// Plantas que a pessoa põe na foto, clicando no gramado: [id, nome, altura em metros]
const IF_JARDIM = [["capim", "Capim", 0.7], ["agave", "Agave", 0.8], ["monstera", "Costela-de-adão", 1], ["filodendro", "Filodendro", 0.9], ["palmeira_baixa", "Palmeira baixa", 2.2], ["moreia", "Moreia", 0.6], ["alpinia", "Alpínia", 1.2], ["buxinho", "Buxinho", 0.6], ["lavanda", "Lavanda", 0.5], ["arbusto", "Arbusto", 1], ["arvore", "Árvore", 4], ["gramado", "Só gramado", 0.1]];
const ifNomePlanta = (id) => (IF_JARDIM.find((x) => x[0] === id) || ["", ""])[1];
// materiais que podem ter foto de referência, entre os que aparecem no ângulo
const ifMateriaisDaFoto = (fatos) => [...new Set(((fatos && fatos.elementos) || []).map((e) => (/^(?:ac|rev)_(.+)$/.exec(e) || [])[1]).filter(Boolean))].filter((id) => !["branco", "grafite", "vidro"].includes(id));
const ifNomeAcab = (id) => (IF_ACAB.find((x) => x[0] === id) || ["", ""])[1];
// A face inteira da peça a partir de um triângulo dela: anda pelos vizinhos enquanto a
// superfície não faz canto (até 25°), então parede curva vem inteira. Já no mundo, 6 mm à frente.
function ifFaceDaPeca(THREE, o, tri, olha) {
  const g = o.geometry, pos = g.getAttribute("position"), ix = g.index, nT = Math.floor((ix ? ix.count : pos.count) / 3), P = [], N = [], arestas = new Map(), ch = (v) => `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`;
  for (let t = 0; t < nT; t++) {
    const v = [0, 1, 2].map((j) => o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(t * 3 + j) : t * 3 + j))), n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    P.push(v); N.push(n.lengthSq() > 1e-14 ? n.normalize() : null); if (!N[t]) continue; const k = v.map(ch);
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const c = k[a] < k[b] ? k[a] + "|" + k[b] : k[b] + "|" + k[a]; if (!arestas.has(c)) arestas.set(c, []); arestas.get(c).push(t); }
  }
  if (!N[tri]) return null; const sinal = N[tri].dot(olha) >= 0 ? 1 : -1, visto = new Set([tri]), fila = [tri], out = [];
  while (fila.length) { const t = fila.pop(), k = P[t].map(ch); for (const v of P[t]) { const q = v.clone().addScaledVector(N[t], 0.006 * sinal); out.push(q.x, q.y, q.z); }
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const u of arestas.get(k[a] < k[b] ? k[a] + "|" + k[b] : k[b] + "|" + k[a]) || []) if (!visto.has(u) && N[u] && N[u].dot(N[t]) > 0.906) { visto.add(u); fila.push(u); } }
  return out;
}
const ifPavDe = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.pav) return q.userData.pav; return ""; };
// Pinta na cena os acabamentos definidos. Devolve o que achou, com as medidas, e as peças cobertas.
function ifPintarAcab(THREE, T, lista) {
  T.group.updateMatrixWorld(true); const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false && o.userData.chave) malhas.push(o); });
  const { cx, cz } = T.centro || { cx: 0, cz: 0 }, raio = new THREE.Raycaster(), achados = [], cobertas = new Set(), vidros = [], postas = [];
  (lista || []).forEach((q, i) => {
    const n = new THREE.Vector3(...q.n), p = new THREE.Vector3(q.x - cx, q.z, q.y - cz); raio.set(p.clone().addScaledVector(n, 0.12), n.clone().negate()); raio.far = 0.3;
    const h = raio.intersectObjects(malhas, false)[0]; if (!h || !/^[pa]/.test(h.object.userData.chave)) return;
    const f = ifFaceDaPeca(THREE, h.object, h.faceIndex, n); if (!f) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(f, 3)); g.computeVertexNormals(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, q.mat === "sel" ? new THREE.MeshBasicMaterial({ color: 0x0474f4, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ color: (IF_ACAB.find((x) => x[0] === q.mat) || IF_ACAB[0])[2], side: THREE.DoubleSide }));
    m.userData.chave = "r" + i; m.userData.semSombra = true; m.userData.acab = q.mat; T.group.add(m); postas.push(m); const b = g.boundingBox; if (q.mat === "vidro") vidros.push({ f, n, i });
    achados.push({ i, mat: q.mat, larg: Math.round(Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) * 100) / 100, alt: Math.round((b.max.y - b.min.y) * 100) / 100 });
    if (h.object.userData.chave[0] === "a") cobertas.add(ifPavDe(h.object) + "|" + h.object.userData.chave);
  });
  for (const v of vidros) { const l = ifEncostar(THREE, T, malhas.concat(postas), v), q = achados.find((x) => x.i === v.i); if (l.embaixo) q.apoia = l.embaixo; if (l.paredeEmCima) q.acima = "parede"; ifCaixilho(THREE, T, v, ifPanos(q.larg)); }
  return { achados, cobertas };
}
// Desenho do material na parede, em metros e seguindo a perspectiva: só com a cor, a IA às vezes
// trocava pedra por madeira. A foto do material continua mandando na aparência.
const IF_DESENHO = {
  // moledo: pedras de 20 a 60 cm, irregulares, com a face abaulada e a junta funda. Grandes e chapadas, a IA copiava assim
  pedra: `vec2 ifW = ifUV + 0.05 * vec2(sin(ifUV.y * 5.3 + ifUV.x * 2.1), sin(ifUV.x * 4.7 + ifUV.y * 1.7)), ifQ = ifW / vec2(0.34, 0.38), ifC = floor(ifQ); float ifA = 9.0, ifB = 9.0, ifI = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g = ifC + vec2(float(i), float(j)); float a = fract(sin(dot(g, vec2(127.1, 311.7))) * 4375.85), b = fract(sin(dot(g, vec2(269.5, 183.3))) * 4375.85), c = fract(a * 7.0 + b * 3.0); float d = distance(g + 0.06 + 0.88 * vec2(a, b), ifQ) - 0.22 * c; if (d < ifA) { ifB = ifA; ifA = d; ifI = c; } else if (d < ifB) ifB = d; }
    float ifE = ifB - ifA, ifG = fract(sin(dot(floor(ifUV * 70.0), vec2(12.99, 78.23))) * 4375.85);
    diffuseColor.rgb = mix(vec3(0.4, 0.375, 0.33), mix(vec3(0.6, 0.57, 0.51), vec3(0.76, 0.72, 0.65), ifI) * (0.82 + 0.2 * smoothstep(0.04, 0.36, ifE)) * (0.92 + 0.16 * ifG), smoothstep(0.02, 0.07, ifE));`,
  ripado: "diffuseColor.rgb = fract(ifUV.x / 0.14) < 0.32 ? vec3(0.2, 0.11, 0.06) : vec3(0.46, 0.27, 0.16);",
};
function ifDesenhar(T) {
  T.group.traverse((o) => {
    const m = o.isMesh && o.material; if (!m || !m.isMeshLambertMaterial || m.userData.ifDes) return;
    const c = m.color.getHex(), id = Object.keys(IF_DESENHO).find((k) => IF_ACAB.find((x) => x[0] === k)[2] === c); if (!id) return;
    m.userData.ifDes = id; m.customProgramCacheKey = () => "if-" + id;
    m.onBeforeCompile = (g) => {
      g.vertexShader = g.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 ifP; varying vec3 ifN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nifP = (modelMatrix * vec4(position, 1.0)).xyz; ifN = normalize(mat3(modelMatrix) * normal);");
      g.fragmentShader = g.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 ifP; varying vec3 ifN;").replace("#include <color_fragment>", `#include <color_fragment>\n{ vec2 ifUV = abs(ifN.y) > 0.7 ? ifP.xz : vec2(ifP.z * ifN.x - ifP.x * ifN.z, ifP.y); ${IF_DESENHO[id]} }`);
    };
    m.needsUpdate = true;
  });
}
// Garagem e varanda com telhado e vigas, mas sem laje nem forro no arquivo: vista de baixo, a IA via
// um vão e fazia teto com frestas. Fecha na altura de baixo da viga em volta. → [{ pts, z }]
function ifForros(areas) {
  const cx = (p) => { const x = p.map((q) => q.x), y = p.map((q) => q.y); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; }, l = (areas || []).filter((a) => a && Array.isArray(a.pts) && a.pts.length > 2 && !a.furo);
  const lajes = l.filter((a) => a.tipo === "laje").map((a) => ({ c: cx(a.pts), z: a.cota || 0 })), vigas = l.filter((a) => a.tipo === "solido" && a.uso === "parede" && a.esp >= 0.3 && a.esp < 2 && a.cota > 2).map((a) => ({ c: cx(a.pts), z: a.cota }));
  return l.filter((a) => a.tipo === "telhado" && Number.isFinite(a.cota)).map((a) => {
    const c = cx(a.pts), mx = (c[0] + c[1]) / 2, my = (c[2] + c[3]) / 2; if (lajes.some((q) => q.z > 2 && q.z < a.cota + 0.3 && mx > q.c[0] && mx < q.c[1] && my > q.c[2] && my < q.c[3])) return null;
    const perto = vigas.filter((v) => v.z < a.cota - 0.05 && v.c[0] < c[1] + 0.6 && v.c[1] > c[0] - 0.6 && v.c[2] < c[3] + 0.6 && v.c[3] > c[2] - 0.6); if (!perto.length) return null;
    const pp = perto.map((v) => v.z), z = Math.max(...pp); if (pp.length < 2 || a.cota - z > 1.5) return null;
    const lim = perto.filter((v) => Math.abs(v.z - z) < 0.05).reduce((q, v) => [Math.min(q[0], Math.max(v.c[0], c[0] - 0.4)), Math.max(q[1], Math.min(v.c[1], c[1] + 0.4)), Math.min(q[2], Math.max(v.c[2], c[2] - 0.4)), Math.max(q[3], Math.min(v.c[3], c[3] + 0.4))], c.slice());
    return { x0: lim[0] + 0.1, x1: lim[1] - 0.1, y0: lim[2] + 0.1, y1: lim[3] - 0.1, z: z + 0.02 }; // some dentro da viga
  }).filter(Boolean);
}
function ifPorForros(THREE, T, forros) {
  const { cx, cz } = T.centro || { cx: 0, cz: 0 };
  for (const f of forros || []) { const m = new THREE.Mesh(new THREE.BoxGeometry(f.x1 - f.x0, 0.03, f.y1 - f.y0), new THREE.MeshLambertMaterial({ color: 0xe9e6df })); m.position.set((f.x0 + f.x1) / 2 - cx, f.z + 0.015, (f.y0 + f.y1) / 2 - cz); m.userData.semSombra = true; T.group.add(m); }
}
// O quadro preto e os montantes do vidro marcado na parede: liso e azul, a IA esquecia a divisória.
function ifCaixilho(THREE, T, { f, n, i }, panos) {
  if (Math.abs(n.y) > 0.1) return; const u = new THREE.Vector3(-n.z, 0, n.x).normalize(), d = new THREE.Vector3(n.x, 0, n.z).normalize(); let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < f.length; k += 3) { const a = f[k] * u.x + f[k + 2] * u.z; u0 = Math.min(u0, a); u1 = Math.max(u1, a); y0 = Math.min(y0, f[k + 1]); y1 = Math.max(y1, f[k + 1]); }
  const p = f[0] * d.x + f[2] * d.z + 0.02, e = 0.06, L = u1 - u0, A = y1 - y0; if (L < 0.3 || A < 0.3) return; const cor = new THREE.MeshLambertMaterial({ color: 0x1d2126 });
  const barra = (a, y, l, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, 0.04), cor); m.position.set(u.x * a + d.x * p, y, u.z * a + d.z * p); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); m.userData.chave = "r" + i; m.userData.acab = "vidro"; m.userData.semSombra = true; T.group.add(m); };
  for (const y of [y0 + e / 2, y1 - e / 2]) barra((u0 + u1) / 2, y, L, e);
  for (let k = 0; k <= panos; k++) barra(k === 0 ? u0 + e / 2 : k === panos ? u1 - e / 2 : u0 + L * k / panos, (y0 + y1) / 2, e, A);
}
// Entre o vidro e o revestimento de baixo (ou de cima) o arquivo costuma deixar uma tira
// de parede de poucos cm. Pintada de outra cor, a IA fez dela uma faixa de quase 1 m:
// até 25 cm, a tira recebe o revestimento vizinho, no plano dele. → { embaixo, emcima }
function ifEncostar(THREE, T, malhas, { f, n }) {
  const sai = {}; if (Math.abs(n.y) > 0.1) return sai;
  const u = new THREE.Vector3(-n.z, 0, n.x).normalize(), d = new THREE.Vector3(n.x, 0, n.z).normalize(), raio = new THREE.Raycaster();
  const faixa = (F) => { const r = { u0: Infinity, u1: -Infinity, y0: Infinity, y1: -Infinity }; for (let k = 0; k < F.length; k += 3) { const a = F[k] * u.x + F[k + 2] * u.z; r.u0 = Math.min(r.u0, a); r.u1 = Math.max(r.u1, a); r.y0 = Math.min(r.y0, F[k + 1]); r.y1 = Math.max(r.y1, F[k + 1]); } return r; };
  const V = faixa(f), larg = V.u1 - V.u0, prof = f[0] * d.x + f[2] * d.z; if (larg < 0.3) return sai;
  const ponto = (a, y, p) => new THREE.Vector3(u.x * a + d.x * p, y, u.z * a + d.z * p);
  const ver = (k, y) => { raio.set(ponto(V.u0 + larg * k, y, prof + 0.25), d.clone().negate()); raio.far = 0.5; return raio.intersectObjects(malhas, false)[0] || null; };
  const deQue = (h) => { const o = h.object, c = o.material && o.material.color ? o.material.color.getHex() : -1; if (o.userData.acab) return o.userData.acab === "sel" || o.userData.acab === "vidro" ? "" : "ac_" + o.userData.acab; const r = /^a/.test(o.userData.chave) && IF_REVEST.find((x) => x[2] === c); return r ? "rev_" + r[0] : ""; };
  for (const [lado, s] of [["embaixo", -1], ["emcima", 1]]) {
    const borda = s < 0 ? V.y0 : V.y1; let y = borda, h = null, que = "";
    for (let k = 0; k < 4; k++) {
      h = ver(0.5, y + s * 0.02); if (!h) break; que = deQue(h); if (que) break;
      if (s > 0 && !h.object.userData.acab && /^[pa]/.test(h.object.userData.chave)) sai.paredeEmCima = true;
      if (h.object.userData.acab || !/^[pa]/.test(h.object.userData.chave)) { h = null; break; } // já escolhido à mão, ou não é parede
      const F = ifFaceDaPeca(THREE, h.object, h.faceIndex, n), r = F && faixa(F); if (!r || Math.min(r.u1, V.u1) - Math.max(r.u0, V.u0) < larg * 0.9) { h = null; break; }
      y = s < 0 ? r.y0 : r.y1; if (Math.abs(y - borda) > 0.25) { h = null; break; }
    }
    if (!h || !que || ![0.15, 0.85].every((k) => { const q = ver(k, y + s * 0.02); return q && deQue(q) === que; })) continue;
    sai[lado] = que; if (Math.abs(y - borda) < 0.01) continue;
    const p = Math.max(prof, h.point.x * d.x + h.point.z * d.z) + 0.008, a0 = s < 0 ? y - 0.02 : borda, a1 = s < 0 ? borda : y + 0.02, q = [ponto(V.u0, a0, p), ponto(V.u1, a0, p), ponto(V.u1, a1, p), ponto(V.u0, a1, p)];
    const deFrente = new THREE.Vector3().subVectors(q[1], q[0]).cross(new THREE.Vector3().subVectors(q[2], q[0])).dot(d) > 0, ordem = deFrente ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; // virada para fora: senão a luz escurece a tira
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ordem.flatMap((k) => [q[k].x, q[k].y, q[k].z]), 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, h.object.material.clone()); m.material.side = THREE.DoubleSide; m.userData.chave = h.object.userData.chave; m.userData.pav = ifPavDe(h.object); m.userData.semSombra = true; if (h.object.userData.acab) m.userData.acab = h.object.userData.acab; T.group.add(m);
  }
  return sai;
}
// ── Paisagismo do projeto ──────────────────────────────────────
// [id, nome no arquivo, altura em metros quando o nome não diz]
const IF_PLANTAS = [["palmeira_real", /palmeira (real|imperial)/, 9], ["coqueiro", /coco (da|anao)|coqueiro/, 9], ["palmeira", /palmeira|areca|fenix|phoenix|butia/, 4], ["ipe_amarelo", /ipe.*amarel/, 4], ["ipe", /\bipe\b/, 4], ["moreia", /moreia|dietes/, 0.6], ["alpinia", /alpinia/, 1.2], ["buxinho", /buxinho|buxus/, 0.6], ["agave", /agave/, 0.8], ["filodendro", /filodendro|philodendron|guaimbe|xanadu/, 0.9], ["monstera", /monstera|costela/, 1], ["strelitzia", /strelitzia|estrelicia/, 1.4], ["heliconia", /helicon/, 1.8], ["clusia", /clusia/, 1.5], ["podocarpo", /podocarp/, 2.5], ["yucca", /yuc[ck]a|dracena|dracaena|pata de elefante/, 1.8], ["cica", /\bcica|cycas/, 1.2], ["bambu", /bambu/, 4], ["jabuticabeira", /jabuticab/, 3], ["oliveira", /oliveira|olive/, 3], ["bougainville", /bougain|primavera/, 2], ["lavanda", /lavanda/, 0.5], ["capim", /capim|grama preta|clorofito|barba de serpente|liriope/, 0.5], ["arbusto", /arbusto|shrub|bush/, 1], ["arvore", /arvore|tree|\brpc\b|_rpc/, 4]];
function ifPlantaDe(nome) {
  const t = String(nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), q = IF_PLANTAS.find((x) => x[1].test(t)); if (!q) return null;
  const h = t.match(/h ?= ?(\d+(?:[.,]\d+)?) ?m/), d = t.match(/(\d{2,4}) ?x ?(\d{2,4})/), alt = h ? parseFloat(h[1].replace(",", ".")) : d ? +d[2] / 100 : q[2];
  return { id: q[0], alt: alt > 0.1 && alt < 30 ? alt : q[2] };
}
// As plantas que aparecem no ângulo, em grupos da mesma espécie (vizinhas até 2,5 m), com o lugar na foto.
function ifPlantasNaFoto(THREE, T, camera, plantas) {
  if (!plantas || !plantas.length) return []; const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false) malhas.push(o); });
  const { cx, cz } = T.centro || { cx: 0, cz: 0 }, raio = new THREE.Raycaster(), de = camera.position.clone(), vis = [];
  for (const q of plantas) {
    const s = ifPlantaDe(q.nome); if (!s) continue; let ok = false, pe = null;
    for (const f of [0.9, 0.5]) { const p = new THREE.Vector3(q.x - cx, (q.z || 0) + s.alt * f, q.y - cz), n = p.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1.3 || n.z > 1) continue; const d = p.clone().sub(de), L = d.length(); raio.set(de, d.normalize()); raio.far = L - 0.1; if (!raio.intersectObjects(malhas, false)[0]) { ok = true; break; } }
    if (!ok) continue; pe = new THREE.Vector3(q.x - cx, q.z || 0, q.y - cz).project(camera); vis.push({ ...s, x: q.x, y: q.y, u: (pe.x + 1) / 2, v: (1 - pe.y) / 2 });
  }
  const grupos = [];
  for (const q of vis) { const junto = grupos.filter((g) => g.id === q.id && g.l.some((w) => Math.hypot(w.x - q.x, w.y - q.y) < 2.5)); if (!junto.length) { grupos.push({ id: q.id, l: [q] }); continue; } junto[0].l.push(q); for (const g of junto.slice(1)) { junto[0].l.push(...g.l); grupos.splice(grupos.indexOf(g), 1); } }
  const cem = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100);
  return grupos.map((g) => ({ id: g.id, n: g.l.length, alt: Math.round(Math.max(...g.l.map((q) => q.alt)) * 10) / 10, x0: cem(Math.min(...g.l.map((q) => q.u))), x1: cem(Math.max(...g.l.map((q) => q.u))), y: cem(Math.max(...g.l.map((q) => q.v))) })).sort((a, b) => b.alt - a.alt || b.n - a.n).slice(0, 24);
}

// Onde o pé de cada planta escolhida cai na foto (0 a 1), só as que aparecem → [{ i, id, u, v }]
function ifMarcasDoJardim(THREE, T, camera, jardim) {
  if (!jardim || !jardim.length) return []; const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false) malhas.push(o); });
  const { cx, cz } = T.centro || { cx: 0, cz: 0 }, raio = new THREE.Raycaster(), de = camera.position.clone(), sai = [];
  jardim.forEach((q, i) => {
    const pe = new THREE.Vector3(q.x - cx, q.z || 0, q.y - cz), n = pe.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) return;
    const alt = (IF_JARDIM.find((x) => x[0] === q.id) || [0, 0, 0.5])[2];
    if (![0.1, alt * 0.9].some((h) => { const p = pe.clone(); p.y += h; const d = p.sub(de), L = d.length(); raio.set(de, d.normalize()); raio.far = L - 0.1; return !raio.intersectObjects(malhas, false)[0]; })) return;
    sai.push({ i, id: q.id, u: Math.round((n.x + 1) * 500) / 1000, v: Math.round((1 - n.y) * 500) / 1000 });
  });
  return sai.slice(0, 40);
}

// Quais áreas da obra (telhado, piscina, grama, deck…) aparecem na foto: até 60
// pontos espalhados pelas faces de cada peça, com um raio da câmera em cada um.
// Devolve { "pav|a3": { x0, y0, x1, y1 } }: onde o que se vê de cada uma está na foto.
// inteiras: as que precisam da posição certa (piscina, revestimento); nas outras basta saber que aparecem.
function ifPecasVisiveis(THREE, grupo, camera, inteiras) {
  const malhas = [], porChave = new Map(), pavDe = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.pav) return q.userData.pav; return ""; };
  grupo.traverse((o) => { if (!o.isMesh || o.visible === false) return; malhas.push(o); const ch = o.userData.chave; if (typeof ch === "string" && /^[ar]\d+$/.test(ch)) { const k = pavDe(o) + "|" + ch; if (!porChave.has(k)) porChave.set(k, []); porChave.get(k).push(o); } });
  const raio = new THREE.Raycaster(), de = camera.position.clone(), sai = {}, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), PESOS = [[1 / 3, 1 / 3, 1 / 3], [0.94, 0.03, 0.03], [0.03, 0.94, 0.03], [0.03, 0.03, 0.94], [0.48, 0.48, 0.04], [0.04, 0.48, 0.48], [0.48, 0.04, 0.48]], nP = PESOS.length;
  for (const [k, l] of porChave) {
    let vistos = 0, testados = 0; const cx = { x0: 1, y0: 1, x1: 0, y1: 0 }, toda = !!inteiras && inteiras.has(k), teto = toda ? 240 : 60;
    fora: for (const o of l) {
      const g = o.geometry, pos = g.getAttribute("position"), ix = g.index, nT = Math.floor((ix ? ix.count : pos.count) / 3), passo = Math.max(1, Math.ceil(nT * nP / (teto / l.length)));
      for (let q = 0; q < nT * nP; q += passo) {
        const t = Math.floor(q / nP), w = PESOS[q % nP], v = (j) => (ix ? ix.getX(t * 3 + j) : t * 3 + j);
        A.fromBufferAttribute(pos, v(0)); B.fromBufferAttribute(pos, v(1)); C.fromBufferAttribute(pos, v(2));
        const p = new THREE.Vector3().addScaledVector(A, w[0]).addScaledVector(B, w[1]).addScaledVector(C, w[2]); o.localToWorld(p);
        const n = p.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) continue;
        const dir = p.clone().sub(de), dist = dir.length(); raio.set(de, dir.normalize()); raio.far = dist + 0.02; testados++;
        const h = raio.intersectObjects(malhas, false)[0]; if (!h || h.distance > dist - 0.03 || h.object.userData.chave === o.userData.chave) { vistos++; const x = (n.x + 1) / 2, y = (1 - n.y) / 2; cx.x0 = Math.min(cx.x0, x); cx.x1 = Math.max(cx.x1, x); cx.y0 = Math.min(cx.y0, y); cx.y1 = Math.max(cx.y1, y); }
        if (vistos >= 3 && !toda) break fora;
      }
    }
    if (vistos >= 3 || (vistos && vistos >= testados / 3)) sai[k] = cx;
  }
  return sai;
}

// Paredes e muros curvos que aparecem na foto: por onde a borda de cima passa (0 a 1)
// e quanto viram. curvas: [{ pts: [{x,y}…], h, nivel }], no desenho.
function ifCurvasNaFoto(THREE, T, camera, curvas) {
  const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false) malhas.push(o); });
  const raio = new THREE.Raycaster(), de = camera.position.clone(), { cx, cz } = T.centro || { cx: 0, cz: 0 }, sai = [];
  for (const c of curvas || []) {
    if (!c.pts || c.pts.length < 3) continue;
    let giro = 0; for (let k = 1; k + 1 < c.pts.length; k++) { const a = c.pts[k - 1], b = c.pts[k], d = c.pts[k + 1]; giro += Math.atan2((b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x), (b.x - a.x) * (d.x - b.x) + (b.y - a.y) * (d.y - b.y)); }
    const graus = Math.round(Math.abs(giro) * 180 / Math.PI); if (graus < 4) continue;
    const vis = [];
    for (const q of c.pts) {
      const p = new THREE.Vector3(q.x - cx, (c.nivel || 0) + c.h, q.y - cz), n = p.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) continue;
      const dir = p.clone().sub(de), dist = dir.length(); raio.set(de, dir.normalize()); raio.far = dist; const h = raio.intersectObjects(malhas, false)[0];
      if (!h || h.distance > dist - 0.5) vis.push({ x: Math.round((n.x + 1) * 50) / 100, y: Math.round((1 - n.y) * 50) / 100 });
    }
    if (vis.length < 2) continue; if (vis[0].x > vis[vis.length - 1].x) vis.reverse();
    sai.push({ graus, muro: c.h < 2.3, de: vis[0], meio: vis[Math.floor(vis.length / 2)], ate: vis[vis.length - 1] });
  }
  return sai.sort((a, b) => a.de.x - b.de.x).slice(0, 8);
}

// o que a câmera vê na metade de baixo da obra, coluna por coluna (para ifPisosAoPe)
function ifColunasDoChao(THREE, T, camera, caixa) {
  const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false && o.userData.chave) malhas.push(o); }); if (!caixa) return [];
  const raio = new THREE.Raycaster(), sai = [], y0 = (caixa.y0 + caixa.y1) / 2, y1 = Math.min(0.99, caixa.y1 + 0.06);
  for (let u = Math.max(0.02, caixa.x0); u <= Math.min(0.98, caixa.x1); u += 0.02) { const l = []; for (let v = y0; v <= y1; v += 0.0075) { raio.setFromCamera(new THREE.Vector2(u * 2 - 1, 1 - v * 2), camera); const h = raio.intersectObjects(malhas, false)[0]; if (h) l.push({ v, k: ifPavDe(h.object) + "|" + h.object.userData.chave, x: h.point.x, z: h.point.z }); } sai.push({ u, l }); }
  return sai;
}

// Placas pequenas e rasas perto do chão que aparecem na foto: candidatas a degrau (ifDegraus escolhe)
function ifPlacasNaFoto(THREE, T, camera) {
  const l = [], cx = new THREE.Box3(), t = new THREE.Vector3(), c = new THREE.Vector3();
  T.group.traverse((o) => { if (!o.isMesh || o.visible === false || !/^a\d+$/.test(o.userData.chave || "")) return; cx.setFromObject(o); cx.getSize(t); if (t.y > 0.35 || t.x * t.z < 0.25 || t.x * t.z > 5 || Math.min(t.x, t.z) < 0.25 || cx.max.y > 1.5) return; cx.getCenter(c); c.y = cx.max.y; const n = c.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) return; l.push({ k: ifPavDe(o) + "|" + o.userData.chave, x: c.x, z: c.z, alt: c.y, u: (n.x + 1) / 2, v: (1 - n.y) / 2 }); });
  return l;
}

// Muros baixos e retos que aparecem na foto, com a altura de verdade e por onde a borda de
// cima passa: sem isso a IA fez um muro de 2 m de uma mureta de 30 cm. muros: [{ a, b, t, h, nivel, vao }]
function ifMurosNaFoto(THREE, T, camera, muros) {
  const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false) malhas.push(o); });
  const raio = new THREE.Raycaster(), de = camera.position.clone(), { cx, cz } = T.centro || { cx: 0, cz: 0 }, sai = [], r2 = (v) => Math.round(v * 100) / 100;
  for (const m of muros || []) {
    const comp = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y), vis = [];
    for (let k = 0; k <= 12; k++) {
      const f = 0.02 + 0.96 * k / 12, p = new THREE.Vector3(m.a.x + (m.b.x - m.a.x) * f - cx, (m.nivel || 0) + m.h, m.a.y + (m.b.y - m.a.y) * f - cz), n = p.clone().project(camera); if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1 || n.z > 1) continue;
      const dir = p.clone().sub(de), dist = dir.length(); raio.set(de, dir.normalize()); raio.far = dist; const h = raio.intersectObjects(malhas, false)[0];
      if (!h || h.distance > dist - (m.t || 0.15) - 0.15) vis.push({ x: r2((n.x + 1) / 2), y: r2((1 - n.y) / 2) });
    }
    if (vis.length < 3) continue; if (vis[0].x > vis[vis.length - 1].x) vis.reverse();
    const v = { h: r2(m.h), comp: r2(comp), de: vis[0], ate: vis[vis.length - 1], ...(m.vao ? { vao: m.vao } : {}) }; if (Math.hypot(v.ate.x - v.de.x, v.ate.y - v.de.y) >= 0.015) sai.push(v);
  }
  return sai.sort((a, b) => a.de.x - b.de.x).slice(0, 12);
}

// A foto do 3D, em tamanho de impressão. montar() refaz a cena limpa. Quem chama
// refaz a cena da tela depois.
function ifFotografar(THREE, T, montar, angulo, curvas, inteiras, extra) {
  const { acab, plantas, muros, jardim, forros } = extra || {};
  return ifCenaLimpa(THREE, T, montar, (obra, tela) => {
    ifPorForros(THREE, T, forros);
    const { cam, nome, prop } = ifCameraDaFoto(THREE, T, obra, tela, angulo), ac = ifPintarAcab(THREE, T, acab);
    ifSol(THREE, T, obra, cam);
    ifDesenhar(T); T.renderer.setSize(1600, Math.round(1600 / prop), false); T.renderer.render(T.scene, cam);
    const url = T.renderer.domElement.toDataURL("image/jpeg", 0.92), todas = new Set([...(inteiras || []), ...ac.achados.map((q) => "|r" + q.i)]);
    return { url, proporcao: nome, vistas: ifAberturasVisiveis(THREE, T.group, cam), pecas: ifPecasVisiveis(THREE, T.group, cam, todas), obra: ifCaixaNaFoto(THREE, cam, obra.pts), curvas: ifCurvasNaFoto(THREE, T, cam, curvas), placas: ifPlacasNaFoto(THREE, T, cam), muros: ifMurosNaFoto(THREE, T, cam, muros), chao: ifColunasDoChao(THREE, T, cam, ifCaixaNaFoto(THREE, cam, obra.pts)), marcas: ifMarcasDoJardim(THREE, T, cam, jardim), acab: ac.achados, cobertas: ac.cobertas, plantas: ifPlantasNaFoto(THREE, T, cam, plantas) };
  });
}
// A câmera da foto, no ângulo pedido e na proporção que o gerador aceita.
function ifCameraDaFoto(THREE, T, obra, tela, angulo) {
  const ang = angulo || { modo: "tela", giro: 0 }, cam = T.camera.clone(), asp = tela.x / Math.max(1, tela.y), campoTela = T.camera.fov;
  const tentar = (n, v) => { cam.position.copy(T.camera.position); cam.quaternion.copy(T.camera.quaternion); cam.fov = campoTela; cam.aspect = v; return ifEnquadrar(THREE, cam, obra, ang, ifCampo(campoTela, asp, v)) && [n, v]; };
  let sai = tentar("3:2", 1.5);
  if (sai && ifOcupa(THREE, cam, obra.pts).y < 0.6) sai = tentar("16:9", 16 / 9) || sai; // casa baixa e comprida: foto mais larga, com menos céu
  if (sai && ang.modo !== "tela" && sai[0] === "16:9" && ifOcupa(THREE, cam, obra.pts).y < 0.5) sai = tentar("21:9", 21 / 9) || sai; // de esquina: panorâmica
  if (!sai) { sai = ifProporcao(tela.x, tela.y); cam.position.copy(T.camera.position); cam.quaternion.copy(T.camera.quaternion); cam.fov = ifCampo(campoTela, asp, sai[1]); }
  cam.aspect = sai[1]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); if (ang.modo !== "tela") ifAproximar(THREE, cam, obra.pts); return { cam, nome: sai[0], prop: sai[1] };
}
// Recorta o quadro em volta da obra, sem mexer na câmera (as verticais continuam retas). Com a casa
// pequena no meio do branco, a IA aproximava por conta própria e levava os erros junto (31/12/2026).
function ifAproximar(THREE, cam, pts) {
  const v = new THREE.Vector3(); let a = 1, b = 0, c = 1, d = 0;
  for (const q of pts) { v.copy(q).project(cam); if (v.z > 1) return; const x = (v.x + 1) / 2, y = (1 - v.y) / 2; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
  const k = Math.max((b - a) / 0.94, (d - c) / 0.62, 0.4); if (!(k < 0.985) || b <= a) return;
  const W = 1600, H = W / cam.aspect; cam.setViewOffset(W, H, ((a + b) / 2 - k / 2) * W, ((c + d) / 2 - k * 0.54) * H, k * W, k * H); cam.updateMatrixWorld(true);
}
// Que superfície está no ponto clicado da foto (0 a 1, a partir do canto de cima à esquerda).
// → { i } se já tem acabamento definido; { x, y, z, n } se é parede; null se não é.
// { chao: true, x, y, z } se é gramado ou terreno, onde dá para pôr planta.
function ifTocarFoto(THREE, T, montar, angulo, acab, fx, fy, ehParede, ehChao) {
  return ifCenaLimpa(THREE, T, montar, (obra, tela) => {
    const { cam } = ifCameraDaFoto(THREE, T, obra, tela, angulo); ifPintarAcab(THREE, T, acab); T.group.updateMatrixWorld(true);
    const malhas = []; T.group.traverse((o) => { if (o.isMesh && o.visible !== false) malhas.push(o); });
    const raio = new THREE.Raycaster(); raio.setFromCamera(new THREE.Vector2(fx * 2 - 1, 1 - fy * 2), cam); const h = raio.intersectObjects(malhas, false)[0]; if (!h) return null;
    const ch = String(h.object.userData.chave || ""); if (/^r\d+$/.test(ch)) return { i: +ch.slice(1) };
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(raio.ray.direction) > 0) n.negate();
    const r3 = (v) => Math.round(v * 1000) / 1000, { cx, cz } = T.centro || { cx: 0, cz: 0 };
    if (ehChao && n.y > 0.5 && ehChao(ch, ifPavDe(h.object))) return { chao: true, x: r3(h.point.x + cx), y: r3(h.point.z + cz), z: r3(h.point.y) };
    if (!ehParede(ch, ifPavDe(h.object))) return null;
    return { x: r3(h.point.x + cx), y: r3(h.point.z + cz), z: r3(h.point.y), n: [r3(n.x), r3(n.y), r3(n.z)] };
  });
}
// uma foto qualquer (arquivo ou imagem do projeto) no tamanho que basta para referência
async function ifReduzir(blob, lado = 1600) {
  let bmp; try { bmp = await createImageBitmap(blob); } catch (e) { throw new Error("Não consegui abrir esta imagem. Use JPG ou PNG."); }
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((z) => c.toBlob(z, "image/jpeg", 0.9));
}
const ifBlob = (dataUrl) => { const [cab, b64] = String(dataUrl).split(","), bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: (cab.match(/data:([^;]+)/) || [])[1] || "image/jpeg" }); };

// baixa a imagem como ela foi gerada, em tamanho cheio
async function ifBaixar(url, nome) {
  const r = await buscarPapel(url, nome); if (!r.ok) throw new Error("Não foi possível baixar a imagem agora.");
  const b = await r.blob(), u = URL.createObjectURL(b), a = document.createElement("a"), ext = b.type === "image/png" ? "png" : b.type === "image/webp" ? "webp" : "jpg";
  a.href = u; a.download = `${String(nome || "fachada").replace(/[\\/:*?"<>|]/g, " ")}.${ext}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}

// A janela. Fica montada enquanto uma imagem está sendo gerada, mesmo fechada:
// fechar não perde a imagem. capturar() devolve { url, proporcao, fatos }.
function ImagemFachada({ aberta, projetoId, projetoNome, isMobile, capturar, frente, frenteSugerida, tocar, acab, onAcab, jardim, fotosMat, onMudar, temPlantas, onFechar, onGerando }) {
  const [st, setSt] = useState(null), [foto, setFoto] = useState(null), [opc, setOpc] = useState(ifOpcoesDe(null));
  const [lista, setLista] = useState(null), [links, setLinks] = useState({}), [ver, setVer] = useState(null);
  const [etapa, setEtapa] = useState(""), [erro, setErro] = useState(""), [seg, setSeg] = useState(0);
  const [angulo, setAngulo] = useState({ modo: "olhos", giro: 0 }), [base, setBase] = useState(0), [ref, setRef] = useState(null), arqRef = useRef(null);
  const [marcada, setMarcada] = useState(null); // superfície clicada: { i } já definida, ou o ponto da parede
  const [troca, setTroca] = useState({ hora: "", carros: "" }); // na imagem aberta: muda só isto, a casa fica
  const [pontos, setPontos] = useState([]), [ponto, setPonto] = useState(null); // correções clicadas na imagem pronta: { x, y, acao, id }; ponto = a que está aberta
  const limparAjuste = () => { setTroca({ hora: "", carros: "" }); setPontos([]); setPonto(null); };
  const [plantar, setPlantar] = useState(null); // ponto do gramado clicado: { i } já com planta, ou { x, y, z, u, v }
  const arqMat = useRef(null), matDe = useRef("");
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const buscarLinks = async (l) => { const us = l.flatMap((i) => [i.url, i.original]).filter(Boolean); if (!us.length) return; try { const m = await linksDosPapeis(us); if (vivo.current) setLinks((x) => ({ ...x, ...m })); } catch (e) {} };
  const carregar = async () => {
    try {
      const [s, l] = await Promise.all([api.ia.imagens.status(), api.ia.imagens.lista(projetoId)]); if (!vivo.current) return;
      setSt(s); setLista(l || []); await buscarLinks(l || []);
      return l || [];
    } catch (e) { if (vivo.current) { setLista((x) => x || []); setErro(e.message || "Não foi possível abrir as imagens deste projeto."); } }
  };
  const fotografar = (a, l, marca, j) => { setAngulo(a); setErro(""); setMarcada(marca || null); setPlantar(null); try { setFoto(capturar(a, l || acab, j || jardim)); } catch (e) { setFoto(null); setErro(e.message || "Não foi possível fotografar o 3D."); } };
  // clicar na parede da foto: ela acende, e a escolha do acabamento vale para todos os ângulos
  const clicarNaFoto = (e) => {
    if (travado || !podeEditar) return; const q = e.currentTarget.getBoundingClientRect(), fx = (e.clientX - q.left) / q.width, fy = (e.clientY - q.top) / q.height;
    let m = null; try { m = tocar(angulo, acab, fx, fy); } catch (x) { setErro(x.message || "Não consegui ler a parede clicada."); return; }
    if (!m) { fotografar(angulo); setErro("Aí não dá. Clique no meio de uma parede para o acabamento, ou no gramado para pôr uma planta."); return; }
    if (m.chao) { if (marcada) fotografar(angulo); setErro(""); setPlantar({ x: m.x, y: m.y, z: m.z, u: fx, v: fy }); return; }
    const l = m.i != null ? acab.map((x, k) => (k === m.i ? { ...x, mat: "sel" } : x)) : [...acab, { ...m, mat: "sel" }]; fotografar(angulo, l, m);
  };
  const definir = (mat) => {
    const l = marcada.i != null ? (mat ? acab.map((x, k) => (k === marcada.i ? { ...x, mat } : x)) : acab.filter((_, k) => k !== marcada.i)) : mat ? [...acab, { ...marcada, mat }] : acab;
    if (l !== acab) onAcab(l); fotografar(angulo, l);
  };
  // planta no ponto clicado (ou troca, ou tira, a que já está lá)
  const porPlanta = (id) => {
    const l = plantar.i != null ? (id ? jardim.map((x, k) => (k === plantar.i ? { ...x, id } : x)) : jardim.filter((_, k) => k !== plantar.i)) : [...jardim, { id, x: plantar.x, y: plantar.y, z: plantar.z }];
    onMudar({ jardim: l }); fotografar(angulo, null, null, l);
  };
  // foto do material de verdade: fica guardada no projeto, pequena
  const fotoDoMaterial = async (f) => {
    const id = matDe.current; setErro("");
    try { const b = await ifReduzir(f, 640), url = await new Promise((z, x) => { const r = new FileReader(); r.onload = () => z(r.result); r.onerror = x; r.readAsDataURL(b); }); onMudar({ fotos: { ...(fotosMat || {}), [id]: url } }); }
    catch (e) { setErro(e.message || "Não consegui abrir esta imagem."); }
  };
  const materiaisIr = () => ifMateriaisDaFoto(foto && foto.fatos).filter((id) => (fotosMat || {})[id]).slice(0, 3).map((id) => ({ id, blob: ifBlob(fotosMat[id]) }));
  // imagem que serve de modelo de jardim, materiais e luz: do projeto ou de um arquivo
  const usarReferencia = async (pegar) => { setErro(""); try { const b = await ifReduzir(await pegar()); setRef({ blob: b, url: await new Promise((z, x) => { const f = new FileReader(); f.onload = () => z(f.result); f.onerror = x; f.readAsDataURL(b); }) }); return true; } catch (e) { setErro(e.message || "Não consegui abrir esta imagem."); return false; } };
  // cada vez que abre: a frente da casa
  useEffect(() => {
    if (!aberta || etapa) return;
    setErro(""); setVer(null); limparAjuste(); carregar();
    const g = frente != null ? frente : frenteSugerida(); setBase(g); fotografar({ modo: "olhos", giro: g });
  }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!etapa) return undefined; const t0 = Date.now(); setSeg(0); const t = setInterval(() => setSeg(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t); }, [!!etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  // gera uma nova, ou ajusta a que está aberta (vira outra imagem; a de antes fica)
  const gerar = async (ajustarId) => {
    setErro(""); setEtapa("enviando"); onGerando(true);
    const antes = new Set((lista || []).map((i) => i.id)), andar = (p) => { if (vivo.current && p && p.etapa) setEtapa(p.etapa); };
    try {
      const nova = ajustarId ? await api.ia.imagens.ajustar(ajustarId, "", andar, materiaisIr(), pontos.some((q) => q.acao) ? { pontos: pontos.filter((q) => q.acao) } : troca) : await api.ia.imagens.gerar({ captura: ifBlob(foto.url), projeto: projetoId, fatos: foto.fatos, opcoes: opc, proporcao: foto.proporcao, referencia: ref && ref.blob, materiais: materiaisIr() }, andar);
      if (vivo.current) limparAjuste();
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
  const conf = im && im.conferencia, difs = conf && conf.diferencas ? conf.diferencas : [];
  const travado = !!etapa, podeEditar = !!st && st.podeGerar, btnAng = { ...btn, padding: "6px 4px", minHeight: 34, fontSize: 12.5, whiteSpace: "nowrap" }; const prontos = pontos.filter((q) => q.acao), mudarPonto = (k, x) => setPontos((l) => l.map((q, i) => (i === k ? { ...q, ...x } : q))), tirarPonto = (k) => { setPontos((l) => l.filter((_, i) => i !== k)); setPonto(null); };
  const pode = !!st && !falta && !!foto && !travado && !marcada && !plantar, nAb = foto && foto.fatos && foto.fatos.aberturas ? foto.fatos.aberturas.length : null;
  const podeAjustar = !!prontos.length || !!troca.hora || !!troca.carros;
  const podeCorrigir = !!im && !!im.original && !!links[im.url] && !falta && !etapa;
  const passo = { enviando: "Enviando o 3D", analisando: "Preparando o pedido", gerando: "Gerando a imagem", conferindo: "Claude conferindo com o 3D", corrigindo: "Saiu com erro, corrigindo", ajustando: "Ajustando a imagem", reconectando: "Reconectando ao servidor", sem_sinal: "Sem conexão, tentando de novo", guardando: "Guardando a imagem" }[etapa] || "Gerando a imagem";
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
        {im && etapa && (
          <div role="status" data-if-andamento="1" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, border: "1px solid #0474f4", background: "#eef5ff", borderRadius: 8, padding: "8px 10px 8px 12px", marginBottom: 12 }}>
            <div style={{ fontSize: 13.5, color: "#111827", minWidth: 0 }}>{passo}… {seg}s</div>
            <button style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => setVer(null)}>Ver a que está gerando</button>
          </div>
        )}
        {im ? (
          <div>
            <div style={duas}>
              <div>{im.original ? img(im.original, "3D do VICKE") : null}<div style={leg}>3D do VICKE</div></div>
              <div>
                <div style={{ position: "relative" }}>
                  <div data-if-corrigir={podeCorrigir ? "1" : undefined} style={{ cursor: podeCorrigir ? "crosshair" : "default" }} onClick={(e) => { if (!podeCorrigir) return; if (prontos.length >= 3) { setErro("São até 3 correções por vez. Corrija estas primeiro."); return; } const q = e.currentTarget.getBoundingClientRect(); setErro(""); setPontos((l) => [...l.filter((p) => p.acao), { x: (e.clientX - q.left) / q.width, y: (e.clientY - q.top) / q.height, acao: "", id: "", area: "m", prop: q.width / q.height }]); setPonto(prontos.length); }}>{img(im.url, "Imagem da fachada. Clique onde precisa corrigir")}</div>
                  {ponto != null && pontos[ponto] && (() => { const q = pontos[ponto], w = IF_AREAS.find((x) => x[0] === q.area)[2], h = Math.min(1, w * 0.75 * q.prop); return <div data-if-area={q.area} style={{ position: "absolute", pointerEvents: "none", boxSizing: "border-box", border: "2px solid #0474f4", borderRadius: 4, width: `${w * 100}%`, height: `${h * 100}%`, left: `${Math.min(1 - w, Math.max(0, q.x - w / 2)) * 100}%`, top: `${Math.min(1 - h, Math.max(0, q.y - h / 2)) * 100}%` }} />; })()}
                  {pontos.map((q, k) => <button key={k} type="button" data-if-ponto={k} aria-label={`Correção ${k + 1}`} disabled={!!etapa} onClick={() => setPonto(k)} style={{ position: "absolute", left: `${q.x * 100}%`, top: `${q.y * 100}%`, width: 24, height: 24, transform: "translate(-50%, -50%)", padding: 0, borderRadius: "50%", border: "2px solid #fff", boxShadow: "0 0 0 1px rgba(0,0,0,0.35)", background: ponto === k ? "#0474f4" : "#111827", color: "#fff", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>{k + 1}</button>)}
                </div>
                <div style={leg}>Imagem gerada · {quando(im.criadoEm)}</div>
              </div>
            </div>
            {(im.ideia || ifTextoOpcoes(im.opcoes)) && <div data-if-ideia="1" style={{ fontSize: 13.5, color: "#111827", marginTop: 10, lineHeight: 1.5 }}>{[im.ideia, ifTextoOpcoes(im.opcoes)].filter(Boolean).join(" ")}</div>}
            {conf && conf.feita ? (
              <div data-if-conferencia={difs.length} style={{ background: "#f3f4f6", borderRadius: 8, padding: "10px 12px", marginTop: 10, fontSize: 13, lineHeight: 1.5, color: "#111827" }}>
                <div style={{ fontWeight: 600 }}>{difs.length ? "O Claude comparou com o 3D e ainda viu diferenças:" : "O Claude comparou com o 3D e não viu diferença na obra."}</div>
                {difs.length > 0 && <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{difs.map((x, k) => { const p = x.ponto, ja = p && pontos.some((q) => q.x === p.x && q.y === p.y); return <li key={k}>{x.o_que}{p && podeCorrigir && !ja && prontos.length < 3 ? <button data-if-marcar={k} style={{ border: "none", background: "none", padding: "2px 6px", color: "#0474f4", fontWeight: 600, fontSize: 13, fontFamily: "inherit", cursor: "pointer" }} onClick={() => { setErro(""); setPontos((l) => [...l.filter((q) => q.acao), { ...p, id: "", prop: 16 / 9 }]); setPonto(null); }}>Marcar para corrigir</button> : ja ? <span style={{ color: "#4b5563" }}> (marcado)</span> : null}</li>; })}</ul>}
                <div style={{ color: "#4b5563", marginTop: 4 }}>{conf.corrigida ? "A primeira versão tinha erro na obra e o VICKE já corrigiu. " : ""}Confira você também antes de mostrar ao cliente.</div>
              </div>
            ) : <div style={{ fontSize: 13, color: "#4b5563", marginTop: 10, lineHeight: 1.5 }}>Esta imagem não foi conferida pelo Claude. Compare com o 3D antes de mostrar ao cliente.</div>}
            {im.original && !falta && !etapa && (
              <div data-if-ajuste="1" style={{ marginTop: 12 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "#111827", marginBottom: 6 }}>Corrigir esta imagem, sem refazer a casa</div>
                {ponto != null && pontos[ponto] ? (
                  <div data-if-ponto-aberto="1" style={{ border: "1px solid #0474f4", borderRadius: 8, padding: 10, marginBottom: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 6 }}>Ponto {ponto + 1}: só muda o que está dentro do quadro azul</div>
                    <div role="group" aria-label="Tamanho da área" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginBottom: 10 }}>
                      {IF_AREAS.map(([id, n]) => <button key={id} data-if-tamanho={id} aria-pressed={pontos[ponto].area === id} onClick={() => mudarPonto(ponto, { area: id })} style={{ ...btn, minHeight: 32, padding: "4px 8px", fontSize: 12.5, ...(pontos[ponto].area === id ? { background: "#eef5ff", borderColor: "#0474f4", color: "#0474f4" } : {}) }}>{n}</button>)}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 4 }}>O que fazer</div>
                    <div style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 1 : 3}, minmax(0, 1fr))`, gap: 6 }}>
                      {IF_CORRIGIR.map(([id, n]) => <button key={id} data-if-acao={id} aria-pressed={pontos[ponto].acao === id || (id === "planta" && pontos[ponto].planta)} onClick={() => { if (id === "planta") mudarPonto(ponto, { planta: true, acao: "" }); else { mudarPonto(ponto, { acao: id, id: "", planta: false }); setPonto(null); } }} style={{ ...btn, minHeight: 36, padding: "6px 8px", fontSize: 13, ...(pontos[ponto].acao === id || (id === "planta" && pontos[ponto].planta) ? { background: "#eef5ff", borderColor: "#0474f4", color: "#0474f4" } : {}) }}>{n}</button>)}
                    </div>
                    {pontos[ponto].planta && (
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 2 : 4}, minmax(0, 1fr))`, gap: 6, marginTop: 8 }}>
                        {IF_JARDIM.map(([id, n]) => <button key={id} data-if-ponto-planta={id} onClick={() => { mudarPonto(ponto, { acao: "planta", id }); setPonto(null); }} style={{ ...btn, padding: "5px 8px", minHeight: 34, fontSize: 12.5, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n}</button>)}
                      </div>
                    )}
                    <button style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13, marginTop: 8 }} onClick={() => tirarPonto(ponto)}>{pontos[ponto].acao ? "Tirar esta correção" : "Cancelar"}</button>
                  </div>
                ) : <div style={{ ...leg, marginTop: 0, marginBottom: 8 }}>Clique na imagem gerada, bem em cima do que está errado.{prontos.length ? "" : " Para mudar o material de uma parede, defina no 3D e gere de novo."}</div>}
                {prontos.length > 0 && (
                  <ul data-if-correcoes={prontos.length} style={{ listStyle: "none", margin: "0 0 10px", padding: 0, display: "grid", gap: 4 }}>
                    {pontos.map((q, k) => (q.acao ? <li key={k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 13, color: "#111827" }}><span>{k + 1}. {q.acao === "planta" ? `Pôr ${ifNomePlanta(q.id).toLowerCase()}` : IF_CORRIGIR.find((x) => x[0] === q.acao)[1]}</span><button style={{ ...btn, minHeight: 28, padding: "2px 10px", fontSize: 12.5 }} onClick={() => tirarPonto(k)}>Tirar</button></li> : null))}
                  </ul>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 8 }}>
                  {[["hora", "Luz", "Manter a luz"], ["carros", "Carros", "Manter como está"]].map(([id, n, manter]) => (
                    <div key={id} style={{ minWidth: 0 }}>
                      <label htmlFor={"if-troca-" + id} style={{ display: "block", fontSize: 12.5, color: "#4b5563", marginBottom: 4 }}>{n}</label>
                      <select id={"if-troca-" + id} value={prontos.length ? "" : troca[id]} disabled={prontos.length > 0} onChange={(e) => { const v = e.target.value; setTroca((t) => ({ ...t, [id]: v })); }} style={{ width: "100%", boxSizing: "border-box", padding: "9px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827" }}>
                        <option value="">{manter}</option>
                        {IF_OPCOES.find((g) => g.id === id).itens.filter(([v]) => id === "carros" || v !== "auto").map(([v, t]) => <option key={v} value={v === "auto" ? "sem" : v}>{t}</option>)}
                      </select>
                    </div>))}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 6 }}>
                  <button data-if-ajustar="1" style={{ ...btn, color: "#0474f4", borderColor: "#0474f4", fontWeight: 600, opacity: podeAjustar ? 1 : 0.5 }} disabled={!podeAjustar} onClick={() => gerar(im.id)}>{prontos.length ? (prontos.length === 1 ? "Corrigir 1 ponto" : `Corrigir ${prontos.length} pontos`) : "Corrigir"}</button>
                  <div style={{ fontSize: 12.5, color: "#4b5563", flex: "1 1 220px", lineHeight: 1.45 }}>{prontos.length ? "Só a área marcada muda, e esta versão continua guardada. Cada ponto conta como uma imagem, ou duas se a primeira não encaixar." : "Esta versão continua guardada. Trocar a luz ou os carros redesenha a foto toda: confira a casa depois."}</div>
                </div>
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              <button style={azul(!!links[im.url])} disabled={!links[im.url]} onClick={() => ifBaixar(im.url, `Fachada - ${projetoNome || "projeto"}`).catch((e) => setErro(e.message))}>Baixar</button>
              {!etapa && <button style={btn} title="A IA desenha a casa de novo: pode sair diferente desta" onClick={() => setVer(null)}>Gerar do zero</button>}
              <button style={{ ...btn, display: etapa ? "none" : undefined }} data-if-mesmo="1" disabled={!links[im.url] || !!etapa} onClick={async () => { if (await usarReferencia(async () => { const q = await buscarPapel(im.url); if (!q.ok) throw new Error("Não consegui abrir esta imagem agora."); return q.blob(); })) setVer(null); }}>Outro ângulo com este visual</button>
              <button style={{ ...btn, color: "#b91c1c" }} onClick={() => excluir(im)}>Excluir</button>
            </div>
          </div>
        ) : (
          <div style={{ ...duas, gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
            <div>
              {foto ? (
                <div style={{ position: "relative" }}>
                  <img src={foto.url} alt="3D no ângulo da foto. Clique numa parede para definir o acabamento, ou no gramado para pôr uma planta" data-if-foto="1" onClick={clicarNaFoto} style={{ ...quadro, cursor: podeEditar && !travado ? "pointer" : "default" }} />
                  {[...(foto.marcas || []).map((q) => ({ ...q, sel: !!plantar && plantar.i === q.i })), ...(plantar && plantar.i == null ? [{ i: -1, u: plantar.u, v: plantar.v, sel: true }] : [])].map((q) => (
                    <button key={q.i} type="button" data-if-marca={q.i} title={q.i < 0 ? "Aqui" : ifNomePlanta(q.id)} aria-label={q.i < 0 ? "Ponto escolhido" : `${ifNomePlanta(q.id)}: trocar ou tirar`} disabled={q.i < 0 || travado || !podeEditar} onClick={() => { if (marcada) fotografar(angulo); setErro(""); setPlantar({ i: q.i }); }}
                      style={{ position: "absolute", left: `${q.u * 100}%`, top: `${q.v * 100}%`, width: 24, height: 24, transform: "translate(-50%, -50%)", padding: 0, border: "none", background: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <span style={{ width: q.sel ? 14 : 10, height: q.sel ? 14 : 10, borderRadius: "50%", background: q.sel ? "#0474f4" : "#111827", border: "2px solid #fff", boxShadow: "0 0 0 1px rgba(0,0,0,0.35)", boxSizing: "content-box" }} />
                    </button>))}
                </div>) : <div style={{ ...quadro, aspectRatio: "4 / 3" }} />}
              {plantar ? (
                <div data-if-plantar="1" style={{ border: "1px solid #0474f4", borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 8 }}>{plantar.i != null ? `Hoje: ${ifNomePlanta((jardim[plantar.i] || {}).id)}. Trocar por:` : "O que plantar no ponto azul:"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 2 : 3}, minmax(0, 1fr))`, gap: 6 }}>
                    {IF_JARDIM.map(([id, n]) => <button key={id} data-if-planta={id} onClick={() => porPlanta(id)} style={{ ...btn, padding: "5px 8px", minHeight: 34, fontSize: 12.5, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n}</button>)}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13 }} onClick={() => setPlantar(null)}>Cancelar</button>
                    {plantar.i != null && <button data-if-tirar-planta="1" style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13, color: "#b91c1c" }} onClick={() => porPlanta(null)}>Tirar planta</button>}
                  </div>
                </div>
              ) : marcada ? (
                <div data-if-acab="1" style={{ border: "1px solid #0474f4", borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 8 }}>{marcada.i != null ? `Hoje: ${ifNomeAcab((acab[marcada.i] || {}).mat)}. Trocar por:` : "Acabamento da parede em azul:"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 2 : 3}, minmax(0, 1fr))`, gap: 6 }}>
                    {IF_ACAB.map(([id, n, c]) => <button key={id} data-if-mat={id} onClick={() => definir(id)} style={{ ...btn, display: "flex", alignItems: "center", gap: 7, padding: "5px 8px", minHeight: 34, fontSize: 12.5, minWidth: 0 }}><span style={{ width: 14, height: 14, borderRadius: 4, border: "1px solid #9ca3af", background: "#" + c.toString(16).padStart(6, "0"), flex: "none" }} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n}</span></button>)}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13 }} onClick={() => fotografar(angulo)}>Cancelar</button>
                    {marcada.i != null && <button data-if-tirar="1" style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13, color: "#b91c1c" }} onClick={() => definir(null)}>Tirar acabamento</button>}
                  </div>
                </div>
              ) : podeEditar ? <div data-if-dica="1" style={leg}>Clique numa parede para definir o acabamento, ou no gramado para pôr uma planta.{acab.length || jardim.length ? ` Já definido, para todos os ângulos: ${[acab.length && `${acab.length} ${acab.length === 1 ? "parede" : "paredes"}`, jardim.length && `${jardim.length} ${jardim.length === 1 ? "planta" : "plantas"}`].filter(Boolean).join(" e ")}.` : ""}</div> : null}
              <div role="group" aria-label="Ângulo da foto" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginTop: 8 }}>
                {IF_VISTAS.map(([id, n, d]) => { const g = (base + d) % 8, on = angulo.giro === g; return <button key={id} data-if-vista={id} aria-pressed={on} disabled={travado} onClick={() => fotografar({ modo: "olhos", giro: g })} style={{ ...btnAng, background: on ? "#eef5ff" : "#fff", borderColor: on ? "#0474f4" : "#d1d5db", color: on ? "#0474f4" : "#111827" }}>{isMobile ? n.replace("Esquina ", "Esq. ") : n}</button>; })}
                <button data-if-gira="1" style={btnAng} disabled={travado} onClick={() => fotografar({ ...angulo, giro: (angulo.giro + 1) % 8 })}>◀ Girar</button>
                <button data-if-frente="1" style={{ ...btnAng, color: angulo.giro === base ? "#9ca3af" : "#0474f4", cursor: angulo.giro === base ? "default" : "pointer" }} disabled={travado || !podeEditar || angulo.giro === base} onClick={() => { setBase(angulo.giro); onMudar({ frente: angulo.giro }); }}>Esta é a frente</button>
                <button data-if-gira="-1" style={btnAng} disabled={travado} onClick={() => fotografar({ ...angulo, giro: (angulo.giro + 7) % 8 })}>Girar ▶</button>
              </div>
              <div style={leg}>É este ângulo que vira imagem. Se a vista Frente não for a frente da casa, gire até ela e toque em Esta é a frente.</div>
              {nAb != null && <div data-if-aberturas={nAb} style={{ ...leg, marginTop: 2 }}>{nAb === 0 ? "Nenhuma porta ou janela aparece deste ângulo." : `${nAb} ${nAb === 1 ? "porta ou janela aparece" : "portas e janelas aparecem"} deste ângulo.`} A IA recebe ordem de não criar outras.</div>}
              {foto && foto.proporcao === "21:9" && opc.carros !== "auto" && <div data-if-sem-carro="1" style={{ ...leg, marginTop: 2 }}>Nesta vista de esquina a imagem sai sem carros: para caber os dois, a IA mudava a garagem. Os carros entram na vista de frente.</div>}
              {temPlantas && opc.paisagismo === "projeto" && <div data-if-plantas="1" style={{ ...leg, marginTop: 2 }}>O jardim segue as plantas do arquivo IFC.</div>}
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>A imagem segue sempre o mesmo padrão. O acabamento você define clicando na parede da foto; mude abaixo só o que quiser diferente.</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                {IF_OPCOES.map((g) => (
                  <div key={g.id} style={{ minWidth: 0, ...(g.id === "carros" ? { gridColumn: "1 / -1" } : {}) }}>
                    <label htmlFor={"if-" + g.id} style={{ display: "block", fontSize: 12.5, color: "#4b5563", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{g.rotulo}</label>
                    <select id={"if-" + g.id} value={opc[g.id]} disabled={!!etapa} onChange={(e) => { const v = e.target.value; setOpc((o) => ({ ...o, [g.id]: v })); }}
                      style={{ width: "100%", boxSizing: "border-box", padding: "9px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827" }}>
                      {g.itens.filter(([id]) => id !== "projeto" || temPlantas).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              {podeEditar && ifMateriaisDaFoto(foto && foto.fatos).length > 0 && (
                <div data-if-fotos="1">
                  <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 4 }}>Foto do material de verdade (opcional)</div>
                  <input ref={arqMat} type="file" accept="image/*" style={{ display: "none" }} data-if-arquivo-mat="1" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) fotoDoMaterial(f); }} />
                  <div style={{ display: "grid", gap: 6 }}>
                    {ifMateriaisDaFoto(foto && foto.fatos).slice(0, 3).map((id) => { const u = (fotosMat || {})[id]; return (
                      <div key={id} data-if-material={id} style={{ display: "flex", alignItems: "center", gap: 10, border: "1px solid #d1d5db", borderRadius: 8, padding: "5px 6px 5px 8px", minHeight: 34 }}>
                        {u && <img src={u} alt={`Foto de ${ifNomeAcab(id)}`} style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 6, flex: "none" }} />}
                        <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ifNomeAcab(id)}</div>
                        <button style={{ ...btn, minHeight: 30, padding: "3px 10px", fontSize: 12.5 }} disabled={!!etapa} onClick={() => { matDe.current = id; if (arqMat.current) arqMat.current.click(); }}>{u ? "Trocar" : "Enviar foto"}</button>
                        {u && <button data-if-tirar-foto={id} style={{ ...btn, minHeight: 30, padding: "3px 10px", fontSize: 12.5 }} disabled={!!etapa} onClick={() => { const x = { ...fotosMat }; delete x[id]; onMudar({ fotos: x }); }}>Tirar</button>}
                      </div>); })}
                  </div>
                </div>
              )}
              <input ref={arqRef} type="file" accept="image/*" style={{ display: "none" }} data-if-arquivo="1" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) usarReferencia(async () => f); }} />
              {ref ? (
                <div data-if-referencia="1" style={{ display: "flex", alignItems: "center", gap: 10, border: "1px solid #d1d5db", borderRadius: 8, padding: 8 }}>
                  <img src={ref.url} alt="Imagem de referência" style={{ width: 72, height: 48, objectFit: "cover", borderRadius: 6, flex: "none" }} />
                  <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: "#111827", lineHeight: 1.4 }}>Vai repetir o jardim, os materiais e a luz desta imagem.</div>
                  <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13 }} disabled={!!etapa} onClick={() => setRef(null)}>Tirar</button>
                </div>
              ) : <button style={btn} disabled={!!etapa} onClick={() => arqRef.current && arqRef.current.click()}>Usar uma imagem como referência de estilo</button>}
              <button data-if-gerar="1" style={azul(pode)} disabled={!pode} onClick={() => gerar()}>{etapa ? `${passo}… ${seg}s` : "Gerar imagem"}</button>
              {etapa ? <div role="status" style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 }}>Pode levar alguns minutos. Pode fechar esta janela e continuar desenhando: a imagem fica guardada aqui.</div>
                : st && !falta ? <div style={{ fontSize: 12.5, color: "#4b5563" }}>{st.usadas} de {st.limite} imagens usadas neste mês. Se a obra sair errada, o VICKE corrige sozinho e fica com a melhor: até 4 imagens por pedido, e cada uma conta.</div> : null}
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
                <button key={i.id} data-if-item={i.id} onClick={() => { setVer(i.id); limparAjuste(); }} aria-pressed={ver === i.id} title={ifTextoOpcoes(i.opcoes)} style={{ padding: 0, border: ver === i.id ? "2px solid #0474f4" : "2px solid transparent", borderRadius: 10, background: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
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
