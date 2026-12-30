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
  { id: "hora", rotulo: "Horário", itens: [["auto", "Claude decide"], ["dia", "Dia de sol"], ["tarde", "Fim de tarde"], ["noite", "Noite"], ["nublado", "Dia nublado"]] },
  { id: "paredes", rotulo: "Cor das paredes", itens: [["auto", "Claude decide"], ["branco", "Branco"], ["areia", "Areia"], ["cinza", "Cinza claro"], ["grafite", "Grafite"], ["terracota", "Terracota"]] },
  { id: "detalhe", rotulo: "Detalhe na fachada", itens: [["auto", "Claude decide"], ["nenhum", "Só pintura"], ["madeira", "Madeira"], ["pedra", "Pedra"], ["concreto", "Concreto"]] },
  { id: "paisagismo", rotulo: "Paisagismo", itens: [["auto", "Claude decide"], ["completo", "Com jardim"], ["simples", "Só gramado"], ["nenhum", "Sem jardim"]] },
  { id: "externo", rotulo: "Móveis externos", itens: [["auto", "Claude decide"], ["com", "Com móveis"], ["sem", "Sem móveis"]] },
  { id: "entorno", rotulo: "Entorno", itens: [["auto", "Claude decide"], ["lote", "Sem vizinhos"], ["rua", "Rua de bairro"], ["condominio", "Condomínio"]] },
];
const ifOpcoesDe = (o) => Object.fromEntries(IF_OPCOES.map((g) => [g.id, g.itens.some(([id]) => id === (o || {})[g.id]) ? o[g.id] : g.itens[0][0]]));
// só o que a pessoa escolheu
const ifTextoOpcoes = (o) => { const v = ifOpcoesDe(o); return IF_OPCOES.filter((g) => v[g.id] !== "auto").map((g) => g.itens.find(([id]) => id === v[g.id])[1]).join(" · "); };

// O ângulo da foto: { modo, giro }. "tela" = o giro que está no 3D; "olhos" = na
// altura de quem está na rua; "alta" = de cima. giro: 0 a 7, de 45 em 45 graus em
// volta da obra (o desenho não diz qual lado é a rua, então dá a volta inteira).
const IF_MODOS = [["tela", "Da tela"], ["olhos", "Da rua"], ["alta", "Do alto"]];
const ifGiroDe = (theta) => ((Math.round(theta / (Math.PI / 4)) % 8) + 8) % 8;

// O revestimento que o arquiteto pôs no projeto, pelo nome da peça no arquivo. Cada
// um sai com a sua cor na foto, para a IA saber onde ele começa e termina.
const IF_REVEST = [["pedra", /moledo|pedra|arenito|canjiquinha|filete|travertino|basalto/, 0x8f8878], ["granito", /granito|marmore/, 0x5f6468], ["madeira", /madeira|ripad|freijo|cumaru|\bipe\b|\bmdf\b|deck/, 0x9a5f33], ["tijolo", /tijol/, 0xa4553a], ["concreto", /concreto/, 0xa3a5a4], ["ceramica", /ceramic|porcelanat|pastilha/, 0xc9c1b4]];
const ifRevest = (nome) => { const t = String(nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return IF_REVEST.find((x) => x[1].test(t)) || null; };
const ifCorDaPeca = (a) => { const v = a && a.uso === "revestimento" && ifRevest(a.nomeIfc); return v ? v[2] : null; };

// O que o projeto sabe. pavs: [{ id, paredes, areas }]; vistas: { "pav|id": { x, y } }
// só com as aberturas que aparecem no ângulo (null = não deu para saber). pecas: as
// áreas ("pav|a3") que aparecem. O que não aparece não vai para o pedido: dizer que a
// casa tem piscina, numa foto de frente, fez a IA desenhar uma no jardim.
function ifFatos(pavs, vistas, desc, pecas, curvas, obra) {
  let telhadoEscondido = false; const caixas = [], cem = (c) => ({ x0: Math.round(c.x0 * 100), y0: Math.round(c.y0 * 100), x1: Math.round(c.x1 * 100), y1: Math.round(c.y1 * 100) });
  if (obra) caixas.push({ que: "obra", ...cem(obra) });
  const telhas = new Set(), elementos = new Set(), aberturas = [];
  const doSolido = { grama: "grama", piscina: "piscina", rua: "rua", entorno: "calcada", contencao: "contencao", revestimento: "revestimento", pilar: "pilar", parede: "platibanda" };
  for (const p of pavs || []) {
    for (const [ia, a] of (p.areas || []).entries()) {
      if (!a || !a.pts || a.pts.length < 3) continue;
      const cxp = pecas && pecas[p.id + "|a" + ia];
      if (pecas && !cxp) { if (a.tipo === "telhado") telhadoEscondido = true; continue; }
      const rv = a.tipo === "solido" && a.uso === "revestimento" && ifRevest(a.nomeIfc);
      if (cxp && (rv || a.uso === "piscina") && (cxp.x1 - cxp.x0) * (cxp.y1 - cxp.y0) > 0.0004) {
        const que = rv ? "rev_" + rv[0] : "piscina", ja = que === "piscina" && caixas.find((c) => c.que === que), n = cem(cxp);
        if (ja) Object.assign(ja, { x0: Math.min(ja.x0, n.x0), y0: Math.min(ja.y0, n.y0), x1: Math.max(ja.x1, n.x1), y1: Math.max(ja.y1, n.y1) }); else caixas.push({ que, ...n });
      }
      if (a.tipo === "telhado") telhas.add(desc.telha(a));
      else if (a.tipo === "terreno") elementos.add("terreno");
      else if (a.tipo === "solido" && a.uso === "revestimento" && ifRevest(a.nomeIfc)) elementos.add("rev_" + ifRevest(a.nomeIfc)[0]);
      else if (a.tipo === "solido" && doSolido[a.uso]) elementos.add(doSolido[a.uso]);
      else if (a.tipo === "contrapiso" && ["pedra", "deck", "porcelanato"].includes(a.acab)) elementos.add("piso_" + a.acab);
    }
    if (vistas) for (const w of p.paredes || []) for (const o of w.ab || []) {
      const v = vistas[p.id + "|" + o.id]; if (!v) continue;
      aberturas.push({ ...desc.abertura(o), larg: o.larg, alt: o.alt, x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, ...(v.parcial ? { parcial: true } : {}) });
    }
  }
  aberturas.sort((a, b) => a.x - b.x);
  return { ...(telhadoEscondido && !telhas.size ? { telhadoEscondido } : {}), telhas: [...telhas], elementos: [...elementos], ...(vistas ? { aberturas } : {}), ...(curvas && curvas.length ? { curvas } : {}), ...(caixas.length ? { caixas: caixas.slice(0, 14) } : {}) };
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
function ifSol(THREE, T, obra, cam) {
  const s = T.luz && T.luz.sol; if (!s || !obra.pts.length) return; s.castShadow = false; // sombra projetada na parede virava divisa de material na imagem
  const c = obra.cx.getCenter(new THREE.Vector3()), r = Math.max(4, obra.cx.getSize(new THREE.Vector3()).length() / 2), a = Math.atan2(cam.position.z - c.z, cam.position.x - c.x) + 0.7;
  s.position.copy(c).add(new THREE.Vector3(Math.cos(a) * 0.72, 0.8, Math.sin(a) * 0.72).normalize().multiplyScalar(r * 2.2)); s.updateMatrixWorld(); T.renderer.shadowMap.needsUpdate = true;
}
// A cena limpa, com a obra pronta; fazer(obra) fotografa. No fim, tudo volta como estava.
function ifCenaLimpa(THREE, T, montar, fazer) {
  const tela = T.renderer.getSize(new THREE.Vector2()), fundo = T.scene.background, lados = T.lados ? T.lados.visible : false;
  try {
    montar();
    T.group.traverse((o) => { if (o.type === "GridHelper") o.visible = false; });
    if (T.lados) T.lados.visible = false;
    T.scene.background = new THREE.Color(0xffffff);
    e3Sombras(THREE, T.group, T.renderer, T.luz);
    return fazer(ifPontosDaObra(THREE, T.group), tela);
  } finally {
    T.scene.background = fundo; if (T.lados) T.lados.visible = lados;
    if (T.luz && T.luz.sol) T.luz.sol.castShadow = true;
    T.renderer.setSize(tela.x, tela.y, false);
  }
}
// Dezesseis vistas numeradas em quatro folhas, para o Claude escolher: de 1 a 8 da
// rua, de 9 a 16 do alto, uma a cada 45 graus.
function ifFolhasDeVistas(THREE, T, montar) {
  return ifCenaLimpa(THREE, T, montar, (obra) => {
    if (!obra.pts.length) throw new Error("O desenho ainda não tem nada em 3D.");
    const W = 760, H = 460, folhas = []; T.renderer.setSize(W, H, false);
    for (let f = 0; f < 4; f++) {
      const c = document.createElement("canvas"); c.width = W * 2; c.height = H * 2; const x = c.getContext("2d");
      for (let q = 0; q < 4; q++) {
        const k = f * 4 + q, cam = T.camera.clone(), px = (q % 2) * W, py = Math.floor(q / 2) * H; cam.aspect = W / H;
        ifEnquadrar(THREE, cam, obra, { modo: k < 8 ? "olhos" : "alta", giro: k % 8 }); cam.updateProjectionMatrix(); ifSol(THREE, T, obra, cam); T.renderer.render(T.scene, cam); x.drawImage(T.renderer.domElement, px, py, W, H);
        x.strokeStyle = "#111827"; x.lineWidth = 2; x.strokeRect(px, py, W, H); x.fillStyle = "#111827"; x.fillRect(px, py, 58, 46); x.fillStyle = "#ffffff"; x.font = "700 30px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(k + 1), px + 29, py + 24);
      }
      folhas.push(c.toDataURL("image/jpeg", 0.88));
    }
    return folhas;
  });
}

// Quais áreas da obra (telhado, piscina, grama, deck…) aparecem na foto: até 60
// pontos espalhados pelas faces de cada peça, com um raio da câmera em cada um.
// Devolve { "pav|a3": { x0, y0, x1, y1 } }: onde o que se vê de cada uma está na foto.
// inteiras: as que precisam da posição certa (piscina, revestimento); nas outras basta saber que aparecem.
function ifPecasVisiveis(THREE, grupo, camera, inteiras) {
  const malhas = [], porChave = new Map(), pavDe = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.pav) return q.userData.pav; return ""; };
  grupo.traverse((o) => { if (!o.isMesh || o.visible === false) return; malhas.push(o); const ch = o.userData.chave; if (typeof ch === "string" && /^a\d+$/.test(ch)) { const k = pavDe(o) + "|" + ch; if (!porChave.has(k)) porChave.set(k, []); porChave.get(k).push(o); } });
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

// A foto do 3D, em tamanho de impressão. montar() refaz a cena limpa. Quem chama
// refaz a cena da tela depois.
function ifFotografar(THREE, T, montar, angulo, curvas, inteiras) {
  const ang = angulo || { modo: "tela", giro: 0 };
  return ifCenaLimpa(THREE, T, montar, (obra, tela) => {
    const cam = T.camera.clone(), asp = tela.x / Math.max(1, tela.y), campoTela = T.camera.fov;
    const tentar = (n, v) => { cam.position.copy(T.camera.position); cam.quaternion.copy(T.camera.quaternion); cam.fov = campoTela; cam.aspect = v; return ifEnquadrar(THREE, cam, obra, ang, ifCampo(campoTela, asp, v)) && [n, v]; };
    let sai = tentar("3:2", 1.5);
    if (sai && ifOcupa(THREE, cam, obra.pts).y < 0.6) sai = tentar("16:9", 16 / 9) || sai; // casa baixa e comprida: foto mais larga, com menos céu
    if (!sai) { sai = ifProporcao(tela.x, tela.y); cam.position.copy(T.camera.position); cam.quaternion.copy(T.camera.quaternion); cam.fov = ifCampo(campoTela, asp, sai[1]); }
    const [nome, prop] = sai; cam.aspect = prop; cam.updateProjectionMatrix();
    ifSol(THREE, T, obra, cam);
    T.renderer.setSize(1600, Math.round(1600 / prop), false); T.renderer.render(T.scene, cam);
    const url = T.renderer.domElement.toDataURL("image/jpeg", 0.92);
    return { url, proporcao: nome, vistas: ifAberturasVisiveis(THREE, T.group, cam), pecas: ifPecasVisiveis(THREE, T.group, cam, inteiras), obra: ifCaixaNaFoto(THREE, cam, obra.pts), curvas: ifCurvasNaFoto(THREE, T, cam, curvas) };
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
function ImagemFachada({ aberta, projetoId, projetoNome, isMobile, capturar, folhasDeVistas, giroDaTela, onFechar, onGerando }) {
  const [st, setSt] = useState(null), [foto, setFoto] = useState(null), [opc, setOpc] = useState(ifOpcoesDe(null));
  const [lista, setLista] = useState(null), [links, setLinks] = useState({}), [ver, setVer] = useState(null);
  const [etapa, setEtapa] = useState(""), [erro, setErro] = useState(""), [seg, setSeg] = useState(0);
  const [angulo, setAngulo] = useState({ modo: "tela", giro: 0 }), [escolhendo, setEscolhendo] = useState(false), [porque, setPorque] = useState(""), [ranking, setRanking] = useState(null), [ajuste, setAjuste] = useState(""), [ref, setRef] = useState(null), arqRef = useRef(null);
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
  // ranking: { opcoes, i } — as melhores vistas, pela nota do Claude
  const irParaOpcao = (r) => { const e = r.opcoes[r.i]; fotografar({ modo: e.altura === "alta" ? "alta" : "olhos", giro: e.vista - 1 }); setPorque(e.motivo || ""); setRanking(r); };
  const melhorAngulo = async () => {
    // já deu as notas nesta abertura: o próximo clique mostra a seguinte, sem perguntar de novo
    if (ranking) return irParaOpcao({ ...ranking, i: (ranking.i + 1) % ranking.opcoes.length });
    setErro(""); setPorque(""); setEscolhendo(true);
    try { const e = await api.ia.imagens.melhorAngulo(folhasDeVistas().map(ifBlob)); if (vivo.current) irParaOpcao({ opcoes: e.opcoes, i: 0 }); }
    catch (e) { if (vivo.current) setErro(e.message || "O Claude não conseguiu escolher o ângulo agora."); } finally { if (vivo.current) setEscolhendo(false); }
  };
  const fotografar = (a) => { setAngulo(a); setPorque(""); setErro(""); try { setFoto(capturar(a)); } catch (e) { setFoto(null); setErro(e.message || "Não foi possível fotografar o 3D."); } };
  // imagem que serve de modelo de jardim, materiais e luz: do projeto ou de um arquivo
  const usarReferencia = async (pegar) => { setErro(""); try { const b = await ifReduzir(await pegar()); setRef({ blob: b, url: await new Promise((z, x) => { const f = new FileReader(); f.onload = () => z(f.result); f.onerror = x; f.readAsDataURL(b); }) }); return true; } catch (e) { setErro(e.message || "Não consegui abrir esta imagem."); return false; } };
  // cada vez que abre: foto nova do ângulo da tela
  useEffect(() => {
    if (!aberta || etapa) return;
    setErro(""); setVer(null); setRanking(null); carregar();
    fotografar({ modo: "tela", giro: giroDaTela() });
  }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!etapa) return undefined; const t0 = Date.now(); setSeg(0); const t = setInterval(() => setSeg(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t); }, [!!etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  // gera uma nova, ou ajusta a que está aberta (vira outra imagem; a de antes fica)
  const gerar = async (ajustarId) => {
    setErro(""); setEtapa("enviando"); onGerando(true);
    const antes = new Set((lista || []).map((i) => i.id)), andar = (p) => { if (vivo.current && p && p.etapa) setEtapa(p.etapa); };
    try {
      const nova = ajustarId ? await api.ia.imagens.ajustar(ajustarId, ajuste, andar) : await api.ia.imagens.gerar({ captura: ifBlob(foto.url), projeto: projetoId, fatos: foto.fatos, opcoes: opc, proporcao: foto.proporcao, referencia: ref && ref.blob }, andar);
      if (vivo.current) setAjuste("");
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
  const conf = im && im.conferencia, difs = conf && conf.diferencas ? conf.diferencas : [], aCorrigir = difs.filter((x) => x.gravidade !== "baixa" && x.correcao).length;
  const travado = !!etapa || escolhendo, btnAng = { ...btn, padding: "6px 4px", minHeight: 34, fontSize: 12.5, whiteSpace: "nowrap" }, btnGira = angulo.modo === "tela" ? { ...btnAng, color: "#9ca3af", cursor: "default" } : btnAng; // na vista da tela quem gira é o 3D
  const pode = !!st && !falta && !!foto && !travado, nAb = foto && foto.fatos && foto.fatos.aberturas ? foto.fatos.aberturas.length : null;
  const passo = { enviando: "Enviando o 3D", analisando: "Claude analisando o projeto", gerando: "Gerando a imagem", conferindo: "Claude conferindo com o 3D", corrigindo: "Corrigindo a imagem", ajustando: "Ajustando a imagem", reconectando: "Reconectando ao servidor", sem_sinal: "Sem conexão, tentando de novo", guardando: "Guardando a imagem" }[etapa] || "Gerando a imagem";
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
              <div>{img(im.url, "Imagem ilustrativa da fachada")}<div style={leg}>Imagem ilustrativa · {quando(im.criadoEm)}</div></div>
            </div>
            {(im.ideia || ifTextoOpcoes(im.opcoes)) && <div data-if-ideia="1" style={{ fontSize: 13.5, color: "#111827", marginTop: 10, lineHeight: 1.5 }}>{[im.ideia, ifTextoOpcoes(im.opcoes)].filter(Boolean).join(" ")}</div>}
            {conf && conf.feita ? (
              <div data-if-conferencia={difs.length} style={{ background: "#f3f4f6", borderRadius: 8, padding: "10px 12px", marginTop: 10, fontSize: 13, lineHeight: 1.5, color: "#111827" }}>
                <div style={{ fontWeight: 600 }}>{difs.length ? "O Claude comparou com o 3D e ainda viu diferenças:" : "O Claude comparou com o 3D e não viu diferença na obra."}</div>
                {difs.length > 0 && <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{difs.map((x, k) => <li key={k}>{x.o_que}</li>)}</ul>}
                <div style={{ color: "#4b5563", marginTop: 4 }}>{conf.corrigida ? "A primeira versão tinha erro na obra e foi corrigida. " : ""}Confira você também antes de mostrar ao cliente.</div>
              </div>
            ) : <div style={{ fontSize: 13, color: "#4b5563", marginTop: 10, lineHeight: 1.5 }}>Esta imagem não foi conferida pelo Claude. Compare com o 3D antes de mostrar ao cliente.</div>}
            {im.original && !falta && !etapa && (
              <div data-if-ajuste="1" style={{ marginTop: 12 }}>
                <label htmlFor="if-ajuste" style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "#111827", marginBottom: 4 }}>Ajustar esta imagem</label>
                <textarea id="if-ajuste" value={ajuste} maxLength={600} rows={2} placeholder="Escreva o que precisa mudar" onChange={(e) => setAjuste(e.target.value)}
                  style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", resize: "vertical", color: "#111827" }} />
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 6 }}>
                  <button data-if-ajustar="1" style={{ ...btn, color: "#0474f4", borderColor: "#0474f4", fontWeight: 600, opacity: ajuste.trim() || aCorrigir ? 1 : 0.5 }} disabled={!ajuste.trim() && !aCorrigir} onClick={() => gerar(im.id)}>{aCorrigir && !ajuste.trim() ? "Corrigir as diferenças" : "Ajustar"}</button>
                  <div style={{ fontSize: 12.5, color: "#4b5563", flex: "1 1 220px", lineHeight: 1.45 }}>{aCorrigir ? "As diferenças listadas acima vão junto. " : ""}O resto da foto fica igual, e esta versão continua guardada. Conta como uma imagem.</div>
                </div>
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              <button style={azul(!!links[im.url])} disabled={!links[im.url]} onClick={() => ifBaixar(im.url, `Fachada - ${projetoNome || "projeto"}`).catch((e) => setErro(e.message))}>Baixar</button>
              {!etapa && <button style={btn} onClick={() => setVer(null)}>Gerar outra</button>}
              <button style={{ ...btn, display: etapa ? "none" : undefined }} data-if-mesmo="1" disabled={!links[im.url] || !!etapa} onClick={async () => { if (await usarReferencia(async () => { const q = await buscarPapel(im.url); if (!q.ok) throw new Error("Não consegui abrir esta imagem agora."); return q.blob(); })) setVer(null); }}>Outro ângulo com este visual</button>
              <button style={{ ...btn, color: "#b91c1c" }} onClick={() => excluir(im)}>Excluir</button>
            </div>
          </div>
        ) : (
          <div style={{ ...duas, gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
            <div>
              {foto ? <img src={foto.url} alt="3D no ângulo da tela" data-if-foto="1" style={quadro} /> : <div style={{ ...quadro, aspectRatio: "4 / 3" }} />}
              <div role="group" aria-label="Ângulo da foto" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginTop: 8 }}>
                {IF_MODOS.map(([id, n]) => <button key={id} data-if-angulo={id} aria-pressed={angulo.modo === id} disabled={travado} onClick={() => fotografar({ modo: id, giro: id === "tela" ? giroDaTela() : angulo.giro })} style={{ ...btnAng, background: angulo.modo === id ? "#eef5ff" : "#fff", borderColor: angulo.modo === id ? "#0474f4" : "#d1d5db", color: angulo.modo === id ? "#0474f4" : "#111827" }}>{n}</button>)}
                <button data-if-gira="1" style={btnGira} disabled={travado || angulo.modo === "tela"} onClick={() => fotografar({ ...angulo, giro: (angulo.giro + 1) % 8 })}>◀ Girar</button>
                <button data-if-melhor="1" style={{ ...btnAng, color: "#0474f4", fontWeight: 600 }} disabled={travado} onClick={melhorAngulo}>{escolhendo ? "Escolhendo…" : ranking && ranking.opcoes.length > 1 ? "Outra opção" : "Claude escolhe"}</button>
                <button data-if-gira="-1" style={btnGira} disabled={travado || angulo.modo === "tela"} onClick={() => fotografar({ ...angulo, giro: (angulo.giro + 7) % 8 })}>Girar ▶</button>
              </div>
              <div style={leg} data-if-porque={porque ? "1" : undefined}>{porque ? `Opção ${ranking ? ranking.i + 1 : 1} do Claude: ${porque}` : (angulo.modo === "tela" ? "É este ângulo que vira imagem: o mesmo giro que está no 3D." : "É este ângulo que vira imagem.")}</div>
              {nAb != null && <div data-if-aberturas={nAb} style={{ ...leg, marginTop: 2 }}>{nAb === 0 ? "Nenhuma porta ou janela aparece deste ângulo." : `${nAb} ${nAb === 1 ? "porta ou janela aparece" : "portas e janelas aparecem"} deste ângulo.`} A IA recebe ordem de não criar outras.</div>}
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>O Claude olha o 3D, define luz, jardim e materiais, e confere a imagem com o projeto. Escolha abaixo só o que quiser decidir você.</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                {IF_OPCOES.map((g) => (
                  <div key={g.id} style={{ minWidth: 0 }}>
                    <label htmlFor={"if-" + g.id} style={{ display: "block", fontSize: 12.5, color: "#4b5563", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{g.rotulo}</label>
                    <select id={"if-" + g.id} value={opc[g.id]} disabled={!!etapa} onChange={(e) => { const v = e.target.value; setOpc((o) => ({ ...o, [g.id]: v })); }}
                      style={{ width: "100%", boxSizing: "border-box", padding: "9px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827" }}>
                      {g.itens.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                    </select>
                  </div>
                ))}
              </div>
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
                : st && !falta ? <div style={{ fontSize: 12.5, color: "#4b5563" }}>{st.usadas} de {st.limite} imagens usadas neste mês. Se a obra sair errada, o VICKE corrige uma vez, e isso conta como mais uma.</div> : null}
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
                <button key={i.id} data-if-item={i.id} onClick={() => { setVer(i.id); setAjuste(""); }} aria-pressed={ver === i.id} title={ifTextoOpcoes(i.opcoes)} style={{ padding: 0, border: ver === i.id ? "2px solid #0474f4" : "2px solid transparent", borderRadius: 10, background: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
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
