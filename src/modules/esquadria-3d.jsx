// ═══════════════════════════════════════════════════════════════
// ESQUADRIAS EM 3D — portas e janelas com marco, folhas, perfis, vidro,
// puxador e pingadeira, para o 3D do Projetar.
// Puro (sem React): e3Esquadria devolve caixas nas medidas reais e e3Montar
// junta tudo numa malha por acabamento (leve mesmo com muitas janelas).
// Eixos da peça: x ao longo da parede (0 = meio do vão), y para cima
// (0 = base do vão), z atravessando a parede (0 = meio dela).
// ═══════════════════════════════════════════════════════════════
const E3_CORES = {
  preto: { nome: "Preto", cor: 0x2a2d31 }, branco: { nome: "Branco", cor: 0xf3f3f1 }, natural: { nome: "Alumínio natural", cor: 0xb4b9bf },
  bronze: { nome: "Bronze", cor: 0x5a4736 }, madeira: { nome: "Madeira", cor: 0x9a6b42 },
};
// cor da peça: a que está nela; sem isso, madeira na porta de madeira e preto no alumínio
const e3CorDe = (o, mat) => (E3_CORES[o && o.corPerfil] ? o.corPerfil : mat === "madeira" ? "madeira" : "preto");
// a cor pelo que o arquivo diz (nome e materiais); null quando não diz
function e3CorDoTexto(txt, madeira) {
  const s = String(txt || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (madeira) return /esmalte|laquead|\blaca\b|branc|white|\bpvc\b/.test(s) && !/\b(mdf|carvalho|freijo|imbuia|cedro|ipe|birch)\b/.test(s) ? "branco" : null;
  if (/pret[oa]|black/.test(s)) return "preto"; if (/bronze|corten/.test(s)) return "bronze"; if (/branc[oa]|white/.test(s)) return "branco";
  if (/natural|anodiz|fosco|inox/.test(s)) return "natural"; return null;
}
// Folhas de correr ao longo do vão: onde cada uma começa, a largura e o trilho dela.
// 6 e 8 folhas abrem pelo meio (3 + 3 e 4 + 4): as duas do centro se encontram no mesmo
// trilho; as outras, uma folha por trilho. b = quanto uma passa na frente da outra.
function e3Folhas(n, larg, b) {
  const meio = n === 6 || n === 8, h = n / 2, w = (larg + (n - (meio ? 2 : 1)) * b) / n, l = [];
  for (let k = 0; k < n; k++) l.push(meio && k >= h ? { x: larg - (n - k) * w + (n - 1 - k) * b, w, tr: n - 1 - k } : { x: k * (w - b), w, tr: k });
  return { folhas: l, trilhos: meio ? h : n };
}
// { perfil, vidro, metal, pedra }: listas de caixas [x, y, z, lx, ly, lz] (centro e tamanho)
function e3Esquadria(o, fam, folhas, mat, espParede) {
  const L = Math.max(0.1, +o.larg || 0.1), H = Math.max(0.1, +o.alt || 0.1), T = Math.max(0.04, +espParede || 0.14), out = { perfil: [], vidro: [], metal: [], pedra: [] };
  const cx = (l, x0, x1, y0, y1, z0, z1) => { if (x1 - x0 > 1e-4 && y1 - y0 > 1e-4 && z1 - z0 > 1e-4) l.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0]); };
  const n = Math.max(1, Math.round(+folhas || 1)), porta = !(+o.peit > 0.05) && fam !== "maxim_ar" && !/^janela_/.test(fam), lado = (+o.lado || 1) >= 0 ? 1 : -1, mao = (+o.mao || 1) >= 0 ? 1 : -1;
  // quadro (dois montantes em pé e duas travessas) com vidro no meio
  const quadro = (x0, x1, y0, y1, z, esp, m, sup, inf, comVidro = true) => {
    cx(out.perfil, x0, x0 + m, y0, y1, z - esp / 2, z + esp / 2); cx(out.perfil, x1 - m, x1, y0, y1, z - esp / 2, z + esp / 2);
    cx(out.perfil, x0 + m, x1 - m, y1 - sup, y1, z - esp / 2, z + esp / 2); cx(out.perfil, x0 + m, x1 - m, y0, y0 + inf, z - esp / 2, z + esp / 2);
    if (comVidro) cx(out.vidro, x0 + m, x1 - m, y0 + inf, y1 - sup, z - 0.004, z + 0.004);
  };
  const marco = (m, prof, inf = m) => { cx(out.perfil, -L / 2, -L / 2 + m, 0, H, -prof / 2, prof / 2); cx(out.perfil, L / 2 - m, L / 2, 0, H, -prof / 2, prof / 2); cx(out.perfil, -L / 2 + m, L / 2 - m, H - m, H, -prof / 2, prof / 2); if (inf > 0) cx(out.perfil, -L / 2 + m, L / 2 - m, 0, inf, -prof / 2, prof / 2); };
  // pingadeira da janela: passa 2 cm de cada face da parede
  if (!porta && +o.peit > 0.3) cx(out.pedra, -L / 2, L / 2, 0, 0.02, -T / 2 - 0.02, T / 2 + 0.02);
  const pequeno = Math.min(L, H) < 0.35; if (pequeno) { quadro(-L / 2, L / 2, 0, H, 0, 0.04, 0.025, 0.025, 0.025); return out; }
  const mod = o.modelo || "", fora = -lado; // fora = lado contrário ao que a esquadria abre
  // folha de veneziana: quadro sem vidro com palhetas a cada 5 cm
  const veneziana = (x0, x1, y0, y1, z, esp, m = 0.045) => { quadro(x0, x1, y0, y1, z, esp, m, m, m, false); const n2 = Math.floor((y1 - y0 - 2 * m) / 0.05); for (let k = 0; k < n2; k++) { const y = y0 + m + 0.012 + k * 0.05; cx(out.perfil, x0 + m, x1 - m, y, y + 0.03, z - esp * 0.3, z + esp * 0.3); } };
  // persiana integrada: caixa do rolo em cima e a persiana recolhida até um terço
  if (mod === "integrada") {
    const cxa = Math.min(0.2, H * 0.18), d = e3Esquadria({ ...o, alt: H - cxa, modelo: undefined }, fam, folhas, mat, espParede), z = fora * Math.min(T * 0.3, 0.06); for (const k in out) out[k] = d[k];
    cx(out.perfil, -L / 2, L / 2, H - cxa, H, -T * 0.42, T * 0.42); const y0 = (H - cxa) * 0.68; for (let y = H - cxa; y > y0; y -= 0.045) cx(out.perfil, -L / 2 + 0.03, L / 2 - 0.03, y - 0.04, y, z - 0.006, z + 0.006); return out;
  }
  // veneziana de correr: as folhas de veneziana por fora e as de vidro por dentro, meio aberta
  if (mod === "venez" && (fam === "janela_correr" || (fam === "porta_correr" && mat !== "madeira"))) {
    const m = 0.04, w0 = L - 2 * m, ps = Math.min(0.042, (Math.max(0.1, T) - 0.02) / 3), ef = Math.max(0.018, ps - 0.012), inf = porta ? 0.025 : 0.035, a = -L / 2 + m; marco(m, 3 * ps + 0.02, inf);
    const V = n >= 6 ? [[0, 0.25], [0.75, 1]] : mao > 0 ? [[0, 0.5]] : [[0.5, 1]], G = n >= 6 ? [[0.25, 0.5], [0.5, 0.75]] : mao > 0 ? [[0.5, 1]] : [[0, 0.5]];
    for (const [i, j] of V) { veneziana(a + w0 * i, a + w0 * j, inf, H - m, fora * ps, ef); veneziana(a + w0 * i, a + w0 * j, inf, H - m, 0, ef); }
    for (const [i, j] of G) { const x0 = a + w0 * i, x1 = a + w0 * j, z = -fora * ps, xp = mao > 0 ? x0 + 0.022 : x1 - 0.022, y0 = porta ? 0.9 : Math.max(0.1, (H - 0.16) / 2); quadro(x0, x1, inf, H - m, z, ef, 0.045, 0.05, porta ? 0.08 : 0.05); cx(out.metal, xp - 0.01, xp + 0.01, y0, y0 + (porta ? 0.3 : 0.14), Math.min(z, z - fora * (ef / 2 + 0.018)), Math.max(z, z - fora * (ef / 2 + 0.018))); }
    return out;
  }
  if (fam === "janela_abrir") {
    const m = 0.035, w = (L - 2 * m) / n; marco(m, Math.min(T, 0.09));
    for (let k = 0; k < n; k++) { const x0 = -L / 2 + m + k * w; quadro(x0 + 0.004, x0 + w - 0.004, m + 0.004, H - m - 0.004, lado * 0.02, 0.035, 0.045, 0.045, 0.045); }
    // folhas de veneziana abertas a 90°, para fora
    if (mod === "venez") for (const s of [-1, 1]) { const x = s * (L / 2 - 0.018), c = w * Math.max(1, Math.floor(n / 2)), z0 = fora * T / 2, z1 = fora * (T / 2 + c), za = Math.min(z0, z1), zb = Math.max(z0, z1), b = 0.045; cx(out.perfil, x - 0.015, x + 0.015, 0.02, H, za, za + b); cx(out.perfil, x - 0.015, x + 0.015, 0.02, H, zb - b, zb); cx(out.perfil, x - 0.015, x + 0.015, 0.02, 0.02 + b, za + b, zb - b); cx(out.perfil, x - 0.015, x + 0.015, H - b, H, za + b, zb - b); for (let y = 0.02 + b + 0.012; y < H - b - 0.03; y += 0.05) cx(out.perfil, x - 0.009, x + 0.009, y, y + 0.03, za + b, zb - b); }
    const xm = n > 1 ? 0 : mao * (L / 2 - m - 0.03); cx(out.metal, xm - 0.012, xm + 0.012, H * 0.45, H * 0.45 + 0.12, lado > 0 ? 0.04 : -0.06, lado > 0 ? 0.06 : -0.04); return out;
  }
  if (fam === "janela_guilhotina") { const m = 0.035; marco(m, Math.min(T, 0.1)); quadro(-L / 2 + m, L / 2 - m, H / 2 - 0.02, H - m, fora * 0.02, 0.03, 0.045, 0.045, 0.04); quadro(-L / 2 + m, L / 2 - m, m, H / 2 + 0.02, lado * 0.02, 0.03, 0.045, 0.04, 0.045); cx(out.metal, -0.05, 0.05, H / 2 - 0.005, H / 2 + 0.01, Math.min(lado * 0.035, lado * 0.055), Math.max(lado * 0.035, lado * 0.055)); return out; }
  if (fam === "janela_basculante") { const m = 0.035, hb = (H - 2 * m) / n; marco(m, Math.min(T, 0.07)); for (let k = 0; k < n; k++) quadro(-L / 2 + m, L / 2 - m, m + k * hb + 0.003, m + (k + 1) * hb - 0.003, 0, 0.03, 0.03, 0.028, 0.028); cx(out.metal, L / 2 - m - 0.02, L / 2 - m - 0.008, H * 0.3, H * 0.7, Math.min(lado * 0.02, lado * 0.045), Math.max(lado * 0.02, lado * 0.045)); return out; }
  if (fam === "janela_pivotante") { const m = 0.035, w = (L - 2 * m) / n; marco(m, Math.min(T, 0.08)); for (let k = 0; k < n; k++) { const x0 = -L / 2 + m + k * w; quadro(x0 + 0.004, x0 + w - 0.004, m + 0.004, H - m - 0.004, 0, 0.04, 0.045, 0.045, 0.045); cx(out.metal, x0 + w - 0.03, x0 + w - 0.015, H * 0.45, H * 0.45 + 0.12, Math.min(lado * 0.02, lado * 0.045), Math.max(lado * 0.02, lado * 0.045)); } return out; }
  if (fam === "fixo" && mod === "venez") { const m = 0.04, w = (L - 2 * m) / n; marco(m, Math.min(T, 0.08)); for (let k = 0; k < n; k++) veneziana(-L / 2 + m + k * w, -L / 2 + m + (k + 1) * w, m, H - m, 0, 0.04, 0.025); return out; }
  if (fam === "porta_giro" || fam === "porta_giro2") {
    const nf = fam === "porta_giro2" ? 2 : 1, a = 0.035, dentro = L - 2 * a, w = dentro / nf, z = lado * (T / 2 - 0.03);
    // batente da largura da parede e a guarnição nas duas faces
    marco(a, T + 0.004, 0);
    if (mat === "madeira") for (const s of [-1, 1]) { const z0 = s > 0 ? T / 2 : -T / 2 - 0.012, z1 = z0 + 0.012, g = 0.05; cx(out.perfil, -L / 2 - g + a, -L / 2 + a - 0.008, 0, H + g - a, z0, z1); cx(out.perfil, L / 2 - a + 0.008, L / 2 + g - a, 0, H + g - a, z0, z1); cx(out.perfil, -L / 2 + a - 0.008, L / 2 - a + 0.008, H - a + 0.008, H + g - a, z0, z1); }
    for (let k = 0; k < nf; k++) {
      const x0 = -dentro / 2 + k * w + 0.004, x1 = x0 + w - 0.008, abre = nf === 2 ? (k ? 1 : -1) : -mao; // lado da dobradiça
      const y1 = H - a - 0.004;
      if (mod === "venez") veneziana(x0, x1, 0.008, y1, z, 0.035, mat === "madeira" ? 0.1 : 0.07);
      else if (mod === "visor") { const v0 = abre < 0 ? x1 - 0.3 : x0 + 0.18, v1 = v0 + 0.12, ya = H * 0.3, yb = y1 - 0.15; cx(out.perfil, x0, v0, 0.008, y1, z - 0.0175, z + 0.0175); cx(out.perfil, v1, x1, 0.008, y1, z - 0.0175, z + 0.0175); cx(out.perfil, v0, v1, 0.008, ya, z - 0.0175, z + 0.0175); cx(out.perfil, v0, v1, yb, y1, z - 0.0175, z + 0.0175); cx(out.vidro, v0, v1, ya, yb, z - 0.004, z + 0.004); }
      else if (mat === "madeira") {
        cx(out.perfil, x0, x1, 0.008, y1, z - 0.0175, z + 0.0175);
        // relevo nas duas faces: frisos deitados ou almofadas
        const rel = mod === "frisada" ? [0.2, 0.4, 0.6, 0.8].map((f) => [x0 + 0.02, x1 - 0.02, y1 * f - 0.006, y1 * f + 0.006]) : mod === "almofadada" ? [[0.1, 0.4], [0.5, 0.93]].map(([i, j]) => [x0 + 0.12, x1 - 0.12, y1 * i, y1 * j]) : [];
        for (const [i, j, p, q] of rel) for (const s of [-1, 1]) cx(out.perfil, i, j, p, q, Math.min(z + s * 0.0175, z + s * 0.0235), Math.max(z + s * 0.0175, z + s * 0.0235));
      }
      else if (mod === "fechada") { quadro(x0, x1, 0.008, y1, z, 0.04, 0.07, 0.07, 0.12, false); const nl = Math.max(2, Math.round((x1 - x0 - 0.14) / 0.1)), wl = (x1 - x0 - 0.14) / nl; for (let q = 0; q < nl; q++) cx(out.perfil, x0 + 0.07 + q * wl + 0.002, x0 + 0.07 + (q + 1) * wl - 0.002, 0.128, y1 - 0.07, z - 0.01, z + 0.01); }
      else quadro(x0, x1, 0.008, H - a - 0.004, z, 0.04, 0.07, 0.07, 0.12);
      // maçaneta (ou puxador) do lado contrário ao da dobradiça
      const xm = abre < 0 ? x1 - 0.06 : x0 + 0.06, d = abre < 0 ? -1 : 1, ym = Math.min(1.05, H * 0.5);
      for (const s of [-1, 1]) { const zf = z + s * 0.0175; cx(out.metal, xm - 0.022, xm + 0.022, ym - 0.08, ym + 0.08, Math.min(zf, zf + s * 0.008), Math.max(zf, zf + s * 0.008)); cx(out.metal, Math.min(xm, xm + d * 0.12), Math.max(xm, xm + d * 0.12), ym - 0.01, ym + 0.01, Math.min(zf + s * 0.03, zf + s * 0.05), Math.max(zf + s * 0.03, zf + s * 0.05)); }
    }
    return out;
  }
  if (fam === "porta_correr" || fam === "janela_correr") {
    if (mat === "madeira" && fam === "porta_correr") {
      // porta de correr lisa de madeira (interna): folhas cheias por fora da face, com trilho e puxador concha
      // embutida: corre para dentro da parede; fica no meio dela
      // 3 folhas ou mais é porta que dobra (camarão): fechada, as folhas ficam lado a lado no vão, e não por cima da parede
      if (mod === "embutida" || n >= 3 || /camar(ao|ão|_o)\b|camar_o_|sanfonad/i.test(o.nomeIfc || "")) { marco(0.03, T + 0.004, 0); const w = (L - 0.06) / n; for (let k = 0; k < n; k++) { const x0 = -L / 2 + 0.03 + k * w, x1 = x0 + w, xp = (n > 1 ? k === 0 : mao > 0) ? x1 - 0.07 : x0 + 0.07; cx(out.perfil, x0 + 0.002, x1 - 0.002, 0.01, H - 0.03, -0.0175, 0.0175); cx(out.metal, xp - 0.018, xp + 0.018, 0.95, 1.15, -0.021, 0.021); } return out; }
      const w = L / n; marco(0.03, T + 0.004, 0); for (let k = 0; k < n; k++) { const z = lado * (T / 2 + 0.03 + (k % 2) * 0.045), x0 = -L / 2 + k * w - 0.025, x1 = x0 + w + 0.05; cx(out.perfil, x0, x1, 0.01, H + 0.03, z - 0.0175, z + 0.0175); const xp = k % 2 ? x0 + 0.07 : x1 - 0.07; cx(out.metal, xp - 0.018, xp + 0.018, 0.95, 1.15, z - 0.021, z + 0.021); }
      cx(out.metal, -L / 2 - 0.03, L / 2 + 0.03, H + 0.04, H + 0.075, lado > 0 ? T / 2 : -T / 2 - 0.05, lado > 0 ? T / 2 + 0.05 : -T / 2); return out;
    }
    // cada folha num trilho, uma passando na frente da outra
    const w0 = L - 0.08, bc = porta ? 0.06 : 0.045, F = e3Folhas(n, w0, bc), nt = Math.max(2, F.trilhos), passo = Math.min(0.045, (Math.max(0.1, T) - 0.02) / nt), prof = Math.min(Math.max(0.1, T), passo * nt + 0.02), m = 0.04, inf = porta ? 0.025 : 0.035, b = bc, tr = 0.05, ef = Math.max(0.018, passo - 0.012);
    marco(m, prof, inf);
    for (let k = 0; k < n; k++) {
      const w = F.folhas[k].w, x0 = -L / 2 + m + F.folhas[k].x, z = lado * ((F.folhas[k].tr - (F.trilhos - 1) / 2) * passo);
      quadro(x0, x0 + w, inf, H - m, z, ef, b, tr, porta ? 0.08 : tr);
      if (k === 0 || k === n - 1) { const xp = k === 0 ? x0 + b / 2 : x0 + w - b / 2, y0 = porta ? 0.9 : Math.max(0.1, (H - 0.16) / 2), y1 = y0 + (porta ? 0.3 : 0.14); for (const s of [-1, 1]) cx(out.metal, xp - 0.01, xp + 0.01, y0, y1, s > 0 ? z + ef / 2 : z - ef / 2 - 0.018, s > 0 ? z + ef / 2 + 0.018 : z - ef / 2); }
    }
    return out;
  }
  if (fam === "maxim_ar") {
    const m = 0.035, w = (L - 2 * m) / n; marco(m, Math.min(T, 0.07));
    for (let k = 0; k < n; k++) { const x0 = -L / 2 + m + k * w, z = lado * 0.012; quadro(x0 + 0.004, x0 + w - 0.004, m + 0.004, H - m - 0.004, z, 0.035, 0.04, 0.04, 0.04); cx(out.metal, x0 + w / 2 - 0.05, x0 + w / 2 + 0.05, m + 0.015, m + 0.03, lado > 0 ? z - 0.04 : z + 0.0175, lado > 0 ? z - 0.0175 : z + 0.04); }
    return out;
  }
  // vidro fixo: quadro e montantes entre os panos; a pele de vidro ganha módulo de uns 1,20 m e travessa
  const m = 0.045, nv = o.pele ? Math.max(1, Math.round(L / 1.2)) : n, w = (L - 2 * m) / nv; marco(m, Math.min(T, 0.08));
  for (let k = 1; k < nv; k++) cx(out.perfil, -L / 2 + m + k * w - 0.02, -L / 2 + m + k * w + 0.02, m, H - m, -0.035, 0.035);
  const ny = o.pele ? Math.max(1, Math.round(H / 2.6)) : 1; for (let k = 1; k < ny; k++) cx(out.perfil, -L / 2 + m, L / 2 - m, m + (H - 2 * m) * k / ny - 0.02, m + (H - 2 * m) * k / ny + 0.02, -0.03, 0.03);
  cx(out.vidro, -L / 2 + m, L / 2 - m, m, H - m, -0.004, 0.004);
  return out;
}
// Moldura de concreto em volta da janela, saltada da face da parede: o.moldura =
// { esp: espessura, prof: quanto sai da parede, lado: 1 ou -1 (que face) }.
// Espessura mínima de 10 cm para o orçamento quando o arquivo traz menos de 5 cm:
// é peça em balanço (NBR 6118, 13.2.4.1) e chapa fina não cobre a armadura.
const E3_MOLDURA_ESP = 0.10, E3_MOLDURA_ACO = 80; // m; kg de aço por m³ (a mesma taxa da escada)
function e3Moldura(o, espParede) {
  const M = o && o.moldura; if (!M || !(M.esp > 0) || !(M.prof > 0)) return []; const L = +o.larg || 0, H = +o.alt || 0, e = +M.esp, lado = (+M.lado || 1) >= 0 ? 1 : -1, z = lado * ((+espParede || 0.15) / 2 + M.prof / 2);
  return [[0, -e / 2, z, L + 2 * e, e, M.prof], [0, H + e / 2, z, L + 2 * e, e, M.prof], [-L / 2 - e / 2, H / 2, z, e, H, M.prof], [L / 2 + e / 2, H / 2, z, e, H, M.prof]];
}
// volume, fôrma (faces de dentro, de fora e a da frente; a de cima fica aberta para concretar) e aço
function e3QuantMoldura(o) {
  const M = o.moldura, L = +o.larg || 0, H = +o.alt || 0, e = +M.esp, p = +M.prof, r = (v, k) => Math.round(v * k) / k, A = (L + 2 * e) * (H + 2 * e) - L * H, v = A * p;
  return { concreto: r(v, 1000), formaM2: r(A + 2 * (L + H) * p + (L + 2 * e + 2 * (H + 2 * e)) * p, 100), acoKg: r(v * E3_MOLDURA_ACO, 10) };
}
// caixas → pontos dos triângulos e das arestas
function e3Malha(caixas) {
  const pos = [], nor = [], lin = [], F = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const c of caixas) {
    for (let k = 0; k < 6; k++) {
      const [e, a, b] = F[k], s = k % 2 ? -1 : 1, p = (i, j) => { const q = [c[0], c[1], c[2]]; q[e] += s * c[3 + e] / 2; q[a] += i * c[3 + a] / 2; q[b] += j * c[3 + b] / 2; return q; };
      // a volta do triângulo para a face olhar para fora
      const vira = ((a + 1) % 3 === b ? 1 : -1) * ((e + 1) % 3 === a ? 1 : -1) * ((b + 1) % 3 === e ? 1 : -1) * s, V = vira > 0 ? [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)] : [p(-1, -1), p(-1, 1), p(1, 1), p(1, -1)], N = [0, 0, 0]; N[e] = s;
      for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...V[i]); nor.push(...N); }
    }
    for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const s of [-1, 1]) { const q = [c[0], c[1], c[2]]; q[e] += s * c[3 + e] / 2; q[a] += i * c[3 + a] / 2; q[b] += j * c[3 + b] / 2; lin.push(...q); } }
  }
  return { pos, nor, lin };
}
// linhas da telha sobre uma água: retas no sentido da queda, a cada "passo" (m), cortadas no contorno
function e3LinhasNaFace(pts, dir, passo) {
  const l = Math.hypot(dir.x, dir.y); if (l < 1e-9 || !(passo > 0.02)) return []; const d = { x: dir.x / l, y: dir.y / l }, n = { x: -d.y, y: d.x }, S = pts.map((p) => [p.x * n.x + p.y * n.y, p.x * d.x + p.y * d.y]), s0 = Math.min(...S.map((q) => q[0])), s1 = Math.max(...S.map((q) => q[0])), out = [];
  if ((s1 - s0) / passo > 600) return [];
  for (let k = Math.ceil((s0 + 0.01) / passo); k * passo < s1 - 0.01; k++) {
    const s = k * passo + 1e-6, xs = []; for (let i = 0; i < S.length; i++) { const a = S[i], b = S[(i + 1) % S.length]; if ((a[0] > s) !== (b[0] > s)) xs.push(a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0])); }
    xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.02) out.push([{ x: n.x * s + d.x * xs[i], y: n.y * s + d.y * xs[i] }, { x: n.x * s + d.x * xs[i + 1], y: n.y * s + d.y * xs[i + 1] }]);
  }
  return out;
}

// ---- cena: vidro, luz e sombra (three.js r128)
// céu para o reflexo do vidro: claro em cima, chão embaixo
function e3Ceu(THREE) {
  const lado = (tp) => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 64); (tp === "cima" ? [[0, "#dcebf7"], [1, "#dcebf7"]] : tp === "baixo" ? [[0, "#8f958f"], [1, "#8f958f"]] : [[0, "#d3e4f2"], [0.52, "#f7fafc"], [0.55, "#a7aca6"], [1, "#8f958f"]]).forEach(([p, k]) => g.addColorStop(p, k)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; };
  const t = new THREE.CubeTexture([lado(), lado(), lado("cima"), lado("baixo"), lado(), lado()]); t.needsUpdate = true; return t;
}
function e3Fundo(THREE) { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#dfe9f2"); g.addColorStop(0.6, "#f6f8fa"); g.addColorStop(1, "#ffffff"); x.fillStyle = g; x.fillRect(0, 0, 4, 256); return new THREE.CanvasTexture(c); }
// luz e sombra do 3D: um sol com sombra suave, o céu e um preenchimento fraco do outro lado
function e3Luzes(THREE, cena, renderer, leve) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  cena.background = e3Fundo(THREE); cena.add(new THREE.HemisphereLight(0xffffff, 0xcfcac0, 0.72));
  const sol = new THREE.DirectionalLight(0xfff8ee, 0.42); sol.castShadow = true; sol.shadow.mapSize.set(leve ? 1024 : 2048, leve ? 1024 : 2048); sol.shadow.normalBias = 0.03; sol.shadow.bias = -0.0004; cena.add(sol); cena.add(sol.target);
  const outro = new THREE.DirectionalLight(0xe6eef7, 0.16); outro.position.set(-8, 6, -7); cena.add(outro);
  return { sol, ceu: e3Ceu(THREE) };
}
// depois de montar a cena: quem faz sombra, e o sol enquadrando a obra
function e3Sombras(THREE, grupo, renderer, luz) {
  if (!luz) return; grupo.updateMatrixWorld(true); const cx = new THREE.Box3(), um = new THREE.Box3();
  grupo.traverse((o) => { if (!o.isMesh || !o.material) return; const claro = o.material.transparent && o.material.opacity < 0.7; o.receiveShadow = !claro; o.castShadow = !claro && !o.userData.semSombra; if (o.castShadow && o.visible) { um.setFromObject(o); if (isFinite(um.min.x)) cx.union(um); } });
  if (cx.isEmpty()) return; const c = cx.getCenter(new THREE.Vector3()), r = Math.max(4, cx.getSize(new THREE.Vector3()).length() / 2), s = luz.sol, d = new THREE.Vector3(0.52, 1, 0.68).normalize();
  s.position.copy(c).addScaledVector(d, r * 2.2); s.target.position.copy(c); s.target.updateMatrixWorld(); const k = s.shadow.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = r * 0.2; k.far = r * 4.4; k.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true;
}
// monta a esquadria: uma malha por acabamento, todas com a mesma chave (clicável)
function e3Montar(THREE, o, fam, folhas, mat, esp, marcada, ceu) {
  const P = e3Esquadria(o, fam, folhas, mat, esp), corP = marcada ? 0x8dbbff : E3_CORES[e3CorDe(o, mat)].cor, out = [];
  const malha = (cx, material, borda) => {
    if (!cx.length) return; const g = e3Malha(cx), b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(g.pos, 3)); b.setAttribute("normal", new THREE.Float32BufferAttribute(g.nor, 3)); out.push(new THREE.Mesh(b, material));
    if (borda == null) return; const l = new THREE.BufferGeometry(); l.setAttribute("position", new THREE.Float32BufferAttribute(g.lin, 3)); out.push(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: borda, transparent: true, opacity: marcada ? 1 : 0.55 })));
  };
  const escuro = !marcada && e3CorDe(o, mat) === "preto";
  malha(P.perfil, new THREE.MeshLambertMaterial({ color: corP }), marcada ? 0x0474f4 : escuro ? 0x0b0c0e : e3CorDe(o, mat) === "branco" ? 0x9aa1aa : 0x4a3422);
  malha(P.metal, new THREE.MeshPhongMaterial({ color: marcada ? 0x8dbbff : escuro ? 0x44484d : 0x9aa0a6, shininess: 60, specular: 0x666666 }), null);
  malha(P.pedra, new THREE.MeshLambertMaterial({ color: marcada ? 0x8dbbff : 0xd9d9d6 }), marcada ? 0x0474f4 : 0x9aa1aa);
  malha(e3Moldura(o, esp), new THREE.MeshLambertMaterial({ color: marcada ? 0x8dbbff : 0xb9bab8 }), marcada ? 0x0474f4 : 0x6b7280);
  malha(P.vidro, new THREE.MeshPhongMaterial({ color: marcada ? 0x8dbbff : 0xa9cbdb, transparent: true, opacity: marcada ? 0.6 : 0.38, shininess: 90, specular: 0x99a4ad, depthWrite: false, side: THREE.DoubleSide, ...(ceu && !marcada ? { envMap: ceu, reflectivity: 0.45, combine: THREE.MixOperation } : {}) }), null);
  return out;
}
