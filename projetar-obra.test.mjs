// Projetar → orçamento da obra: o desenho manda (área construída = área
// coberta; o que o desenho não tem mais sai; reforma: o novo nos blocos e o
// demolido na Construção existente).   node projetar-obra.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "teste-projeto.jsx"), "utf8");
const corte = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("Marcador não encontrado: " + (i < 0 ? a : b)); return src.slice(i, j); };
const puro = corte("const TP_AZUL", "let _tpThreePromise") + "\n" + corte("// Geometria de polígonos", "// Editor em tela cheia.");
const T_ = new Function("useState", "useRef", "useEffect", puro + "\nreturn { tpParedesAltas, tpMedidasSolido, tpMalhaVale, tpSemRepetidas, tpTiposTecla, tpNumerarComandos, tpFaceLivre, tpMinTomadas, tpLancarTomadas, tpLancarQuadro, tpLancarAr, tpAtualizarRegras, tpVentiladoresPadrao, tpEspelhoLed, tpModelosEsq, tpModeloEsq, tpComModelo, tpFolhas, tpFolhasOpc, tpNomeEsq, tpFamiliaEsq, tpParteVidro, tpJanelasDeDormitorio, tpPorVeneziana, TP_ESQ_MODELOS, TP_ESQ, tpEmbutidos, tpSubPecas, tpModeloDe, tpBancadaEm, tpTomadasDe, tpPecaPedeTexto, TP_MODELOS, TP_CUBAS, TP_COOKTOPS, tpCompletarTomadas, tpAtrasDaPorta, tpTirarDaPorta, tpAcertarExternas, tpDaParaFora, tpPontoLavatorio, tpTomadasGuardaRoupa, tpLuzEscada, tpPontosDaCasa, tpTirarArDoCortineiro, tpCotasEletrica, tpAfastarSimbolos, tpQuantEletrica, tpLinhasDeLuz, tpTrocarLinha, tpArandelasCasa, tpAjustarNaParede, tpForaAFora, tpDuchaBox, tpNichoBox, tpArandelasMuros, tpLinhaParaPerfil, tpPerfilParaLinha, tpTrocarVentilador, tpCortineiros, tpCompletarFitas, tpDistribuirLuz, tpCotasLuz, tpQuantLuz, tpCalculoBase, tpLancarLuminotecnico, tpVaIluminacao, tpEncaixarNaFace, tpEsticarPeca, tpPecaVao, tpAjustarPecasVao, tpSugerirPecas, tpConvexosSobrepoem, tpEncaixarPeca, tpPecaContorno, tpPecaDims, tpPecaBlocos, tpPecaTracos, tpPecaPedeTexto, TP_PECAS, tpEscadaGeo, tpAvisosEscada, tpDesempenhoAPP, tpPeDireito, tpCargaAr, tpRumo, tpAmbienteComAr, TP_AR, tpDesenhoParaObra, tpDesenhoParaObraPavs, tpMesclarProjetoObra, tpSoNova, tpMatrizReforma, tpAssinaturaDesenho, tpMemorialReforma, tpAreaBruta, tpTabelasDesenho, tpAmbientesRepetidos, tpAmbientesValidos, tpContrapisosAmbientes, tpDetectarAmbiente, tpPegadaConstruida, tpParedesUnidas, tpAtualizarCotasLivres, tpAnguloCota, tpMedidaCota, tpTelhadoGeo, tpQuadroEsquadrias, tpSoPortao, tpClassificarQtd };")(() => [], () => ({}), () => {});
const T = T_;

const testes = []; let falhas = 0; const teste = (n, f) => testes.push([n, f]);
const W = (ax, ay, bx, by, x = {}) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8, ...x });
const ret = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
// casa 6×4 dentro de um lote 10×20 fechado por muros
const casa = [W(0, 0, 6, 0), W(6, 0, 6, 4), W(6, 4, 0, 4), W(0, 4, 0, 0)];
const muros = [W(-2, -8, 8, -8, { h: 2.2 }), W(8, -8, 8, 12, { h: 2.2 }), W(8, 12, -2, 12, { h: 2.2 }), W(-2, 12, -2, -8, { h: 2.2 })];

teste("Platibanda do IFC (peça na altura dela): conta como alvenaria da casa, sem perímetro nem muro; piscina, rua e revestimento não contam", () => {
  const laje = { tipo: "laje", pts: ret(0, 0, 6, 4), esp: 0.1, cota: 2.8 }, plat = { tipo: "solido", uso: "parede", pts: ret(0, -0.1, 6, 0.1), cota: 3, esp: 0.7 };
  const rua = { tipo: "solido", uso: "rua", pts: ret(-20, -20, 20, -10), cota: -1, esp: 0.2 }, pis = { tipo: "solido", uso: "piscina", pts: ret(0, 6, 5, 6.2), cota: -1.5, esp: 1.4 };
  const base = T.tpDesenhoParaObra(casa, [laje]).projeto, c = T.tpDesenhoParaObra(casa, [laje, plat, rua, pis]).projeto;
  assert.ok(Math.abs(c.arquitetura.m2ParedesTotal - base.arquitetura.m2ParedesTotal - 4.2) < 0.02, `${base.arquitetura.m2ParedesTotal} → ${c.arquitetura.m2ParedesTotal}`);
  assert.strictEqual(c.terreo.m2Parede20, 4.2); assert.strictEqual(c.terreo.perimetroParedes, base.terreo.perimetroParedes); assert.strictEqual(c.arquitetura.areaConstruida, base.arquitetura.areaConstruida);
  const q = T.tpClassificarQtd(casa, [laje, plat, rua, pis]); assert.strictEqual(q.cls.get("a1").etapa, "alvenaria"); assert.ok(!q.cls.get("a2").conta && !q.cls.get("a3").conta);
  // painel de marcenaria com porta: fica no desenho, fora da alvenaria
  const pn = T.tpDesenhoParaObra([...casa, W(2, 0, 2, 4, { soPortao: true, painel: true, t: 0.05 })], [laje]).projeto; assert.strictEqual(pn.arquitetura.m2ParedesTotal, base.arquitetura.m2ParedesTotal);
  // a malha vale enquanto o contorno for o do arquivo
  const m = { ...rua, malha: { v: [[0, 0, 0]], f: [[0, 0, 0]], ref: [-20, -20, 4] } }; assert.ok(T.tpMalhaVale(m)); assert.ok(!T.tpMalhaVale({ ...m, pts: ret(-19, -20, 20, -10) }));
});

teste("Peças fixas: encostam na face da parede do lado do clique, de frente para o cômodo, sem passar da ponta", () => {
  const w = [W(0, 0, 4, 0)];                       // parede de 4 m em y = 0, 14 cm
  // clique em (1, 0,5): lado de y positivo; o fundo da peça fica na face (y = 0,07) e ela olha para +y
  let e = T.tpEncaixarPeca(w, { x: 1, y: 0.5 }, "vaso");
  assert.ok(e.parede === 0 && Math.abs(e.y - 0.07) < 1e-9 && Math.abs(e.x - 1) < 1e-9 && Math.abs(e.ang - Math.PI / 2) < 1e-3, JSON.stringify(e));
  let c = T.tpPecaContorno({ peca: "vaso", ...e });
  assert.ok(c.every((q) => q.y >= 0.07 - 1e-5) && Math.abs(Math.max(...c.map((q) => q.y)) - (0.07 + 0.68)) < 1e-5, JSON.stringify(c));
  // do outro lado: fundo em y = −0,07, olhando para −y
  e = T.tpEncaixarPeca(w, { x: 2, y: -0.4 }, "tanque");
  assert.ok(Math.abs(e.y + 0.07) < 1e-9 && Math.abs(e.ang + Math.PI / 2) < 1e-3, JSON.stringify(e));
  // perto da ponta: a bancada de 1,50 m não passa do fim da parede
  e = T.tpEncaixarPeca(w, { x: 3.9, y: 0.3 }, "pia");
  assert.ok(Math.abs(e.x - 3.25) < 1e-9, JSON.stringify(e));
  // na frente de uma porta: vai para o trecho livre mais perto onde cabe
  const wp = [W(0, 0, 4, 0, { ab: [{ id: "p1", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }] })];   // porta de 1,10 a 1,90
  e = T.tpEncaixarPeca(wp, { x: 1.6, y: 0.3 }, "tanque");                 // tanque de 0,55: vai para depois da porta
  assert.ok(Math.abs(e.x - (1.9 + 0.275)) < 1e-9, JSON.stringify(e));
  e = T.tpEncaixarPeca(wp, { x: 1.2, y: 0.3 }, "tanque");                 // mais perto do começo: antes da porta
  assert.ok(Math.abs(e.x - (1.1 - 0.275)) < 1e-9, JSON.stringify(e));
  // bancada de 1,50 m numa parede de 2 m com porta no meio: não cabe livre, avisa que cobre a porta
  const wc = [W(0, 0, 2, 0, { ab: [{ id: "p2", tipo: "porta_giro", x: 1, larg: 0.8, alt: 2.1 }] })];
  e = T.tpEncaixarPeca(wc, { x: 1, y: 0.3 }, "pia"); assert.ok(e.cobre === true, JSON.stringify(e));
  assert.ok(!T.tpEncaixarPeca(wp, { x: 1.6, y: 0.3 }, "tanque").cobre);
  // longe de parede (> 0,8 m): fica solta onde clicou
  e = T.tpEncaixarPeca(w, { x: 2, y: 2 }, "geladeira");
  assert.ok(e.parede === -1 && e.x === 2 && e.y === 2, JSON.stringify(e));
  // medidas variáveis só onde o catálogo deixa (bancada sim, vaso não)
  assert.strictEqual(T.tpPecaDims({ peca: "pia", larg: 2.1 }).L, 2.1);
  assert.strictEqual(T.tpPecaDims({ peca: "vaso", larg: 2.1 }).L, 0.38);
  // 3D: o box tem o piso e o vidro translúcido na frente; o que a peça pede aparece no painel
  const bl = T.tpPecaBlocos({ peca: "chuveiro", larg: 1.2, prof: 0.8 });
  assert.ok(bl.length === 2 && bl[0][2] - bl[0][0] === 1.2 && bl[1][7] < 1 && Math.abs(bl[1][3] - 0.8) < 1e-9, JSON.stringify(bl));
  assert.ok(/água fria e quente/.test(T.tpPecaPedeTexto({ peca: "chuveiro" }).join(";")) && /caixa de gordura/.test(T.tpPecaPedeTexto({ peca: "pia" }).join(";")));
  assert.ok(T.TP_PECAS.length >= 9);
});

teste("Sugestão de peças por cômodo: box longe da porta, vaso ao lado, lavatório; pia embaixo da janela; sem repetir nem invadir a porta", () => {
  // banheiro 1,60 × 2,40 por dentro (paredes de 14 cm), porta de 0,70 na parede de baixo, perto do canto esquerdo
  const t = 0.07, X = 1.6, Y = 2.4;
  const pw = [W(-t, -t, X + t, -t, { ab: [{ id: "pt", tipo: "porta_giro", x: 0.5, larg: 0.7, alt: 2.1 }] }), W(X + t, -t, X + t, Y + t), W(X + t, Y + t, -t, Y + t), W(-t, Y + t, -t, -t)];
  const wc = { tipo: "ambiente", nome: "WC", pts: ret(0, 0, X, Y) };
  let r = T.tpSugerirPecas(wc, pw, [wc]);
  assert.ok(r.comodo === "wc" && r.pecas.length === 3 && !r.falta.length, JSON.stringify(r));
  const pc = (id) => r.pecas.find((x) => x.peca === id), cont = (a) => T.tpPecaContorno(a);
  // nenhuma peça fora do cômodo, nenhuma sobre outra, nenhuma no giro da porta (0,15–0,85 × 0–0,70)
  for (const a of r.pecas) assert.ok(cont(a).every((q) => q.x >= -1e-6 && q.x <= X + 1e-6 && q.y >= -1e-6 && q.y <= Y + 1e-6), a.peca + JSON.stringify(cont(a)));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(!T.tpConvexosSobrepoem(cont(r.pecas[i]), cont(r.pecas[j])), "sobrepõe");
  // giro da folha: dobradiça em x = 0,08 (face y = 0), raio 0,70
  const giro = [{ x: 0.08, y: 0 }]; for (let k = 0; k <= 8; k++) { const an = k / 8 * Math.PI / 2; giro.push({ x: 0.08 + 0.7 * Math.sin(an), y: 0.7 * Math.cos(an) }); }
  for (const a of r.pecas) assert.ok(!T.tpConvexosSobrepoem(cont(a), giro), a.peca + " no giro da porta");
  assert.ok(!pc("chuveiro").larg, "box fica com 0,90 quando cabe");
  // box no fundo (longe da porta, que fica em y = 0)
  assert.ok(Math.min(...cont(pc("chuveiro")).map((q) => q.y)) > 1.2, JSON.stringify(cont(pc("chuveiro"))));
  // rodar de novo não repete nada
  r = T.tpSugerirPecas(wc, pw, [wc, ...r.pecas]); assert.ok(r.pecas.length === 0, JSON.stringify(r));
  // cozinha 3 × 3 com janela (peitoril 1,10) na parede da direita: pia embaixo da janela
  const cw = [W(-t, -t, 3 + t, -t, { ab: [{ id: "p", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }] }), W(3 + t, -t, 3 + t, 3 + t, { ab: [{ id: "j", tipo: "janela_correr", x: 1.5, larg: 1.2, alt: 1, peit: 1.1 }] }), W(3 + t, 3 + t, -t, 3 + t), W(-t, 3 + t, -t, -t)];
  const coz = { tipo: "ambiente", nome: "Cozinha", pts: ret(0, 0, 3, 3) };
  r = T.tpSugerirPecas(coz, cw, [coz]);
  const pia = r.pecas.find((x) => x.peca === "pia");
  assert.ok(r.pecas.length === 3 && pia && Math.abs(pia.x - 3) < 1e-6 && Math.abs(pia.y - 1.57) < 0.2, JSON.stringify(r.pecas));
  // banheiro estreito 1,20 × 2,00 sem porta desenhada: o box ocupa a largura toda e as três peças cabem
  const ew = [W(-t, -t, 2 + t, -t), W(2 + t, -t, 2 + t, 1.2 + t), W(2 + t, 1.2 + t, -t, 1.2 + t), W(-t, 1.2 + t, -t, -t)];
  const est = { tipo: "ambiente", nome: "WC", pts: ret(0, 0, 2, 1.2) };
  r = T.tpSugerirPecas(est, ew, [est]);
  assert.ok(r.pecas.length === 3 && !r.falta.length, JSON.stringify(r));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(!T.tpConvexosSobrepoem(T.tpPecaContorno(r.pecas[i]), T.tpPecaContorno(r.pecas[j])), "sobrepõe");
  // o do print: 1,20 × 2,00 com a porta na parede comprida perto de uma ponta → box de parede a parede no fundo
  const pp = [W(-t, -t, 2 + t, -t, { ab: [{ id: "p", tipo: "porta_giro", x: 0.5, larg: 0.8, alt: 2.1 }] }), W(2 + t, -t, 2 + t, 1.2 + t), W(2 + t, 1.2 + t, -t, 1.2 + t), W(-t, 1.2 + t, -t, -t)];
  r = T.tpSugerirPecas(est, pp, [est]);
  const bx = r.pecas.find((x) => x.peca === "chuveiro");
  assert.ok(bx && bx.vao && Math.abs(bx.larg - 1.2) < 1e-6 && Math.abs(bx.x - 2) < 1e-6, JSON.stringify(r));
  // aqui a folha da porta aberta chega a 0,80 m da parede: o lavatório (bancada de 40 cm) vai para o canto, sem bater na folha
  assert.ok(r.pecas.length === 3 && !r.falta.length, JSON.stringify(r));
  const lv = r.pecas.find((x) => x.peca === "lavatorio"), giroP = [{ x: 0.03, y: 0 }];
  for (let k = 0; k <= 8; k++) { const an = k / 8 * Math.PI / 2; giroP.push({ x: 0.03 + 0.8 * Math.sin(an), y: 0.8 * Math.cos(an) }); }
  assert.ok(lv.prof <= 0.4 + 1e-9 && !T.tpConvexosSobrepoem(T.tpPecaContorno(lv), giroP), JSON.stringify(lv));
  // com a porta abrindo para fora, cabem as três (o lavatório diminui até 0,45)
  const pf = pp.map((w, i) => (i ? w : { ...w, ab: [{ ...w.ab[0], lado: -1 }] }));
  r = T.tpSugerirPecas(est, pf, [est]);
  assert.ok(r.pecas.length === 3 && !r.falta.length && r.pecas.find((x) => x.peca === "chuveiro").vao, JSON.stringify(r));
  // cômodo sem kit (sala) não sugere nada
  assert.strictEqual(T.tpSugerirPecas({ tipo: "ambiente", nome: "Escritório", pts: ret(0, 0, 4, 4) }, cw, []).pecas.length, 0);
});

teste("Mobília sugerida: cama na parede sem porta nem janela com criados dos lados, guarda-roupa com frente livre; sofá e rack de frente; mesa no meio; armário aéreo sobre a pia sem janela", () => {
  const t = 0.07, ps = (X, Y, abs) => [W(-t, -t, X + t, -t, { ab: abs[0] || [] }), W(X + t, -t, X + t, Y + t, { ab: abs[1] || [] }), W(X + t, Y + t, -t, Y + t, { ab: abs[2] || [] }), W(-t, Y + t, -t, -t, { ab: abs[3] || [] })];
  const cont = (a) => T.tpPecaContorno(a), sob = (a, b) => T.tpConvexosSobrepoem(cont(a), cont(b));
  // quarto 3,20 × 3,60: porta na parede de baixo (y = 0), janela na da direita (x = 3,2)
  const qw = ps(3.2, 3.6, [[{ id: "p", tipo: "porta_giro", x: 0.6, larg: 0.8, alt: 2.1 }], [{ id: "j", tipo: "janela_correr", x: 1.8, larg: 1.5, alt: 1.2, peit: 1 }]]);
  const q = { tipo: "ambiente", nome: "Quarto", pts: ret(0, 0, 3.2, 3.6) };
  let r = T.tpSugerirPecas(q, qw, [q]);
  const cama = r.pecas.find((x) => x.peca === "cama_casal"), cr = r.pecas.filter((x) => x.peca === "criado"), gr = r.pecas.find((x) => x.peca === "guarda_roupa");
  assert.ok(cama && cr.length === 2 && gr && !r.falta.length, JSON.stringify(r));
  // cabeceira na parede de cima (y = 3,6) ou na da esquerda (x = 0): as duas sem abertura
  assert.ok(Math.abs(cama.y - 3.6) < 1e-6 || Math.abs(cama.x) < 1e-6, JSON.stringify(cama));
  for (const c of cr) assert.ok(Math.abs(Math.cos(c.ang - cama.ang) - 1) < 1e-6 && !sob(c, cama), JSON.stringify(c));
  assert.ok(r.pecas.every((a, i) => r.pecas.every((b, j) => i >= j || !sob(a, b))), "nada sobreposto");
  // sala 4 × 5 com porta: sofá e rack de frente um para o outro
  const sw = ps(4, 5, [[{ id: "p", tipo: "porta_giro", x: 3.4, larg: 0.8, alt: 2.1 }]]);
  const sala = { tipo: "ambiente", nome: "Sala", pts: ret(0, 0, 4, 5) };
  r = T.tpSugerirPecas(sala, sw, [sala]);
  const so = r.pecas.find((x) => x.peca === "sofa"), rk = r.pecas.find((x) => x.peca === "rack");
  assert.ok(so && rk && Math.abs(Math.cos(so.ang - rk.ang) + 1) < 1e-6, JSON.stringify(r));
  // jantar: mesa no meio do cômodo
  const ja = { tipo: "ambiente", nome: "Sala de jantar", pts: ret(0, 0, 3, 4) };
  r = T.tpSugerirPecas(ja, ps(3, 4, []), [ja]);
  const me = r.pecas[0], mc = { x: cont(me).reduce((s2, p2) => s2 + p2.x, 0) / 4, y: cont(me).reduce((s2, p2) => s2 + p2.y, 0) / 4 };
  assert.ok(me.peca === "mesa_jantar" && Math.hypot(mc.x - 1.5, mc.y - 2) < 0.1, JSON.stringify(me));
  // cozinha sem janela atrás da pia: armário aéreo em cima dela, na mesma largura
  const cz = { tipo: "ambiente", nome: "Cozinha", pts: ret(0, 0, 3, 3) };
  r = T.tpSugerirPecas(cz, ps(3, 3, [[{ id: "p", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }]]), [cz]);
  const pi = r.pecas.find((x) => x.peca === "pia"), aa = r.pecas.find((x) => x.peca === "armario_aereo");
  assert.ok(pi && aa && aa.x === pi.x && aa.y === pi.y && T.tpPecaDims(aa).L === T.tpPecaDims(pi).L, JSON.stringify(r.pecas));
});

teste("Box e bancada de parede a parede: largura entre as paredes dos lados e acompanha quando a parede anda", () => {
  const t = 0.07, ps = (X) => [W(-t, -t, X + t, -t), W(X + t, -t, X + t, 1.2 + t), W(X + t, 1.2 + t, -t, 1.2 + t), W(-t, 1.2 + t, -t, -t)];
  // box encostado na parede da direita (x = 2), olhando para −x, posto fora do centro
  let a = { tipo: "peca", peca: "chuveiro", x: 2, y: 0.4, ang: Math.PI, vao: true };
  let r = T.tpPecaVao(ps(2), a);
  assert.ok(r && Math.abs(r.larg - 1.2) < 1e-6 && Math.abs(r.y - 0.6) < 1e-6 && Math.abs(r.x - 2) < 1e-6, JSON.stringify(r));
  // a parede da direita anda 30 cm: o box vai junto e continua na largura toda
  let ars = T.tpAjustarPecasVao([{ ...a, ...r }], ps(2.3));
  assert.ok(Math.abs(ars[0].x - 2.3) < 1e-6 && Math.abs(ars[0].larg - 1.2) < 1e-6, JSON.stringify(ars[0]));
  // nada mudou → devolve o mesmo array (não entra em laço)
  assert.ok(T.tpAjustarPecasVao(ars, ps(2.3)) === ars);
  // esticar pelo quadradinho: bancada de 1,20 encostada em y = 0 (olhando +y), lado direito puxado até perto da parede x = 2 → gruda na face
  const ws = ps(2), bc = { tipo: "peca", peca: "bancada", x: 0.8, y: 0, ang: Math.PI / 2 };   // lateral v = (−1, 0): "direita" da peça é −x
  let es = T.tpEsticarPeca(bc, "pcLadoE", { x: 1.95, y: 0.3 }, ws, 0.05);                      // lado esquerdo (+x) puxado até 1,95 → gruda em 2,00
  assert.ok(Math.abs(es.larg - 1.8) < 1e-6 && Math.abs(es.x - 1.1) < 1e-6 && es.vao === false, JSON.stringify(es));
  es = T.tpEsticarPeca(bc, "pcFrente", { x: 0.8, y: 0.73 }, ws, 0.05);                         // fundo 0,75 (arredonda de 5 em 5 cm)
  assert.ok(Math.abs(es.prof - 0.75) < 1e-6, JSON.stringify(es));
  es = T.tpEsticarPeca(bc, "pcLadoD", { x: 0.15, y: 0.3 }, ws, 0.05);                          // lado −x puxado até 0,15 (longe da parede): 0,20 + 1,25
  assert.ok(Math.abs(es.larg - 1.25) < 1e-6 && Math.abs(es.x - 0.775) < 1e-6, JSON.stringify(es));
  // sem parede de um dos lados: não ajusta
  assert.strictEqual(T.tpPecaVao([W(-t, -t, 3, -t)], { tipo: "peca", peca: "bancada", x: 1, y: 0.07, ang: Math.PI / 2 }), null);
});

teste("Interruptores e tomadas: padrões da PE-07, mínimo da NBR 5410, quadro, ar, cotas, módulos; spots e perfil", () => {
  const h = 0.07, perto = (x, y) => Math.abs(x - y) < 2e-3, cx = (X, Y, ab) => [W(-h, -h, X + h, -h, { ab: ab[0] || [] }), W(X + h, -h, X + h, Y + h, { ab: ab[1] || [] }), W(X + h, Y + h, -h, Y + h, { ab: ab[2] || [] }), W(-h, Y + h, -h, -h, { ab: ab[3] || [] })];
  const amb = (X, Y, nome, id = "q") => ({ tipo: "ambiente", id, nome, pts: ret(0, 0, X, Y) }), porta = (x, larg = 0.8, m = {}) => ({ id: "p" + x, tipo: "porta_giro", x: x + h, larg, alt: 2.1, lado: 1, mao: 1, ...m }), jan = (x, larg = 1.5) => ({ id: "j" + x, tipo: "janela_correr", x: x + h, larg, alt: 1.2, peit: 1 });
  let n = 0; const cmd = () => String(++n), casa3 = (a, ps, extra = []) => { const pc = [...T.tpSugerirPecas(a, ps, [a]).pecas, ...extra], r = T.tpLancarLuminotecnico(a, ps, [a, ...pc], cmd); return [a, ...pc, ...r.luzes, ...r.interruptores]; };
  const naFace = (ps, l) => l.forEach((q) => assert.ok(ps.some((w) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), d = Math.abs((q.x - w.a.x) * (w.b.y - w.a.y) - (q.y - w.a.y) * (w.b.x - w.a.x)) / L; return Math.abs(d - h) < 5e-3; }), "fora da parede " + JSON.stringify(q)));
  // quarto de casal: tomada baixa na prumada dos dois interruptores da cabeceira e do da porta; duas a 1,10 m na TV
  const qw = cx(3.6, 4, [[porta(0.7)], [], [], [jan(2)]]), q = amb(3.6, 4, "Quarto"), al = casa3(q, qw); let r = T.tpLancarTomadas(q, qw, al);
  const cab = al.filter((a) => a.cabeceira); assert.ok(cab.length === 2 && cab.every((a) => r.tom[a.id] === "baixa") && Object.keys(r.tom).length === 3, JSON.stringify(r.tom));
  const cr = al.filter((a) => a.peca === "criado"); assert.ok(cab.every((i) => cr.some((c) => Math.hypot(c.x - i.x, c.y - i.y) < 0.01)), "interruptor na prumada do criado-mudo");
  const tv = r.itens.filter((a) => a.alt === "media"); assert.ok(tv.length === 1 && tv[0].itens.t10 === 2 && tv[0].itens.hdmi === 1 && r.pontos >= r.min && r.min === 4, JSON.stringify(r)); naFace(qw, r.itens);
  // sala com rack e sofá: 2 + 2 baixas, 2 médias com HDMI e a fibra; duas baixas de cada lado do sofá
  const sw = cx(4.5, 5, [[porta(0.6)]]), s = amb(4.5, 5, "Sala"), as = casa3(s, sw); r = T.tpLancarTomadas(s, sw, as); let Q = T.tpQuantEletrica([[...r.itens]]);
  assert.ok(Q.mod.hdmi === 1 && Q.mod.fibra === 1 && Q.tomadas["t10|media"] === 2 && Q.tomadas["t10|baixa"] >= 6 && r.pontos >= r.min, JSON.stringify(Q)); naFace(sw, r.itens);
  // cozinha: 10 A + 20 A sobre a pia, fogão com 20 A baixa e 220 V alta, geladeira 20 A média, mínimo de 1 a cada 3,5 m
  const kw = cx(3.4, 3, [[porta(2.9, 0.7)], [], [jan(1.5, 1.2)]]), k = amb(3.4, 3, "Cozinha"), ak = casa3(k, kw); r = T.tpLancarTomadas(k, kw, ak);
  assert.ok(ak.some((a) => a.peca === "pia") && r.itens.some((a) => a.alt === "media" && a.itens.t10 && a.itens.t20) && r.itens.some((a) => a.alt === "alta" && a.itens.t220) && r.min === Math.ceil(12.8 / 3.5) && r.pontos >= r.min, JSON.stringify(r)); naFace(kw, r.itens);
  // nada de tomada atrás de porta ou no vão da janela
  for (const [ps, l] of [[qw, T.tpLancarTomadas(q, qw, al).itens], [kw, r.itens]]) l.forEach((a) => assert.ok(T.tpFaceLivre(ps, a, a.ang, { baixa: 0.3, media: 1.1, alta: 2.2 }[a.alt], 0.02), JSON.stringify(a)));
  // banheiro: 20 A média no lavatório, do lado longe do box; 220 V no chuveiro
  const bw = cx(2.6, 1.5, [[], [], [], [porta(1.0, 0.7)]]), b = amb(2.6, 1.5, "Banheiro"), ab = casa3(b, bw); r = T.tpLancarTomadas(b, bw, ab);
  if (ab.some((a) => a.peca === "lavatorio")) assert.ok(r.itens.some((a) => a.alt === "media" && a.itens.t20), JSON.stringify(r)); assert.ok(!ab.some((a) => a.peca === "chuveiro") || r.itens.some((a) => a.chuveiro && a.alt === "alta"), JSON.stringify(r));
  // corredor: tomada na mesma caixa do interruptor; quadro no fundo, fora de banheiro
  const cw = cx(5, 1.1, [[porta(1)], [], [], [porta(0.55, 0.7)]]), c = amb(5, 1.1, "Circulação", "c"), ac = casa3(c, cw); r = T.tpLancarTomadas(c, cw, ac); assert.ok(Object.values(r.tom).every((x) => x === "media") && Object.keys(r.tom).length >= 1 && r.pontos >= r.min, JSON.stringify(r));
  const qd = T.tpLancarQuadro(cw, ac); assert.ok(qd && perto(qd.x, 5) && Math.abs(qd.y - 0.55) < 0.06 && qd.altura === 1.5, JSON.stringify(qd));
  const wcAoLado = { tipo: "ambiente", id: "wc", nome: "Banheiro", pts: ret(5.14, 0, 7, 1.1) }, qd2 = T.tpLancarQuadro(cw, [...ac, wcAoLado]); assert.ok(qd2 && !perto(qd2.x, 5), JSON.stringify(qd2));
  // ar: com laje a 2,80 e forro 15 cm abaixo cabe acima da porta (base 2,20); laje a 2,65, vai para a cabeceira
  const laje = (z) => ({ tipo: "laje", id: "l", cota: z, pts: ret(-0.1, -0.1, 5, 5) }), pd = T.tpPeDireito(q, [laje(2.8)]).pd;
  let A = T.tpLancarAr(q, qw, [...al, laje(2.8)], { btu: 9000 }); assert.ok(A.ar.onde === "porta" && perto(A.ar.altura, pd - 0.15 - 0.1 - 0.3) && perto(A.ar.y, 0) && Math.abs(A.ar.x - 0.7) < 0.25 && !A.aviso, JSON.stringify(A));
  A = T.tpLancarAr(q, qw, [...al, laje(2.65)], { btu: 9000 }); const cama = al.find((a) => a.peca === "cama_casal"); assert.ok(A.ar.onde === "cabeceira" && perto(A.ar.x, cama.x) && perto(A.ar.y, cama.y) && /não cabe acima da porta/.test(A.aviso), JSON.stringify(A));
  A = T.tpLancarAr(s, sw, [...as, laje(2.8)], { btu: 24000 }); const sofa = as.find((a) => a.peca === "sofa"); assert.ok(A.ar.onde === "sofá" && perto(A.ar.x, sofa.x) && perto(A.ar.y, sofa.y) && A.ar.larg === 1.15, JSON.stringify(A));
  // cotas: de canto a canto da parede, somando o vão
  const ct = T.tpCotasEletrica([{ tipo: "tomada", x: 1, y: 0, ang: Math.PI / 2, itens: { t10: 1 } }, { tipo: "interruptor", x: 2.5, y: 0, ang: Math.PI / 2, cmd: "1" }], cx(4, 3, [])); assert.deepStrictEqual(ct.map((x) => +x.d.toFixed(2)), [1, 1.5, 1.5]);
  // paredes no mesmo alinhamento, mas em cômodos diferentes: uma cadeia para cada
  const dois = [...cx(2, 3, []), ...cx(2, 3, []).map((w) => ({ ...w, a: { x: w.a.x + 2.14, y: w.a.y }, b: { x: w.b.x + 2.14, y: w.b.y } }))], c2 = T.tpCotasEletrica([{ tipo: "tomada", x: 0.5, y: 0, ang: Math.PI / 2, itens: {} }, { tipo: "tomada", x: 2.64, y: 0, ang: Math.PI / 2, itens: {} }], dois); assert.deepStrictEqual(c2.map((x) => +x.d.toFixed(2)), [0.5, 0.5]);
  // teclas: 1 caixa simples, 2 paralelo, 3 com a do meio intermediária; caixas e espelhos
  const it = (id, cm, m = {}) => ({ tipo: "interruptor", id, cmd: cm, ...m }), I = [it("a", "1,2,3,4", { tom: "media" }), it("b", "1,2"), it("c", "1", { tom: "baixa" })], tp = T.tpTiposTecla(I);
  assert.deepStrictEqual([tp(I[0], "1"), tp(I[1], "1"), tp(I[2], "1"), tp(I[0], "2"), tp(I[0], "3")], ["paralelo", "intermediario", "paralelo", "paralelo", "simples"]);
  Q = T.tpQuantEletrica([I]); assert.ok(Q.mod.simples === 2 && Q.mod.paralelo === 4 && Q.mod.intermediario === 1 && Q.tomadas["t10|media"] === 1 && Q.tomadas["t10|baixa"] === 1 && Q.caixas.c44 === 1 && Q.caixas.c24 === 3 && Q.espelhos["4 × 4|5"] === 1, JSON.stringify(Q));
  // letras antigas viram números sem repetir os que já existem
  const N = T.tpNumerarComandos([amb(1, 1, "Sala", "s"), { tipo: "luz", cmd: "a", amb: "s" }, { tipo: "luz", cmd: "1", amb: "s" }, { tipo: "luz", cmd: "b", cmdV: "c", amb: "s" }, { tipo: "interruptor", cmd: "a,b,c,1", amb: "s" }]); assert.deepStrictEqual([N[1].cmd, N[2].cmd, N[3].cmd, N[3].cmdV, N[4].cmd], ["2", "1", "3", "4", "2,3,4,1"]); assert.strictEqual(T.tpNumerarComandos(N), N);
  // spots ↔ perfil de uma vez: malha 3 × 2 vira 2 perfis e volta igual; guarda-roupa com um spot só também vira
  const ml = [0, 1].flatMap((j) => [0, 1, 2].map((i) => ({ tipo: "luz", tipoLuz: "spot", id: `m${j}${i}`, x: 1 + i * 1.5, y: 1 + j, cmd: "1", amb: "q", grupo: "geral", va: 10 }))), L1 = T.tpLinhasDeLuz([q, ...ml]); assert.ok(L1.length === 1 && !L1[0].perfil);
  const p1 = T.tpTrocarLinha(ml, "q|geral", true); assert.ok(p1.length === 2 && p1.every((a) => a.tipoLuz === "perfil"), JSON.stringify(p1)); const v1 = T.tpTrocarLinha(p1, "q|geral", false); assert.ok(v1.length === 6 && ml.every((a) => v1.some((z) => perto(z.x, a.x) && perto(z.y, a.y))));
  const gr = al.find((a) => a.peca === "guarda_roupa"), lg = T.tpLinhasDeLuz(al).find((x) => x.nome === "Guarda-roupa"); assert.ok(lg, "guarda-roupa na lista"); const pg = T.tpTrocarLinha(al, lg.chave, true).find((a) => a.tipoLuz === "perfil"); assert.ok(perto(Math.hypot(pg.x2 - pg.x, pg.y2 - pg.y), T.tpPecaDims(gr).L - 0.4), JSON.stringify(pg));
  // malha 2 × 2 quase quadrada: perfis paralelos, nunca em diagonal
  const m4 = [0, 1].flatMap((j) => [0, 1].map((i) => ({ tipo: "luz", tipoLuz: "spot", id: `n${j}${i}`, x: 1 + i * 1.6, y: 1 + j * 1.5, cmd: "1", amb: "q", grupo: "coz", va: 10 }))), p4 = T.tpTrocarLinha(m4, "q|coz", true); assert.ok(p4.length === 2 && p4.every((a) => perto(a.y, a.y2)), JSON.stringify(p4));
  // guarda-roupa em frente à cama: a tomada da TV não vai para trás dele
  const gf = [q, { tipo: "peca", id: "c", peca: "cama_casal", x: 1.8, y: 4, ang: -Math.PI / 2 }, { tipo: "peca", id: "g", peca: "guarda_roupa", x: 1.8, y: 0, ang: Math.PI / 2, larg: 3.5 }], rg = T.tpLancarTomadas(q, cx(3.6, 4, [[], [porta(0.7)]]), gf); assert.ok(!rg.itens.some((a) => a.alt === "media") && rg.avisos.some((x) => /TV/.test(x)) && rg.itens.every((a) => a.dentro || a.y > 0.6), JSON.stringify(rg));
  // perfil esticado à mão volta pelo cálculo base
  assert.strictEqual(T.tpPerfilParaLinha([{ tipo: "luz", tipoLuz: "perfil", id: "z", x: 0.2, y: 1, x2: 5.8, y2: 1, cmd: "1", grupo: "g", spots: [[1, 1]], fim: [0, 1, 2, 1] }], null || { tipo: "luz", tipoLuz: "perfil", id: "z", x: 0.2, y: 1, x2: 5.8, y2: 1, cmd: "1", grupo: "g", spots: [[1, 1]], fim: [0, 1, 2, 1] }).filter((a) => a.tipoLuz === "spot").length, 3);
  // arandelas do lado de fora da casa: nenhuma dentro
  const ac2 = T.tpArandelasCasa(qw, [q], "9").luzes; assert.ok(ac2.length >= 6 && ac2.every((a) => a.x < 0 || a.y < 0 || a.x > 3.6 || a.y > 4), JSON.stringify(ac2));
});

teste("Planta do forro: cortineiro (20 cm, 25 cm de cada lado, fora a fora), nicho, ponto do box, arandelas nos muros, perfil e ventilador", () => {
  const h = 0.07, perto = (x, y) => Math.abs(x - y) < 2e-3, comp = (c) => Math.hypot((c.p2 || { x: c.x2 }).x - (c.p1 || c).x, (c.p2 || { y: c.y2 }).y - (c.p1 || c).y);
  const cx = (X, Y, ab) => [W(-h, -h, X + h, -h, { ab: ab[0] || [] }), W(X + h, -h, X + h, Y + h, { ab: ab[1] || [] }), W(X + h, Y + h, -h, Y + h, { ab: ab[2] || [] }), W(-h, Y + h, -h, -h, { ab: ab[3] || [] })];
  const J = (x, larg, tipo = "janela_correr", m = {}) => ({ id: "j" + x, tipo, x: x + h, larg, alt: 1.2, peit: 1, ...m }), amb = (X, Y, nome = "Quarto", id = "q") => ({ tipo: "ambiente", id, nome, pts: ret(0, 0, X, Y) });
  // parede de 5 m, janela de 1,50 no meio: 2,00 de cortineiro (0,25 de cada lado), 0,20 de largura, encostado na parede
  let c = T.tpCortineiros(ret(0, 0, 5, 3), cx(5, 3, [[J(2.5, 1.5)]]), [], amb(5, 3));
  assert.ok(c.length === 1 && perto(comp(c[0]), 2) && c[0].larg === 0.2 && perto(c[0].p1.y, 0.1) && perto(Math.min(c[0].p1.x, c[0].p2.x), 1.5), JSON.stringify(c));
  // parede de 2,80: sobram 0,40 de cada lado → fora a fora; com criado no canto, não
  const p28 = cx(2.8, 3, [[J(1.4, 1.5)]]), a28 = amb(2.8, 3); c = T.tpCortineiros(a28.pts, p28, [a28], a28); assert.ok(perto(comp(c[0]), 2.8), JSON.stringify(c));
  c = T.tpCortineiros(a28.pts, p28, [a28, { tipo: "peca", peca: "criado", id: "k", x: 0.23, y: 0, ang: Math.PI / 2 }], a28); assert.ok(perto(comp(c[0]), 2), JSON.stringify(c));
  // só um lado perto: não vai fora a fora
  c = T.tpCortineiros(ret(0, 0, 5, 3), cx(5, 3, [[J(1, 1.2)]]), [], amb(5, 3)); assert.ok(perto(comp(c[0]), 1.7), JSON.stringify(c));
  // porta-balcão (correr) para a varanda leva; do lado da varanda não; para outro cômodo não; porta de madeira de 2 folhas não
  const pv = cx(4, 3, [[J(2, 2, "porta_correr")]]), sala = amb(4, 3, "Sala"), vr = { tipo: "ambiente", id: "v", nome: "Varanda", pts: ret(0, -2.14, 4, -0.14) };
  assert.strictEqual(T.tpCortineiros(sala.pts, pv, [sala, vr], sala).length, 1); assert.strictEqual(T.tpCortineiros(vr.pts, pv, [sala, vr], vr).length, 0);
  assert.strictEqual(T.tpCortineiros(sala.pts, pv, [sala, { ...vr, nome: "Closet" }], sala).length, 0);
  assert.strictEqual(T.tpCortineiros(sala.pts, cx(4, 3, [[J(2, 1.6, "porta_giro2", { mat: "madeira" })]]), [sala], sala).length, 0); assert.strictEqual(T.tpCortineiros(sala.pts, cx(4, 3, [[J(2, 1.6, "porta_giro2", { mat: "aluminio" })]]), [sala], sala).length, 1);
  // medidas à mão: continua encostado na parede e centrado; o fora a fora vai de face a face
  let f = { tipo: "luz", tipoLuz: "fita", cortineiro: true, x: 1.6, y: 0.1, x2: 3.4, y2: 0.1, ang: Math.PI / 2, larg: 0.2 };
  let g = T.tpAjustarNaParede(f, { larg: 0.3, comp: 2 }); assert.ok(perto(g.y, 0.15) && perto(g.x, 1.5) && perto(g.x2, 3.5) && g.larg === 0.3, JSON.stringify(g));
  g = T.tpForaAFora(f, cx(5, 3, [])); assert.ok(perto(g.x, 0) && perto(g.x2, 5) && perto(g.y, 0.1), JSON.stringify(g));
  // cortineiro do jeito antigo (parede inteira, sem medidas) é refeito com a mesma letra
  const vel = { tipo: "luz", tipoLuz: "fita", id: "old", cortineiro: true, x: 0.05, y: 0.1, x2: 4.95, y2: 0.1, cmd: "k", amb: "q" }, cp = T.tpCompletarFitas(amb(5, 3), cx(5, 3, [[J(2.5, 1.5)]]), [amb(5, 3), vel], () => "z");
  assert.ok(cp.tirar.join() === "old" && cp.novas.length === 1 && cp.novas[0].cmd === "k" && perto(comp(cp.novas[0]), 2) && !Object.keys(cp.cmds).length, JSON.stringify(cp));
  assert.strictEqual(T.tpCompletarFitas(amb(5, 3), cx(5, 3, [[J(2.5, 1.5)]]), [amb(5, 3), ...cp.novas], () => "z").novas.length, 0);

  // o da regra anterior (0,15 m) é refeito; o ajustado à mão fica; lavanderia não leva
  const j5 = cx(5, 3, [[J(2.5, 1.5)]]), v15 = { ...f, id: "v15", cmd: "k", amb: "q" }, r15 = T.tpCompletarFitas(amb(5, 3), j5, [amb(5, 3), v15], () => "z");
  assert.ok(r15.tirar.join() === "v15" && perto(comp(r15.novas[0]), 2), JSON.stringify(r15));
  assert.strictEqual(T.tpCompletarFitas(amb(5, 3), j5, [amb(5, 3), { ...v15, x: 1.5, x2: 3.6 }], () => "z").tirar.length, 0);
  for (const nm of ["Lavanderia", "Banheiro", "WC Suíte", "Lavabo", "Garagem"]) assert.strictEqual(T.tpCortineiros(ret(0, 0, 5, 3), j5, [], amb(5, 3, nm)).length, 0, nm);
  // os que já entraram em banheiro e garagem saem, com a tecla deles; o ajustado à mão fica
  const bn = amb(5, 3, "Banheiro"), v25 = { ...f, id: "v25", cmd: "3", amb: "q", x: 1.5, x2: 3.5 }, itb = { tipo: "interruptor", id: "ib", cmd: "1,3", amb: "q" }, sai = T.tpCompletarFitas(bn, j5, [bn, v25, itb, { tipo: "luz", tipoLuz: "spot", id: "s", x: 1, y: 1, cmd: "1", amb: "q" }], () => "9");
  assert.ok(sai.tirar.join() === "v25" && !sai.novas.length && sai.cmds.ib === "1", JSON.stringify(sai)); assert.strictEqual(T.tpCompletarFitas(bn, j5, [bn, { ...v25, x2: 3.7 }, itb], () => "9").tirar.length, 0);

  // banheiro 2,60 × 1,30 (o da prancha): sanitários na parede de cima, box de 0,90 no fundo, à direita
  const wc = { tipo: "ambiente", id: "w", nome: "WC", pts: ret(0, 0, 2.6, 1.3) }, vaso = { tipo: "peca", id: "v", peca: "vaso", x: 1.3, y: 0, ang: Math.PI / 2 }, box = { tipo: "peca", id: "b", peca: "chuveiro", x: 2.6, y: 0.65, ang: Math.PI, larg: 1.3, prof: 0.9 };
  let n = 0; const let_ = () => "abcdefghijklmnopqrstuvwxyz"[n++ % 26], ponto = (pw, bx) => T.tpLancarLuminotecnico(wc, pw, [wc, vaso, bx], let_).luzes;
  const sem = cx(2.6, 1.3, []), jf = cx(2.6, 1.3, [[], [J(0.65, 0.6, "maxim_ar")]]), jc = cx(2.6, 1.3, [[J(2.15, 0.6, "maxim_ar")]]);
  // chuveiro na parede dos sanitários (em cima), com ou sem janela no fundo; o ponto fica do lado oposto, na largura do box
  const D = T.tpDuchaBox(box, vaso, sem), ladoVaso = D.vasoLado > 0 ? "D" : "E", contra = D.vasoLado > 0 ? "E" : "D"; assert.ok(D.vasoLado && D.lado === ladoVaso && T.tpDuchaBox(box, vaso, jf).lado === ladoVaso, JSON.stringify(D));
  let l = ponto(sem, box), pb = l.filter((x) => x.grupo === "vb").pop(); assert.ok(perto(pb.x, 2.15) && perto(pb.y, 0.99), JSON.stringify(pb));
  // só com janela na parede dos sanitários o chuveiro vai para a contrária, e o ponto para o lado dos sanitários
  assert.strictEqual(T.tpDuchaBox(box, vaso, jc).lado, contra); l = ponto(jc, box); pb = l.filter((x) => x.grupo === "vb").pop(); assert.ok(perto(pb.x, 2.15) && perto(pb.y, 0.31), JSON.stringify(pb));
  // nicho na parede lateral ao chuveiro, dentro dela, de fora a fora; com janela ali continua nela, abaixo do peitoril
  let ni = T.tpNichoBox(box, vaso, sem); assert.ok(perto(comp(ni), 1.3) && ni.p1.x > 2.6 && ni.larg <= 0.1, JSON.stringify(ni));
  assert.strictEqual(T.tpNichoBox({ ...box, ducha: contra }, vaso, sem).p1.x, ni.p1.x);   // muda o lado do chuveiro, a lateral é a mesma
  const jp = (p) => jf.map((w) => ({ ...w, ab: (w.ab || []).map((o) => ({ ...o, peit: p })) })), nf = [1.5, 1.2, 0.3].map((p) => T.tpNichoBox(box, vaso, jp(p)));
  assert.ok(nf[0].p1.x === ni.p1.x && nf[0].base === 1.1 && nf[1].p1.x === ni.p1.x && nf[1].base === 0.85 && nf[2].p1.y > 1.3, JSON.stringify(nf));   // janela baixa demais: na da frente
  const nd = T.tpNichoBox({ ...box, ducha: "fundo" }, vaso, sem); assert.ok(perto(comp(nd), 0.9), JSON.stringify(nd));   // chuveiro no fundo: numa das laterais
  // ponto do box do lançamento antigo (a 0,20 m do vidro): centralizado uma vez; depois, o que for mexido fica
  { const bw = { tipo: "ambiente", id: "bw", nome: "Banheiro", pts: [{ x: 0, y: 0 }, { x: 2.6, y: 0 }, { x: 2.6, y: 1.3 }, { x: 0, y: 1.3 }] }, pv = { tipo: "luz", tipoLuz: "spot", id: "pv", grupo: "vb", x: 1.44, y: 0.99, cmd: "1", amb: "bw" }, po = { ...pv, id: "po", x: 1.9 };
    const m = T.tpCompletarFitas(bw, sem, [bw, box, vaso, pv, po], () => "9").mover; assert.ok(Object.keys(m).join() === "po" && perto(m.po.x, 2.15) && perto(m.po.y, 0.99), JSON.stringify(m));
    for (const x of [{ ...po, ...m.po, x: 2 }, { ...po, x: 2.15 }]) assert.deepStrictEqual(T.tpCompletarFitas(bw, sem, [bw, box, vaso, pv, x], () => "9").mover, {}); }
  // nicho lançado em frente (regra velha) vai sozinho para a lateral; mexido à mão, fica
  { const ve = T.tpNichoBox(box, vaso, sem, true), bw = { tipo: "ambiente", id: "bw", nome: "Banheiro", pts: [{ x: 0, y: 0 }, { x: 2.6, y: 0 }, { x: 2.6, y: 1.3 }, { x: 0, y: 1.3 }] }, fv = { tipo: "luz", tipoLuz: "fita", nicho: true, id: "nv", x: ve.p1.x, y: ve.p1.y, x2: ve.p2.x, y2: ve.p2.y, larg: ve.larg, ang: ve.ang, cmd: "2", amb: "bw" };
    assert.ok(perto(comp(ve), 0.9) && ve.p1.y > 1.3 && !ve.rg);
    const m = T.tpCompletarFitas(bw, sem, [bw, box, vaso, fv], () => "9"); assert.ok(m.tirar.join() === "nv" && m.novas.length === 1 && m.novas[0].x > 2.6 && m.novas[0].cmd === "2", JSON.stringify(m));
    for (const x of [{ ...fv, x2: fv.x2 - 0.1 }, { ...fv, rg: 3 }, m.novas[0]]) assert.strictEqual(T.tpCompletarFitas(bw, sem, [bw, box, vaso, x], () => "9").tirar.length, 0); }
  // cortineiro apagado pelo usuário: abrir a planta não repõe; o botão Lançar repõe
  { const am = { ...amb(5, 3), semFita: [[2.5, 0.1]] }, pj = cx(5, 3, [[J(2.5, 1.5)]]), lz = { tipo: "luz", tipoLuz: "spot", id: "s", x: 1, y: 1, cmd: "a", amb: "q" };
    assert.strictEqual(T.tpCompletarFitas(am, pj, [am, lz], () => "z", true).novas.length, 0); assert.strictEqual(T.tpCompletarFitas(am, pj, [am, lz], () => "z").novas.length, 1); }
  ni = T.tpNichoBox(box, vaso, sem, true);
  g = T.tpAjustarNaParede({ tipoLuz: "fita", nicho: true, x: ni.p1.x, y: ni.p1.y, x2: ni.p2.x, y2: ni.p2.y, ang: ni.ang, larg: ni.larg }, { larg: 0.06 }); assert.ok(perto(g.y, 1.33), JSON.stringify(g));

  // muros: 10 × 20 em volta da casa; até 2,50 m entre arandelas, viradas para dentro; o portão divide o trecho
  const laje = { tipo: "laje", id: "l", pts: ret(0, 0, 6, 4) }; let m = T.tpArandelasMuros([...casa, ...muros], [laje], "m").luzes; const vao = 9.86;
  const fr = m.filter((x) => perto(x.y, -8 + h)).map((x) => x.x).sort((p, q) => p - q);
  assert.ok(fr.length === Math.ceil(vao / 2.5) && fr.every((x, i) => !i || x - fr[i - 1] <= 2.5 + 1e-6) && perto(fr[0] - (-2 + h), vao / fr.length / 2) && m.every((x) => x.altura === 2 && x.x > -2 && x.x < 8 && x.y > -8 && x.y < 12), JSON.stringify(m));
  m = T.tpArandelasMuros([...casa, { ...muros[0], h: 1.8, ab: [{ id: "g", tipo: "portao_correr", x: 5, larg: 3, alt: 1.8 }] }, ...muros.slice(1)], [laje], "m").luzes.filter((x) => perto(x.y, -8 + h)); assert.ok(m.every((x) => Math.abs(x.x - 3) > 1.5 && x.altura === 1.6), JSON.stringify(m));
  assert.ok(T.tpArandelasMuros(casa, [], "m").semCobertura);

  // linha de spots ↔ perfil, dentro de uma malha 4 × 2: pega a linha mais comprida e devolve os mesmos pontos
  const mal = [0, 1].flatMap((j) => [0, 1, 2, 3].map((i) => ({ tipo: "luz", tipoLuz: "spot", id: `s${j}${i}`, x: 1 + i * 1.5, y: 1 + j * 1.2, cmd: "a", amb: "q", grupo: "g", va: 10 })));
  const pf = T.tpLinhaParaPerfil(mal, mal[1]); assert.ok(pf.areas.length === 5 && perto(Math.abs(pf.perfil.x2 - pf.perfil.x), 5.6) && perto(Math.min(pf.perfil.x, pf.perfil.x2), 0.45) && pf.perfil.va === 84, JSON.stringify(pf.perfil));
  const vt = T.tpPerfilParaLinha(pf.areas, pf.perfil); assert.ok(vt.length === 8 && mal.every((s) => vt.some((q) => perto(q.x, s.x) && perto(q.y, s.y))));
  const ct = T.tpCotasLuz([amb(8, 3), pf.perfil], cx(8, 3, [])); assert.deepStrictEqual(ct.map((x) => +x.d.toFixed(2)), [5.6, 0.45, 1]);

  // ventilador: a luz fica na mesma letra e o motor ganha tecla nas caixas que acendem o ponto; volta sem deixar resto
  const ar0 = [{ tipo: "luz", tipoLuz: "plafon", id: "p", x: 1, y: 1, va: 60, cmd: "a", amb: "q" }, { tipo: "interruptor", id: "i", cmd: "a,b", amb: "q" }, { tipo: "interruptor", id: "o", cmd: "c", amb: "x" }];
  const vn = T.tpTrocarVentilador(ar0, ["p"], true, () => "m"); assert.ok(vn[0].tipoLuz === "ventilador" && vn[0].cmdV === "m" && vn[0].cmd === "a" && vn[1].cmd === "a,b,m" && vn[2].cmd === "c", JSON.stringify(vn));
  assert.deepStrictEqual(T.tpTrocarVentilador(vn, ["p"], false, () => "z"), ar0);
  const Q = T.tpQuantLuz([[{ ...amb(5, 3), forroTipo: "madeira" }, ...cp.novas, ...vn]]); assert.ok(Q.cortineiros.n === 1 && Q.cortineiros.metros === 2 && Q.forros.madeira === 15 && Q.pontos === 1, JSON.stringify(Q));
});

teste("Itens novos dos projetos: espelho com LED, tomada no guarda-roupa, luz da escada, interfone, roteador e tomadas de fora", () => {
  const h = 0.07, W4 = (X, Y, ab = []) => [W(-h, -h, X + h, -h, { ab: ab[0] || [] }), W(X + h, -h, X + h, Y + h, { ab: ab[1] || [] }), W(X + h, Y + h, -h, Y + h, { ab: ab[2] || [] }), W(-h, Y + h, -h, -h, { ab: ab[3] || [] })], am = (X, Y, nome, id) => ({ tipo: "ambiente", id, nome, pts: ret(0, 0, X, Y) });
  let n = 0; const letra = () => String(++n);
  // banheiro: LED no meio do lavatório, comando e interruptor próprios, com a tomada na mesma prumada; lavabo não tem
  const b = am(1.6, 2.4, "Banheiro", "b"), pb = W4(1.6, 2.4, [[{ id: "p", tipo: "porta_giro", x: 0.5, larg: 0.7, alt: 2.1 }]]), lou = T.tpSugerirPecas(b, pb, [b]).pecas, lv = lou.find((x) => x.peca === "lavatorio");
  let r = T.tpLancarLuminotecnico(b, pb, [b, ...lou], letra); const e = r.luzes.find((l) => l.tipoLuz === "espelho"), ie = r.interruptores.find((x) => x.espelho);
  assert.ok(e && ie && Math.hypot(e.x - lv.x, e.y - lv.y) < 0.01 && e.altura === 2 && ie.cmd === e.cmd && !r.interruptores.some((x) => !x.espelho && x.cmd.split(",").includes(e.cmd)), JSON.stringify([e, r.interruptores]));
  const tb = T.tpLancarTomadas(b, pb, [b, ...lou, ...r.luzes, ...r.interruptores]).itens.find((a) => a.alt === "media" && a.itens.t20); assert.ok(tb && tb.x === ie.x && tb.y === ie.y, JSON.stringify(tb));
  // com espelho acima da pia: na parede lateral, a 0,20 m do fundo; a 220 V baixa no meio, na prumada do LED
  { const Pq = (X, Y) => W4(X, Y), wc = am(2, 1.3, "Banheiro", "w"), lvt = { tipo: "peca", id: "l", peca: "lavatorio", x: 0.3, y: 0, ang: Math.PI / 2, larg: 0.6 }, bxx = { tipo: "peca", id: "x", peca: "chuveiro", x: 2, y: 0.65, ang: Math.PI, larg: 1.3, prof: 0.9 }, p = T.tpPontoLavatorio(wc, Pq(2, 1.3), [wc, lvt, bxx]);
    assert.ok(p.lateral && p.x === 0 && Math.abs(p.y - 0.2) < 1e-6 && Math.abs(p.ang) < 1e-6, JSON.stringify(p)); const lt = T.tpLancarTomadas(wc, Pq(2, 1.3), [wc, lvt, bxx]).itens; assert.ok(lt.some((a) => a.itens.t20 && a.x === 0) && lt.some((a) => a.alt === "baixa" && a.itens.t220 && a.x === 0.3 && a.y === 0), JSON.stringify(lt));
    // já lançado na parede do espelho: muda uma vez, tomada e interruptor juntos
    const v = [{ tipo: "luz", tipoLuz: "espelho", id: "e", x: 0.3, y: 0, ang: Math.PI / 2, cmd: "9", amb: "w" }, { tipo: "interruptor", id: "i", espelho: true, x: 0.12, y: 0, ang: Math.PI / 2, cmd: "9", amb: "w" }, { tipo: "tomada", id: "u", alt: "media", itens: { t20: 1 }, x: 0.12, y: 0, ang: Math.PI / 2, amb: "w" }, { tipo: "tomada", id: "d", alt: "baixa", itens: { t220: 1 }, x: 0.4, y: 0, ang: Math.PI / 2, amb: "w" }], m4 = T.tpAtualizarRegras([{ ...wc, regraLum: 3 }, lvt, bxx, ...v], letra, Pq(2, 1.3)), de = (k) => m4.areas.find((a) => a.id === k);
    assert.ok(m4.n === 1 && de("i").x === 0 && de("u").x === 0 && de("i").y === de("u").y && de("d").x === 0.3 && m4.areas.length === 7, JSON.stringify(m4.areas)); assert.strictEqual(T.tpAtualizarRegras(m4.areas, letra, Pq(2, 1.3)).n, 0);
    // sem parede ao lado: na mesma parede, depois do espelho
    const lg = am(4, 3, "Banheiro", "w"), p2 = T.tpPontoLavatorio(lg, Pq(4, 3), [lg, { ...lvt, x: 2 }]); assert.ok(!p2.lateral && p2.y === 0 && Math.abs(Math.abs(p2.x - 2) - 0.45) < 1e-6, JSON.stringify(p2)); }
  assert.strictEqual(T.tpEspelhoLed({ ...b, nome: "Lavabo" }, pb, [b, ...lou], letra), null);
  // banheiro já lançado: entra uma vez; apagado depois, não volta
  const semE = [b, ...lou, ...r.luzes.filter((l) => l !== e), ...r.interruptores.filter((x) => x !== ie)], m = T.tpAtualizarRegras(semE, letra, pb); assert.ok(m.n === 1 && m.areas.filter((a) => a.tipoLuz === "espelho").length === 1 && m.areas.some((a) => a.espelho));
  assert.strictEqual(T.tpAtualizarRegras(m.areas.filter((a) => a.tipoLuz !== "espelho" && !a.espelho), letra, pb).n, 0);
  // guarda-roupa: uma tomada baixa dentro, fora da conta do mínimo da norma
  const q = am(3.6, 4, "Quarto", "q"), pq = W4(3.6, 4, [[{ id: "p", tipo: "porta_giro", x: 0.7, larg: 0.8, alt: 2.1 }], [], [], [{ id: "j", tipo: "janela_correr", x: 2, larg: 1.5, alt: 1.2, peit: 1 }]]), mob = T.tpSugerirPecas(q, pq, [q]).pecas, gr = mob.find((x) => x.peca === "guarda_roupa"); r = T.tpLancarLuminotecnico(q, pq, [q, ...mob], letra);
  const tq = T.tpLancarTomadas(q, pq, [q, ...mob, ...r.luzes, ...r.interruptores]), dg = tq.itens.filter((a) => a.dentro), dist = Math.hypot(dg[0].x - gr.x, dg[0].y - gr.y); assert.ok(gr && dg.length === 1 && dg[0].alt === "baixa" && dist < T.tpPecaDims(gr).L / 2, JSON.stringify(dg)); assert.strictEqual(T.tpTomadasGuardaRoupa(q, pq, [q, ...mob, ...tq.itens]).length, 0);
  // escada: em U larga, 2 × 2; reta, em linha; a tecla vai para o interruptor mais perto; não repete
  const es = { tipo: "escada", id: "e", x: 1, y: 1, ang: 0, altura: 2.9, largura: 0.95, forma: "reta" }, it = { tipo: "interruptor", id: "i", x: 0.5, y: 2, ang: 0, cmd: "1" }, le = T.tpLuzEscada([es], [it], letra);
  assert.ok(le.n >= 2 && new Set(le.areas.filter((a) => a.escada).map((a) => a.y)).size === 1 && le.areas.find((a) => a.id === "i").cmd.startsWith("1,") && !le.semInt, JSON.stringify(le)); assert.strictEqual(T.tpLuzEscada([es], le.areas, letra).n, 0);
  const lu = T.tpLuzEscada([{ ...es, forma: "U" }], [], letra); assert.ok(lu.semInt === 1 && new Set(lu.areas.map((a) => a.y)).size === 2 && lu.n >= 4, JSON.stringify(lu));
  // casa: interfone e roteador ao lado dos interruptores; uma tomada por lado de fora, longe da porta
  const s = am(5, 4, "Sala", "s"), ps = W4(5, 4, [[{ id: "p", tipo: "porta_giro", x: 1, larg: 0.9, alt: 2.1 }]]), is = { tipo: "interruptor", id: "is", x: 1.67, y: 0, ang: Math.PI / 2, cmd: "1", amb: "s" }, c = T.tpPontosDaCasa(ps, [s, is]);
  const inf = c.find((a) => a.itens.interfone), ex = c.filter((a) => a.externa); assert.ok(inf && inf.y === 0 && Math.abs(inf.x - 1.97) < 1e-6 && inf.alt === "media" && ex.length === 4 && ex.every((a) => a.x < 0 || a.x > 5 || a.y < 0 || a.y > 4) && !c.some((a) => a.roteador), JSON.stringify(c));
  const hl = { ...s, nome: "Circulação" }, c2 = T.tpPontosDaCasa(ps, [hl, is], { fora: false }); assert.ok(c2.length === 1 && c2[0].roteador && c2[0].itens.fibra === 1 && c2[0].itens.t10 === 1, JSON.stringify(c2));
});
teste("Mesa de canto ou criado-mudo junto do cortineiro iluminado: sem os dois spots", () => {
  const h = 0.07, s = { tipo: "ambiente", id: "s", nome: "Sala", pts: ret(0, 0, 4, 4) }, j = { id: "j", tipo: "janela_correr", x: 2.07, larg: 1.55, alt: 1.2, peit: 1 }, P = (jan) => [W(-h, -h, 4 + h, -h, { ab: [] }), W(4 + h, -h, 4 + h, 4 + h, { ab: [] }), W(-h, 4 + h, 4 + h, 4 + h, { ab: jan ? [j] : [] }), W(-h, 4 + h, -h, -h, { ab: [] })];
  const pc = [{ tipo: "peca", id: "so", peca: "sofa", x: 2, y: 4, ang: -Math.PI / 2, larg: 1.6 }, { tipo: "peca", id: "m1", peca: "mesa_canto", x: 0.95, y: 4, ang: -Math.PI / 2 }, { tipo: "peca", id: "m2", peca: "mesa_canto", x: 3.05, y: 4, ang: -Math.PI / 2 }, { tipo: "peca", id: "ra", peca: "rack", x: 2, y: 0, ang: Math.PI / 2 }];
  let n = 0; const letra = () => String(++n), spots = (l) => l.filter((a) => a.tipoLuz === "spot" && !a.grupo);
  const com = T.tpLancarLuminotecnico(s, P(true), [s, ...pc], letra), sem = T.tpLancarLuminotecnico(s, P(false), [s, ...pc], letra); assert.ok(com.luzes.some((a) => a.cortineiro) && !spots(com.luzes).length && spots(sem.luzes).length === 2, JSON.stringify([com.luzes, sem.luzes]));
  // já lançado: saem os dois e a tecla deles
  const v = [1, 2].map((k) => ({ tipo: "luz", tipoLuz: "spot", id: "v" + k, x: k === 1 ? 0.95 : 3.05, y: 3.75, cmd: "90", amb: "s", va: 10 })), it = { tipo: "interruptor", id: "i", x: 0, y: 1, ang: 0, cmd: "80,90", amb: "s" }, m = T.tpAtualizarRegras([{ ...s, regraLum: 2 }, ...pc, ...com.luzes, ...v, it], letra, P(true));
  assert.ok(m.n === 1 && !m.areas.some((a) => a.cmd === "90") && m.areas.find((a) => a.id === "i").cmd === "80", JSON.stringify(m.areas));
});
teste("Desenho das peças em planta: todas têm contorno, cabem na medida delas e acompanham a largura", () => {
  for (const d of T.TP_PECAS) for (const f of [1, 1.4]) {
    const v = d.variavel || [], a = { tipo: "peca", peca: d.id, x: 0, y: 0, ang: 0, larg: v.includes("L") ? d.L * f : undefined, prof: v.includes("P") ? d.P * f : undefined }, { L, P } = T.tpPecaDims(a), l = T.tpPecaTracos(a, "D"), p = l.filter((q) => !q.fino).flatMap((q) => q.p);
    assert.ok(l.length && l.every((q) => q.p.length > 1 && q.p.every((z) => z.every(Number.isFinite))), d.id); const fora = { mesa_jantar: 0.4, escrivaninha: 0.35, carro: 0.1 }[d.id] || 0.03;
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); assert.ok(Math.max(...xs) >= L / 2 - 0.02 && Math.max(...xs) <= L / 2 + fora && Math.min(...ys) >= -fora && Math.max(...ys) >= P - 0.02 && Math.max(...ys) <= P + fora, d.id + JSON.stringify([L, P, Math.max(...xs), Math.max(...ys)]));
  }
  // o chuveiro sai da parede certa
  const bx = { tipo: "peca", peca: "chuveiro", x: 0, y: 0, ang: 0, larg: 1.3, prof: 0.9 }, x = (l) => l.filter((q) => !q.fino)[1].p.reduce((s, q) => s + q[0], 0); assert.ok(x(T.tpPecaTracos(bx, "D")) > 0 && x(T.tpPecaTracos(bx, "E")) < 0);
});
teste("Ventilador padrão: no ponto da cama e no meio da sala, uma vez; menor em cômodo apertado; sem espaço, fica a luminária", () => {
  const h = 0.07, P = (X, Y) => [W(-h, -h, X + h, -h), W(X + h, -h, X + h, Y + h), W(X + h, Y + h, -h, Y + h), W(-h, Y + h, -h, -h)], am = (X, Y, nome) => ({ tipo: "ambiente", id: "a", nome, pts: ret(0, 0, X, Y) }), lz = (t, x, y, e = {}) => ({ tipo: "luz", tipoLuz: t, id: t, x, y, va: 60, cmd: "1", amb: "a", ...e }), it = { tipo: "interruptor", id: "i", x: 0, y: 1, ang: 0, cmd: "1,2", amb: "a" }, L = () => "9";
  let r = T.tpVentiladoresPadrao([am(3.2, 3.6, "Quarto"), lz("plafon", 1.6, 1.8), it], P(3.2, 3.6), L), v = r.areas.find((a) => a.tipoLuz === "ventilador"); assert.ok(r.n === 1 && v.diam === 1.3 && v.cmdV === "9" && r.areas.find((a) => a.id === "i").cmd === "1,2,9" && r.areas[0].regraVent, JSON.stringify(r));
  // tirado depois: não volta sozinho; na sala, tirar devolve o spot duplo
  assert.strictEqual(T.tpVentiladoresPadrao(T.tpTrocarVentilador(r.areas, ["plafon"], false, L), P(3.2, 3.6), L).n, 0);
  const s0 = [am(4, 4, "Sala de estar"), lz("duplo", 2, 2), it], s1 = T.tpVentiladoresPadrao(s0, P(4, 4), L); assert.ok(s1.n === 1 && s1.areas[1].tipoLuz === "ventilador" && T.tpTrocarVentilador(s1.areas, ["duplo"], false, L)[1].tipoLuz === "duplo");
  r = T.tpVentiladoresPadrao([am(1.4, 3, "Quarto"), lz("plafon", 0.7, 1.5)], P(1.4, 3), L); assert.ok(r.n === 1 && r.areas[1].diam === 1.05, JSON.stringify(r));
  r = T.tpVentiladoresPadrao([am(1.2, 3, "Quarto"), lz("plafon", 0.6, 1.5)], P(1.2, 3), L); assert.ok(!r.n && r.sem[0] === "Quarto" && r.areas[1].tipoLuz === "plafon");
  assert.strictEqual(T.tpVentiladoresPadrao([am(4, 4, "Cozinha"), lz("plafon", 2, 2)], P(4, 4), L).n, 0);
});
teste("Conferência dos aparelhos: geladeira, fogão, máquina… sempre com tomada atrás; a apagada pelo usuário não volta sozinha", () => {
  const h = 0.07, P = (ab = []) => [W(-h, -h, 4 + h, -h, { ab }), W(4 + h, -h, 4 + h, 3 + h), W(4 + h, 3 + h, -h, 3 + h), W(-h, 3 + h, -h, -h)], k = { tipo: "ambiente", id: "k", nome: "Cozinha", pts: ret(0, 0, 4, 3) }, ge = { tipo: "peca", id: "g", peca: "geladeira", x: 0.6, y: 0, ang: Math.PI / 2 }, pi = { tipo: "peca", id: "p", peca: "pia", x: 2, y: 0, ang: Math.PI / 2 }, fo = { tipo: "peca", id: "f", peca: "fogao", x: 3.3, y: 0, ang: Math.PI / 2 };
  const atras = (l, p) => l.filter((a) => a.tipo === "tomada" && Math.abs(a.x - p.x) <= T.tpPecaDims(p).L / 2 && Math.abs(a.y) < 0.01);
  // lançamento normal: já sai com tudo
  const l0 = T.tpLancarTomadas(k, P(), [k, ge, pi, fo]).itens; assert.ok(atras(l0, ge).some((a) => a.alt === "media" && a.itens.t20)); assert.strictEqual(T.tpCompletarTomadas([k, ge, pi, fo, ...l0], P()).n, 0);
  // geladeira desenhada depois de lançar as tomadas: entra a dela
  const l1 = T.tpLancarTomadas(k, P(), [k, pi, fo]).itens.filter((a) => a.x > 1.1), c = T.tpCompletarTomadas([k, ge, pi, fo, ...l1], P()); assert.ok(c.n === 1 && atras(c.areas, ge).length === 1 && c.lista.every((q) => q.ok), JSON.stringify(c.lista));
  // janela atrás, na altura da média: vai baixa, ainda atrás da geladeira
  const j = [{ id: "j", tipo: "janela_correr", x: 0.67, larg: 1.2, alt: 1.2, peit: 1 }], l2 = T.tpLancarTomadas(k, P(j), [k, ge, pi, fo]).itens; assert.ok(atras(l2, ge).some((a) => a.alt === "baixa" && a.itens.t20), JSON.stringify(l2));
  // desenhada virada (porta na parede) ou 10 cm afastada: vale a parede em que encosta
  for (const gv of [{ ...ge, y: 0.72, ang: -Math.PI / 2 }, { ...ge, y: 0.1 }]) { const v = T.tpCompletarTomadas([k, gv, pi, fo, ...l1], P()); assert.ok(v.n === 1 && atras(v.areas, ge).length === 1, JSON.stringify(v.lista)); assert.strictEqual(T.tpCompletarTomadas(v.areas, P()).n, 0); }
  // apagada pelo usuário: aparece na conferência e só volta pelo Lançar
  const ap = [k, { ...ge, semTom: 1 }, pi, fo, ...l1], d = T.tpCompletarTomadas(ap, P()); assert.ok(d.n === 0 && d.lista.some((q) => q.peca.peca === "geladeira" && !q.ok)); assert.strictEqual(T.tpCompletarTomadas(ap, P(), true).n, 1);
});
teste("Tomada e quadro nunca atrás da porta aberta; a que já ficou lá muda de parede uma vez", () => {
  // lavanderia 1,60 × 1,70: porta em cima, dobradiça à direita, abre para dentro e encosta na parede da direita
  const h = 0.07, pts = ret(0, 0, 1.6, 1.7), mk = (o) => [W(-h, -h, 1.6 + h, -h, { ab: [{ id: "p", tipo: "porta_giro", x: 1.6 + h - 0.45, larg: 0.8, alt: 2.1, ...o }] }), W(1.6 + h, -h, 1.6 + h, 1.7 + h), W(1.6 + h, 1.7 + h, -h, 1.7 + h), W(-h, 1.7 + h, -h, -h)], a = { tipo: "ambiente", id: "l", nome: "Lavanderia", pts };
  const P = mk({ lado: 1, mao: -1 }), q = { x: 1.6, y: 0.3 }, g = Math.PI;
  assert.ok(T.tpAtrasDaPorta(P, q, g)); assert.ok(!T.tpAtrasDaPorta(P, { x: 1.6, y: 1.2 }, g) && !T.tpAtrasDaPorta(P, { x: 0, y: 0.3 }, 0)); assert.ok(!T.tpAtrasDaPorta(mk({ lado: -1, mao: -1 }), q, g) && !T.tpAtrasDaPorta(mk({ lado: 1, mao: 1 }), q, g));
  const n = T.tpLancarTomadas(a, P, [a]).itens; assert.ok(n.length >= 2 && n.every((o) => !T.tpAtrasDaPorta(P, o, o.ang)), JSON.stringify(n));
  const qd = T.tpLancarQuadro(P, [a]); assert.ok(qd && !T.tpAtrasDaPorta(P, qd, qd.ang));
  const v = { tipo: "tomada", id: "tm1", ...q, ang: g, alt: "baixa", itens: { t10: 1 }, amb: "l" }, o = { ...v, id: "tm2", x: 0, y: 1.2, ang: 0, pt: 1 }, r = T.tpTirarDaPorta([a, v, o], P), z = r.areas.find((x) => x.id === "tm1");
  assert.ok(r.n === 1 && z && !T.tpAtrasDaPorta(P, z, z.ang), JSON.stringify(r)); assert.strictEqual(T.tpTirarDaPorta(r.areas, P).n, 0);
  // com o mínimo já cumprido, ela sai; a que o usuário pôs de volta fica
  assert.ok(!T.tpTirarDaPorta([a, v, o, { ...o, id: "tm3", y: 0.6 }], P).areas.some((x) => x.id === "tm1")); assert.strictEqual(T.tpTirarDaPorta([a, { ...v, pt: 1 }, o], P).n, 0);
});
teste("Tomada externa nunca cai no vão da porta entre dois cômodos nem na soleira", () => {
  // parede da direita corrida (vizinho do outro lado); lavanderia em baixo, porta na divisória encostada nela, quintal em cima
  const h = 0.07, w = [W(-h, 2 - h, 1.6 + h, 2 - h, { ab: [{ id: "p", tipo: "porta_giro", x: 1.6 + h - 0.45, larg: 0.8, alt: 2.1, lado: 1, mao: -1 }] }), W(1.6 + h, -h, 1.6 + h, 3.7 + h), W(4.6 + 3 * h, 3.7 + h, -h, 3.7 + h), W(-h, 3.7 + h, -h, 2 - h), W(1.6 + h, 2 - h, 4.6 + 3 * h, 2 - h), W(4.6 + 3 * h, 2 - h, 4.6 + 3 * h, 3.7 + h)];
  const l = [{ tipo: "ambiente", id: "l", nome: "Lavanderia", pts: ret(0, 2, 1.6, 3.7) }, { tipo: "ambiente", id: "k", nome: "Cozinha", pts: ret(1.6 + 2 * h, 2, 4.6 + 2 * h, 3.7) }];
  const ruim = { tipo: "tomada", id: "pc1", x: 1.6, y: 1.96, ang: Math.PI, alt: "baixa", itens: { t10: 1 }, amb: null, externa: true };
  assert.ok(!T.tpDaParaFora(ruim, Math.PI, l, w)); assert.ok(T.tpDaParaFora({ x: 3, y: 2 - 2 * h }, -Math.PI / 2, l, w));
  const n = T.tpPontosDaCasa(w, l).filter((a) => a.externa); assert.ok(n.length >= 2 && n.every((a) => T.tpDaParaFora(a, a.ang, l, w) && !(Math.abs(a.x - 1.6) < 0.01 && a.y > 1.8)), JSON.stringify(n));
  const r = T.tpAcertarExternas([...l, ruim, ...n.filter((a) => Math.abs(a.ang - Math.PI) > 0.1)], w); assert.ok(r.n === 1 && !r.areas.some((a) => a.id === "pc1" && a.x === 1.6 && a.y === 1.96)); assert.strictEqual(T.tpAcertarExternas(r.areas, w).n, 0);
});
teste("Bancadas paramétricas: cuba e cooktop embutidos, modelos por peça e tomada de cada equipamento", () => {
  const h = 0.07, P = [W(-h, -h, 5 + h, -h), W(5 + h, -h, 5 + h, 3 + h), W(5 + h, 3 + h, -h, 3 + h), W(-h, 3 + h, -h, -h)], U = Math.PI / 2, k = { tipo: "ambiente", id: "k", nome: "Cozinha", pts: ret(0, 0, 5, 3) }, pc = (peca, x, m = {}) => ({ tipo: "peca", id: peca, peca, x, y: 0, ang: U, ...m });
  // o primeiro modelo tem a medida da própria peça; trocar o modelo troca a medida; medida digitada manda
  for (const [id, l] of Object.entries(T.TP_MODELOS)) { const d = T.tpPecaDims({ peca: id }); assert.ok(Math.abs(d.L - l[0].L) < 1e-9 && Math.abs(d.P - l[0].P) < 1e-9, id); assert.strictEqual(T.tpPecaDims({ peca: id, modelo: l[1].id }).L, l[1].L); }
  assert.strictEqual(T.tpPecaDims({ peca: "lava_loucas", modelo: "s10", larg: 0.5 }).L, 0.5);
  // cuba e cooktop: nunca um em cima do outro quando cabem; avisa quando não cabem
  for (const L of [1.5, 1.8, 2.4]) for (const x of [undefined, -0.4, 0.4]) { const a = pc("pia", 2, { larg: L, cook: "gas4", ...(x != null ? { cookX: x } : {}) }), e = T.tpEmbutidos(a); assert.ok(e.cook && e.cubas.length === 1); if (L > 1.7) assert.ok(!e.bate && e.falta === 0, L + " " + x + JSON.stringify(e)); assert.ok(Math.abs(e.cook.x) + e.cook.w / 2 <= L / 2 && Math.abs(e.cubas[0].x) + e.cubas[0].w / 2 <= L / 2); }
  assert.ok(T.tpEmbutidos(pc("pia", 2, { larg: 1, cook: "ind4" })).falta > 1); assert.strictEqual(T.tpEmbutidos(pc("lavatorio", 2, { larg: 1.6, cubaN: 2 })).cubas.length, 2); assert.strictEqual(T.tpEmbutidos(pc("banc_lav", 2)).cubas[0].m.id, "tanque"); assert.strictEqual(T.tpEmbutidos(pc("bancada", 2)).cubas.length, 0);
  assert.strictEqual(T.tpBancadaEm([k, pc("pia", 2)], { x: 2.3, y: 0.3 }).i, 1); assert.strictEqual(T.tpBancadaEm([k, pc("pia", 2)], { x: 4, y: 0.3 }), null);
  // tomadas: indução 220 baixa, gás 10 A; torre com forno e micro; tomada de bancada nunca atrás das bocas
  const l = [k, pc("pia", 1.2, { larg: 2.4, cook: "ind4", cookX: -0.7 }), pc("torre_forno", 3), pc("lava_loucas", 3.8), pc("geladeira", 4.6)], r = T.tpLancarTomadas(k, P, l).itens, c = T.tpCompletarTomadas([...l, ...r], P, true), ck = T.tpSubPecas(l[1])[0]; assert.ok(c.lista.every((q) => q.ok), JSON.stringify(c.lista.filter((q) => !q.ok).map((q) => [q.peca.peca, q.para, q.motivo])));
  const tm = c.areas.filter((a) => a.tipo === "tomada"); assert.ok(tm.some((a) => a.itens.t220 && a.alt === "baixa" && Math.abs(a.x - ck.x) <= 0.3) && !tm.some((a) => a.alt === "media" && Math.abs(a.x - ck.x) < 0.3 && a.y < 0.01), JSON.stringify(tm)); assert.ok(tm.some((a) => a.itens.t220 && Math.abs(a.x - 3) < 0.33) && tm.some((a) => a.itens.t20 && a.alt === "media" && Math.abs(a.x - 3) < 0.33));
  assert.ok(T.tpTomadasDe({ peca: "cooktop", modelo: "gas4" })[0].it.t10 && T.tpTomadasDe({ peca: "forno", modelo: "gas" })[0].it.t10);
  assert.ok(T.tpPecaPedeTexto(pc("bancada", 1, { cook: "gas4" })).join().includes("gás") && !T.tpPecaPedeTexto(pc("pia", 1, { cuba: "nenhuma" })).join().includes("esgoto"));
  // sugestão não repete: bancada com cuba vale por tanque, cooktop por fogão
  const lv = { ...k, nome: "Lavanderia" }; assert.ok(!T.tpSugerirPecas(lv, P, [lv, pc("banc_lav", 1)]).pecas.some((x) => x.peca === "tanque")); assert.ok(!T.tpSugerirPecas(k, P, [k, pc("pia", 1.2, { larg: 2.4, cook: "gas4" })]).pecas.some((x) => x.peca === "fogao"));
});
teste("Modelos de porta e janela: folhas de cada modelo, família do orçamento, código próprio no quadro, e veneziana só na janela de dormitório para fora", () => {
  const j = { id: "j", tipo: "janela_correr", x: 1.5, larg: 1.2, alt: 1.2, peit: 1 }, v = T.tpComModelo(j, "venez"); assert.ok(v.folhas === 3 && T.tpFamiliaEsq(v) === "JANELA_VENEZIANA" && T.tpParteVidro(v) === 0.5); assert.strictEqual(T.tpComModelo({ ...j, larg: 2 }, "venez").folhas, 6);
  const i = T.tpComModelo(v, "integrada"); assert.ok(T.tpFolhasOpc(i).includes(i.folhas) && T.tpFamiliaEsq(i) === "JANELA_PERSIANA"); const vd = T.tpComModelo(v, "vidro"); assert.ok(T.tpFolhas(vd) === 2 && T.tpFamiliaEsq(vd) === "JANELA_CORRER" && T.tpNomeEsq(vd) === "Janela de correr");
  for (const t of T.TP_ESQ.filter((x) => x.cat === "P" || x.cat === "J")) for (const mat of ["madeira", "aluminio"]) for (const m of T.tpModelosEsq({ tipo: t.id, mat }) || []) { const o = T.tpComModelo({ ...j, tipo: t.id, mat }, m.id), op = T.tpFolhasOpc(o); assert.ok(m.folhas ? op.includes(T.tpFolhas(o)) : true, t.id + m.id); assert.ok(T.tpFamiliaEsq(o), t.id); }
  const h = 0.07, W2 = (a, b, c, d, ab) => W(a, b, c, d, { ab }), am = (id, nome, x0, x1) => ({ tipo: "ambiente", id, nome, pts: ret(x0, 0, x1, 3) }), jn = (id, x, m = {}) => ({ ...j, id, x, ...m });
  // quarto | sala: janela de fora do quarto, janela pequena, janela entre os dois e a da sala
  const P = [W2(-h, -h, 7 + 3 * h, -h, [jn("q", 1.5), jn("p", 2.6, { larg: 0.6 }), jn("s", 5)]), W2(7 + 3 * h, -h, 7 + 3 * h, 3 + h), W2(7 + 3 * h, 3 + h, -h, 3 + h, [jn("d", 5.6, { modelo: "vidro" })]), W2(-h, 3 + h, -h, -h), W2(3 + h, -h, 3 + h, 3 + h, [jn("m", 1.5)])], A = [am("a", "Quarto 1", 0, 3), am("b", "Sala de TV", 3 + 2 * h, 7 + 2 * h)];
  const ids = T.tpJanelasDeDormitorio(P, A); assert.strictEqual(ids.join(), "q"); const N = T.tpPorVeneziana(P, ids); assert.strictEqual(N[0].ab[0].modelo, "venez"); assert.strictEqual(T.tpJanelasDeDormitorio(N, A).length, 0);
  const g = T.tpQuadroEsquadrias(N).grupos, gv = g.find((x) => x.familia === "JANELA_VENEZIANA"); assert.ok(gv && gv.qtd === 1 && gv.folhas === 3 && /veneziana/.test(gv.rot) && g.filter((x) => x.familia === "JANELA_CORRER").length === 2, JSON.stringify(g));
});
teste("Ar-condicionado nunca sobre o cortineiro: na sala vai para a parede lateral mais perto do sofá, centralizado", () => {
  // sala 5 × 4: sofá embaixo (sob a janela de 2,30), mais perto da parede da direita
  const W = (ax, ay, bx, by, ab) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8, ab: ab || [] }), j = { id: "j", tipo: "janela_correr", x: 3.2, larg: 2.3, alt: 1.2, peit: 1, lado: 1 };
  const sala = (dir) => [W(-0.07, -0.07, 5.07, -0.07), W(5.07, -0.07, 5.07, 4.07, dir), W(-0.07, 4.07, 5.07, 4.07, [j]), W(-0.07, 4.07, -0.07, -0.07)], pw = sala();
  const s = { tipo: "ambiente", id: "s", nome: "Sala", pts: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }] }, sofa = { tipo: "peca", id: "so", peca: "sofa", x: 3.2, y: 4, ang: -Math.PI / 2 };
  let A = T.tpLancarAr(s, pw, [s, sofa], { btu: 12000 }); assert.ok(A.ar && A.ar.onde === "lateral" && Math.abs(A.ar.x - 5) < 1e-6 && Math.abs(A.ar.y - 2) < 1e-6 && Math.abs(Math.cos(A.ar.ang) + 1) < 1e-6 && /cortineiro/.test(A.aviso), JSON.stringify(A));
  // janela alta no meio da direita: o mais perto do meio que couber, ainda nessa parede
  A = T.tpLancarAr(s, sala([{ id: "k", tipo: "janela_correr", x: 2.07, larg: 0.6, alt: 1.5, peit: 1, lado: 1 }]), [s, sofa], { btu: 12000 }); assert.ok(A.ar && Math.abs(A.ar.x - 5) < 1e-6 && Math.abs(A.ar.y - 2) > 0.5, JSON.stringify(A));
  // sem janela atrás do sofá: continua acima dele
  A = T.tpLancarAr(s, sala().map((w) => ({ ...w, ab: [] })), [s, sofa], { btu: 12000 }); assert.strictEqual(A.ar.onde, "sofá");
  // já lançado em cima do cortineiro: sai sozinho uma vez; o que for posto à mão depois fica
  const velho = { tipo: "ar", id: "v", x: 3.2, y: 4, ang: -Math.PI / 2, larg: 0.85, h: 0.3, altura: 2.25, amb: "s" }, l = (a, b) => T.tpLancarAr(a, pw, b, { btu: 12000 });
  const m = T.tpTirarArDoCortineiro([s, sofa, velho], pw, l), v = m.areas.find((a) => a.id === "v"); assert.ok(m.n === 1 && Math.abs(v.x - 5) < 1e-6 && Math.abs(v.y - 2) < 1e-6 && v.rg, JSON.stringify(m));
  assert.strictEqual(T.tpTirarArDoCortineiro([s, sofa, { ...velho, rg: 2 }], pw, l).n, 0); assert.strictEqual(T.tpTirarArDoCortineiro([s, sofa, { ...velho, x: 1.5, y: 0, ang: Math.PI / 2 }], pw, l).n, 0);
});
teste("Interruptores e tomadas: símbolos sobrepostos trocam de arranjo antes de puxar linha, sempre perto do ponto; as luminárias não empurram as caixas", () => {
  const R = 0.12, passo = 0.27, w = [{ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, t: 0.14 }], cx = (x, k = 1) => ({ x, y: 0.07, n: { x: 0, y: 1 }, t: { x: -1, y: 0 }, s: Array.from({ length: k }, (_, i) => ({ e: (i - (k - 1) / 2) * passo, d: R * 1.7, fio: true })) });
  const pos = (gs, o) => gs.flatMap((g, i) => g.s.map((q) => ({ i, x: g.x + g.t.x * (q.e + o[i].e) + g.n.x * (q.d + o[i].d), y: g.y + g.t.y * (q.e + o[i].e) + g.n.y * (q.d + o[i].d) })));
  const limpo = (l) => l.every((p, a) => l.every((q, b) => b <= a || p.i === q.i || Math.hypot(p.x - q.x, p.y - q.y) >= 2 * R));
  const livres = [cx(1), cx(3, 3)], a = T.tpAfastarSimbolos({ grupos: livres, paredes: w, R, passo }); assert.ok(a.grupos.every((m) => !m.e && !m.d), JSON.stringify(a));
  // porta (2 teclas) e espelho (tecla + tomada) a 0,30 m: cada um vira fila, sem linha de chamada
  const fila = (g) => ({ ...g, alt: [g.s.map((_, k) => ({ e: 0, d: R * 1.7 + k * passo, fio: !k }))] }), of = T.tpAfastarSimbolos({ grupos: [fila(cx(2, 2)), fila(cx(2.3, 2))], paredes: w, R, passo }); assert.ok(of.grupos.some((m) => m.v === 1) && of.grupos.every((m) => Math.hypot(m.e, m.d) <= passo * 0.51), JSON.stringify(of));
  for (const gs of [[cx(2), cx(2.05)], [cx(2, 2), cx(2.3)]]) {
    const o = T.tpAfastarSimbolos({ grupos: gs, paredes: w, R, passo }), p = pos(gs, o.grupos); assert.ok(limpo(p), JSON.stringify([o, p])); assert.ok(p.every((q) => q.y > 0.07 + R * 0.9)); }
  // spot no caminho: a caixa fica no lugar, por cima; o número da luz procura um lado livre
  const g1 = [cx(2)], lz = { x: 2, y: 0.3, r: 0.08 }, o = T.tpAfastarSimbolos({ grupos: g1, luzes: [lz], etiquetas: [{ c: [{ x: 2, y: 0.5 }, { x: 2, y: 0.12 }, { x: 2.3, y: 0.3 }, { x: 1.7, y: 0.3 }], hw: 0.1, hh: 0.08 }], paredes: w, R, passo }), q = pos(g1, o.grupos)[0];
  assert.ok(!o.grupos[0].e && !o.grupos[0].d, JSON.stringify(o)); const e = o.etiquetas[0] || { x: 2, y: 0.5 }; assert.ok(Math.hypot(Math.max(0, Math.abs(q.x - e.x) - 0.1), Math.max(0, Math.abs(q.y - e.y) - 0.08)) >= R, JSON.stringify([o, q]));
});
teste("Luminotécnico: distribuir num trecho ou área, cotas dos pontos e quantitativo", () => {
  const perto = (x, y) => Math.abs(x - y) < 2e-3;
  // 4,80 m com 4 peças (prancha 07, sala de jantar): 0,60 · 1,20 · 1,20 · 1,20 · 0,60
  let d = T.tpDistribuirLuz({ x: 0, y: 1 }, { x: 4.8, y: 1 }, "linha", 4);
  assert.deepStrictEqual(d.pts.map((p) => p.x), [0.6, 1.8, 3, 4.2]); assert.ok(perto(d.s, 1.2));
  // automático: nunca passa de 2,00 m; de trás para a frente e na diagonal dá as mesmas pontas
  d = T.tpDistribuirLuz({ x: 7.9, y: 0 }, { x: 0, y: 0 }); assert.ok(d.pts.length === 4 && d.s <= 2 && perto(d.pts[0].x, 7.9 - 7.9 / 8), JSON.stringify(d));
  d = T.tpDistribuirLuz({ x: 0, y: 0 }, { x: 3, y: 4 }); assert.ok(d.pts.length === 3 && perto(Math.hypot(d.pts[0].x, d.pts[0].y), 5 / 6), JSON.stringify(d));
  d = T.tpDistribuirLuz({ x: 5, y: 3 }, { x: 0, y: 0 }, "area"); assert.ok(d.pts.length === 6 && d.pts.every((p) => p.x > 0 && p.x < 5 && p.y > 0 && p.y < 3) && d.s <= 2, JSON.stringify(d));
  assert.strictEqual(T.tpDistribuirLuz({ x: 0, y: 0 }, { x: 0.02, y: 0 }).pts.length, 0);
  // cômodo 5,00 × 3,00 por dentro, malha 3 × 2: uma linha de cotas em cada direção, que somam o vão
  const h = 0.07, ps = [W(-h, -h, 5 + h, -h), W(5 + h, -h, 5 + h, 3 + h), W(5 + h, 3 + h, -h, 3 + h), W(-h, 3 + h, -h, -h)], amb = { tipo: "ambiente", id: "s", nome: "Sala", pts: ret(0, 0, 5, 3) };
  const malha = d.pts.map((p, k) => ({ tipo: "luz", tipoLuz: "spot", id: "l" + k, ...p, va: 10, cmd: "a", amb: "s", grupo: "g" }));
  let c = T.tpCotasLuz([amb, ...malha], ps); const hor = c.filter((x) => Math.abs(x.a.y - x.b.y) < 1e-6), ver = c.filter((x) => Math.abs(x.a.x - x.b.x) < 1e-6);
  assert.ok(hor.length === 4 && ver.length === 3 && c.length === 7, JSON.stringify(c));
  assert.ok(perto(hor.reduce((t, x) => t + x.d, 0), 5) && perto(ver.reduce((t, x) => t + x.d, 0), 3) && c.every((x) => perto(x.d, Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y))));
  // ponto sozinho: até a parede mais perto em cada direção
  c = T.tpCotasLuz([amb, { tipo: "luz", tipoLuz: "plafon", x: 1, y: 2, amb: "s" }], ps); assert.deepStrictEqual(c.map((x) => +x.d.toFixed(2)), [1, 1]);
  // com guarda-roupa ao lado, a cota para na frente dele (0,20 m), não na parede
  const gr = { tipo: "peca", id: "g", peca: "guarda_roupa", x: 0, y: 1.5, ang: 0 };
  c = T.tpCotasLuz([amb, gr, { tipo: "luz", tipoLuz: "spot", x: 0.8, y: 1.5, amb: "s" }], ps); assert.ok(c.some((x) => perto(x.d, 0.2)) && !c.some((x) => perto(x.d, 0.8)), JSON.stringify(c));
  // arandela na face da parede: só ao longo da parede; fita não leva cota
  const ar = T.tpEncaixarNaFace(ps, { x: 1.5, y: 0.2 }); c = T.tpCotasLuz([amb, { tipo: "luz", tipoLuz: "arandela", x: ar.x, y: ar.y, ang: ar.ang, amb: "s" }, { tipo: "luz", tipoLuz: "fita", x: 0, y: 1, x2: 3, y2: 1, amb: "s" }], ps);
  assert.ok(c.length === 1 && perto(c[0].d, 1.5), JSON.stringify(c));
  // casa girada 30°: as mesmas medidas
  const R = (p) => ({ x: p.x * Math.cos(Math.PI / 6) - p.y * 0.5, y: p.x * 0.5 + p.y * Math.cos(Math.PI / 6) });
  c = T.tpCotasLuz([{ ...amb, pts: amb.pts.map(R) }, ...malha.map((m) => ({ ...m, ...R(m) }))], ps.map((w) => ({ ...w, a: R(w.a), b: R(w.b) }))); assert.ok(c.length === 7 && perto(c.reduce((t, x) => t + x.d, 0), 8), JSON.stringify(c));
  // quantitativo: soma os pavimentos, fita em metros, caixas por teclas
  const q = T.tpQuantLuz([[amb, ...malha, { tipo: "luz", tipoLuz: "fita", x: 0, y: 0.1, x2: 4.5, y2: 0.1, va: 45, amb: "s" }, { tipo: "interruptor", x: 0, y: 1, cmd: "a,b" }], [{ tipo: "luz", tipoLuz: "spot", x: 1, y: 1, va: 10 }, { tipo: "interruptor", x: 0, y: 1, cmd: "a", paralelo: true }]]);
  assert.strictEqual(q.pontos, 7); assert.ok(q.linhas.find((l) => l.tipo === "spot").qtd === 7 && q.linhas.find((l) => l.tipo === "fita").metros === 4.5 && q.va === 115, JSON.stringify(q));
  assert.deepStrictEqual(q.interruptores.map((i) => [i.teclas, i.paralelo, i.qtd]), [[2, false, 1], [1, true, 1]]); assert.deepStrictEqual(q.ambientes.map((a) => a.nome), ["Sala", "Fora de cômodo"]);
});

teste("Luminotécnico pelas regras do escritório: cálculo base, quarto, banheiro, sala, cozinha, corredor e interruptores", () => {
  assert.strictEqual(T.tpVaIluminacao(5.9), 100); assert.strictEqual(T.tpVaIluminacao(10), 160); assert.strictEqual(T.tpVaIluminacao(20), 280);
  // cálculo base: 5,14 m → 3 peças (0,857 nas pontas, 1,713 entre); 7,90 → 4 (máximo 2,00)
  let cb = T.tpCalculoBase(5.14); assert.ok(cb.length === 3 && Math.abs(cb[0] - 5.14 / 6) < 1e-9 && Math.abs(cb[1] - cb[0] - 5.14 / 3) < 1e-9, JSON.stringify(cb));
  assert.strictEqual(T.tpCalculoBase(7.9).length, 4); assert.strictEqual(T.tpCalculoBase(1.4, 2, 2).length, 2);
  const t = 0.07, ps = (X, Y, abs) => [W(-t, -t, X + t, -t, { ab: abs[0] || [] }), W(X + t, -t, X + t, Y + t, { ab: abs[1] || [] }), W(X + t, Y + t, -t, Y + t, { ab: abs[2] || [] }), W(-t, Y + t, -t, -t, { ab: abs[3] || [] })];
  let n = 0; const letra = () => String(++n);
  // quarto 3,20 × 3,60 com mobília sugerida
  const qw = ps(3.2, 3.6, [[{ id: "p", tipo: "porta_giro", x: 0.6, larg: 0.8, alt: 2.1 }], [{ id: "j", tipo: "janela_correr", x: 1.8, larg: 1.5, alt: 1.2, peit: 1 }]]);
  const q = { tipo: "ambiente", id: "q1", nome: "Quarto", pts: ret(0, 0, 3.2, 3.6) };
  const mob = T.tpSugerirPecas(q, qw, [q]).pecas, cama = mob.find((x) => x.peca === "cama_casal"), gr = mob.find((x) => x.peca === "guarda_roupa");
  let r = T.tpLancarLuminotecnico(q, qw, [q, ...mob], letra);
  const pl = r.luzes.filter((l) => l.tipoLuz === "plafon"), sp = r.luzes.filter((l) => l.tipoLuz === "spot"), ft = r.luzes.filter((l) => l.tipoLuz === "fita");
  assert.ok(pl.length === 1 && sp.length >= 3 && ft.some((f) => f.cortineiro), JSON.stringify(r.luzes));
  // ponto central no eixo da cama
  const v = { x: -Math.sin(cama.ang), y: Math.cos(cama.ang) }; assert.ok(Math.abs((pl[0].x - cama.x) * v.x + (pl[0].y - cama.y) * v.y) < 1e-6, "no eixo da cama");
  // spots do guarda-roupa a 0,20 da frente dele (comando próprio) e um sobre cada criado (outro comando)
  const cGr = sp.filter((l) => l.grupo && l.grupo.startsWith("gr")), u = { x: Math.cos(gr.ang), y: Math.sin(gr.ang) }, Pg = T.tpPecaDims(gr).P;
  assert.ok(cGr.length >= 1 && cGr.every((l) => Math.abs((l.x - gr.x) * u.x + (l.y - gr.y) * u.y - (Pg + 0.2)) < 1e-6), JSON.stringify(cGr));
  assert.ok(new Set([pl[0].cmd, cGr[0].cmd, sp.find((l) => !l.grupo).cmd]).size === 3, "três comandos");
  // interruptores: o da porta e, na cabeceira, cada lado com o spot do seu criado e o cortineiro; a central só na porta
  const cbs = r.interruptores.filter((x) => x.cabeceira), cort = ft.find((f) => f.cortineiro).cmd, noCr = sp.filter((l) => !l.grupo); assert.ok(r.interruptores.length === 3 && cbs.length === 2 && r.interruptores.every((x) => x.paralelo), JSON.stringify(r.interruptores));
  assert.ok(noCr.length === 2 && noCr[0].cmd !== noCr[1].cmd && cbs.every((x) => { const p = [...noCr].sort((a, b) => Math.hypot(a.x - x.x, a.y - x.y) - Math.hypot(b.x - x.x, b.y - x.y))[0]; return x.cmd === p.cmd + "," + cort; }), JSON.stringify([cbs, noCr]));
  const daP = r.interruptores.find((x) => !x.cabeceira).cmd.split(","); assert.ok(daP.includes(pl[0].cmd) && daP.includes(cort) && !noCr.some((l) => daP.includes(l.cmd)), JSON.stringify(daP));
  // quarto lançado na regra antiga: atualiza uma vez (cabeceira e HDMI); o que foi mexido fica
  { const am = { ...q, regraLum: undefined }, lz = r.luzes.map((l) => (noCr.includes(l) ? { ...l, cmd: noCr[0].cmd } : l)), itv = r.interruptores.map((x) => (x.cabeceira ? { ...x, cmd: `${pl[0].cmd},${noCr[0].cmd}` } : x)), tv = { tipo: "tomada", id: "tv", x: 1.6, y: 0.1, ang: Math.PI / 2, alt: "media", itens: { t10: 2 }, amb: "q1" };
    const m = T.tpAtualizarRegras([am, ...mob, ...lz, ...itv, tv], () => "77"), cm = m.areas.filter((a) => a.cabeceira).map((a) => a.cmd).sort(), at = m.areas.find((a) => a.id === "tv"); assert.ok(m.n === 1 && cm.length === 2 && cm.includes("77," + cort) && cm.includes(noCr[0].cmd + "," + cort) && at.itens.hdmi === 1, JSON.stringify([cm, at]));
    assert.strictEqual(T.tpAtualizarRegras(m.areas, () => "78").n, 0); const mex = itv.map((x) => (x.cabeceira ? { ...x, cmd: "50" } : x)); assert.strictEqual(T.tpAtualizarRegras([am, ...mob, ...lz, ...mex], () => "77").n, 0); }
  // lavanderia e despensa: ponto de luz no teto, no máximo 2,50 m entre eles; os spots antigos são trocados uma vez
  { const lv = { tipo: "ambiente", id: "lv", nome: "Lavanderia", pts: ret(0, 0, 2.95, 2.2) }, dp = { tipo: "ambiente", id: "dp", nome: "Despensa", pts: ret(0, 0, 1.8, 1.4) }, a = T.tpLancarLuminotecnico(lv, ps(2.95, 2.2, []), [lv], letra).luzes, b = T.tpLancarLuminotecnico(dp, ps(1.8, 1.4, []), [dp], letra).luzes;
    assert.ok(a.length === 2 && b.length === 1 && [...a, ...b].every((l) => l.tipoLuz === "plafon") && a[0].cmd === a[1].cmd, JSON.stringify([a, b]));
    const v = (id, x) => ({ tipo: "luz", tipoLuz: "spot", id, grupo: "geral", x, y: 1, cmd: "5", amb: "lv", va: 10 }), m = T.tpAtualizarRegras([lv, v("a", 0.7), v("b", 2.2)], letra); assert.ok(m.n === 1 && m.areas.filter((l) => l.tipoLuz === "plafon" && l.cmd === "5").length === 2 && !m.areas.some((l) => l.tipoLuz === "spot"), JSON.stringify(m)); }
  // banheiro 1,60 × 2,40 com as peças sugeridas: no mínimo 2 spots no lavatório, 1 no vaso, 1 no box alinhado e a fita do nicho
  const bw = ps(1.6, 2.4, [[{ id: "p", tipo: "porta_giro", x: 0.5, larg: 0.7, alt: 2.1 }]]);
  const wc = { tipo: "ambiente", id: "w1", nome: "WC", pts: ret(0, 0, 1.6, 2.4) }, lou = T.tpSugerirPecas(wc, bw, [wc]).pecas;
  r = T.tpLancarLuminotecnico(wc, bw, [wc, ...lou], letra);
  assert.ok(r.luzes.filter((l) => l.grupo === "lav").length === 2 && r.luzes.filter((l) => l.grupo === "vb").length === 2 && r.luzes.some((l) => l.nicho), JSON.stringify(r.luzes));
  // o do vaso fica na reta dele (no meio entre o vaso e a parede da frente)
  const vz = lou.find((x) => x.peca === "vaso"), vl = r.luzes.find((l) => l.grupo === "vb"), vv = { x: -Math.sin(vz.ang), y: Math.cos(vz.ang) };
  assert.ok(Math.abs((vl.x - vz.x) * vv.x + (vl.y - vz.y) * vv.y) < 1e-6, JSON.stringify(vl));
  // box: o spot fica no centro da largura (lado menor) e, no comprido, alinhado com o do vaso
  for (const [bx, larg, prof, vaso, qx, qy] of [
    [{ x: 2, y: 0.65, ang: Math.PI }, 1.3, 0.9, { x: 1, y: 0, ang: Math.PI / 2 }, 1.55, 0.99],        // box no fundo, sanitários em cima: chuveiro na mesma parede, ponto do lado oposto
    [{ x: 1.55, y: 0, ang: Math.PI / 2 }, 0.9, 1.3, { x: 0.8, y: 0, ang: Math.PI / 2 }, 1.55, 0.99],  // chuveiro na parede do vaso, box fundo
    [{ x: 2, y: 0.65, ang: Math.PI }, 1.3, 0.9, null, 1.55, 0.65]]) {                                 // sem vaso: centro do box
    const bw2 = ps(2, 1.3, []), wc2 = { tipo: "ambiente", id: "w2", nome: "WC", pts: ret(0, 0, 2, 1.3) };
    const rb = T.tpLancarLuminotecnico(wc2, bw2, [wc2, { tipo: "peca", id: "b", peca: "chuveiro", ...bx, larg, prof }, ...(vaso ? [{ tipo: "peca", id: "v", peca: "vaso", ...vaso }] : [])], letra).luzes.filter((l) => l.grupo === "vb").pop();
    assert.ok(Math.abs(rb.x - qx) < 2e-3 && Math.abs(rb.y - qy) < 2e-3, JSON.stringify(rb));
  }
  // sala com sofá e rack: spot duplo no meio dos dois, nada em cima do sofá nem da TV
  const sw = ps(4, 5, [[{ id: "p", tipo: "porta_giro", x: 3.4, larg: 0.8, alt: 2.1 }]]), sala = { tipo: "ambiente", id: "s1", nome: "Sala", pts: ret(0, 0, 4, 5) };
  const ms = T.tpSugerirPecas(sala, sw, [sala]).pecas; r = T.tpLancarLuminotecnico(sala, sw, [sala, ...ms], letra);
  const du = r.luzes.find((l) => l.tipoLuz === "duplo"); assert.ok(du, JSON.stringify(r.luzes));
  for (const l of r.luzes.filter((l) => l.tipoLuz !== "fita")) for (const m of ms.filter((m) => m.peca === "sofa" || m.peca === "rack")) assert.ok(!T.tpPecaContorno(m).length || !(function dentro(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > p.y) !== (P[j].y > p.y) && p.x < (P[j].x - P[i].x) * (p.y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; })(l, T.tpPecaContorno(m)), "ponto em cima do " + m.peca);
  // corredor 1,00 × 5,00 sem mobília: uma linha no eixo, 3 spots pelo cálculo base
  const cw = ps(1, 5, [[{ id: "p1", tipo: "porta_giro", x: 0.5 + t, larg: 0.7, alt: 2.1 }]]), cor = { tipo: "ambiente", id: "c1", nome: "Circulação", pts: ret(0, 0, 1, 5) };
  r = T.tpLancarLuminotecnico(cor, cw, [cor], letra);
  assert.ok(r.luzes.length === 3 && r.luzes.every((l) => Math.abs(l.x - 0.5) < 0.03), JSON.stringify(r.luzes));
  // circulação com portas para dois quartos e um vão para a sala: o interruptor só no vão da sala
  const hw2 = [W(-t, -t, 1 + t, -t, { ab: [{ id: "v", tipo: "vao", x: 0.5 + t, larg: 0.9, alt: 2.1 }] }), W(1 + t, -t, 1 + t, 5 + t, { ab: [{ id: "q1", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }, { id: "q2", tipo: "porta_giro", x: 3.8, larg: 0.8, alt: 2.1 }] }), W(1 + t, 5 + t, -t, 5 + t), W(-t, 5 + t, -t, -t)];
  const circ = { tipo: "ambiente", id: "c2", nome: "Circulação", pts: ret(0, 0, 1, 5) };
  const viz = [circ, { tipo: "ambiente", id: "s9", nome: "Sala", pts: ret(-3, -4, 4, -0.14) }, { tipo: "ambiente", id: "q8", nome: "Quarto 1", pts: ret(1.14, 0, 4, 2.5) }, { tipo: "ambiente", id: "q9", nome: "Quarto 2", pts: ret(1.14, 2.6, 4, 5) }];
  r = T.tpLancarLuminotecnico(circ, hw2, viz, letra);
  assert.ok(r.interruptores.length === 1 && Math.abs(r.interruptores[0].y) < 0.2 && !r.interruptores[0].paralelo, JSON.stringify(r.interruptores));
  // cozinha com bancada na parede: spots só na área livre; fita embaixo do armário aéreo
  const zw = ps(3, 3, [[{ id: "p", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }]]), cz = { tipo: "ambiente", id: "z1", nome: "Cozinha", pts: ret(0, 0, 3, 3) };
  const mz = T.tpSugerirPecas(cz, zw, [cz]).pecas; r = T.tpLancarLuminotecnico(cz, zw, [cz, ...mz], letra);
  assert.ok(r.luzes.some((l) => l.tipoLuz === "fita") && r.luzes.filter((l) => l.tipoLuz === "spot").length >= 1, JSON.stringify(r.luzes));
  // cortineiro com fita em todo cômodo com janela (cozinha com duas janelas: dois)
  const jz = ps(3, 3, [[{ id: "p", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1 }], [{ id: "j1", tipo: "janela_correr", x: 1.5, larg: 1.2, alt: 1.2, peit: 1 }], [], [{ id: "j2", tipo: "maxim_ar", x: 1.5, larg: 0.6, alt: 0.6, peit: 1.5 }]]);
  assert.strictEqual(T.tpCortineiros(cz.pts, jz).length, 2); assert.strictEqual(T.tpCortineiros(cz.pts, zw).length, 0);
  r = T.tpLancarLuminotecnico(cz, jz, [cz], letra); assert.strictEqual(r.luzes.filter((l) => l.cortineiro).length, 2);
  // cômodo que já tinha luz: só completa as fitas, uma letra por tipo, nos interruptores da porta; a segunda vez não repete
  const velho = [cz, { tipo: "peca", id: "aa", peca: "armario_aereo", x: 1.5, y: 3, ang: -Math.PI / 2 }, { tipo: "luz", tipoLuz: "spot", id: "s1", x: 1.5, y: 1.5, cmd: "a", amb: "z1" }, { tipo: "interruptor", id: "i1", x: 1, y: 0, cmd: "a", amb: "z1" }];
  let nl = 0; const cf = T.tpCompletarFitas(cz, jz, velho, () => "xy"[nl++]);
  assert.ok(cf.novas.length === 3 && cf.novas.filter((l) => l.armario && l.cmd === "x").length === 1 && cf.novas.filter((l) => l.cortineiro && l.cmd === "y").length === 2 && cf.cmds.i1 === "a,x,y", JSON.stringify(cf));
  assert.strictEqual(T.tpCompletarFitas(cz, jz, [...velho, ...cf.novas], () => "z").novas.length, 0);
  // a fita do nicho do box, junto da mesma parede, não conta como cortineiro
  assert.strictEqual(T.tpCompletarFitas(cz, jz, [cz, { tipo: "luz", tipoLuz: "fita", id: "n1", x: 1.2, y: 0.06, x2: 1.8, y2: 0.06, nicho: true, cmd: "a", amb: "z1" }, { tipo: "luz", tipoLuz: "fita", id: "n2", x: 2.94, y: 1.2, x2: 2.94, y2: 1.8, nicho: true, cmd: "a", amb: "z1" }], () => "z").novas.length, 2);
  // cômodo sem porta desenhada: avisa
  assert.ok(T.tpLancarLuminotecnico(sala, ps(4, 5, []), [sala], letra).semPorta);
  const f = T.tpEncaixarNaFace(sw, { x: 2, y: 0.3 }); assert.ok(f.naParede && Math.abs(f.y) < 1e-6 && Math.abs(f.ang - Math.PI / 2) < 1e-5, JSON.stringify(f));
});

teste("NBR 9050 (6.8.2 e 6.8.6) e NBR 9077 (9.5.9.1): degraus, largura, leque/caracol e corrimão da escada", () => {
  const ok = (g) => g.esp >= 0.16 - 1e-9 && g.esp <= 0.18 + 1e-9 && g.piso >= 0.28 - 1e-9 && g.piso <= 0.32 + 1e-9 && g.piso + 2 * g.esp >= 0.63 - 1e-9 && g.piso + 2 * g.esp <= 0.65 + 1e-9;
  // 2,00 m: 11 espelhos dariam 18,2 cm; vira 12 (16,7 cm) e piso 29,7 cm
  let g = T.tpEscadaGeo({ x: 0, y: 0, altura: 2.0, largura: 0.9 });
  assert.ok(g.n === 12 && ok(g), JSON.stringify({ n: g.n, esp: g.esp, piso: g.piso }));
  // de 1,50 a 3,60 m, toda altura cai dentro da norma e sem aviso de degrau
  for (let h = 1.5; h <= 3.6; h += 0.01) { g = T.tpEscadaGeo({ x: 0, y: 0, altura: h, largura: 0.9 }); assert.ok(ok(g) && T.tpAvisosEscada(g, { largura: 0.9 }).length === 0, h + " " + JSON.stringify({ n: g.n, esp: g.esp, piso: g.piso })); }
  // caracol: o piso fica medido a 0,55 m da borda interna (pilar de 10 cm → raio 0,65 m)
  g = T.tpEscadaGeo({ x: 0, y: 0, altura: 2.8, largura: 1.2, forma: "caracol" });
  const d0 = g.degraus[0].pts, a0 = Math.atan2(d0[0].y, d0[0].x), a1 = Math.atan2(d0[6].y, d0[6].x);
  assert.ok(Math.abs(Math.abs(a1 - a0) * 0.65 - g.piso) < 1e-9, JSON.stringify({ arco: Math.abs(a1 - a0) * 0.65, piso: g.piso }));
  // NBR 9077, 9.5.9.1: largura mínima 0,80 m, leque/caracol até 3,70 m, corrimão em um lado (dois a partir de 1,20 m)
  const av = (x) => T.tpAvisosEscada(T.tpEscadaGeo({ x: 0, y: 0, altura: 2.8, largura: 0.9, ...x }), { altura: 2.8, largura: 0.9, ...x });
  assert.ok(av({ largura: 0.75 }).some((x) => /0,80 m/.test(x)));
  assert.ok(av({ forma: "caracol", altura: 3.8 }).some((x) => /3,70 m/.test(x)) && !av({ forma: "caracol", altura: 3.6 }).some((x) => /3,70 m/.test(x)));
  assert.ok(av({ forma: "reta", altura: 3.8 }).every((x) => !/3,70 m/.test(x)));
  assert.ok(av({ corrimao: "nenhum" }).some((x) => /pelo menos um lado/.test(x)) && av({ corrimao: "dir" }).length === 0);
  assert.ok(av({ corrimao: "dir", largura: 1.2 }).some((x) => /dois lados/.test(x)) && av({ largura: 1.2 }).length === 0);
  // aviso de Blondel quando o desenho foge (escada baixa demais)
  g = T.tpEscadaGeo({ x: 0, y: 0, altura: 0.3, largura: 0.9 });
  assert.ok(T.tpAvisosEscada(g, { largura: 0.9 }).some((x) => /63 a 65/.test(x)));
});

teste("NBR 15575-4: ventilação efetiva e vidros dos APP (salas e dormitórios)", () => {
  const jan = (larg, alt) => ({ id: "j" + larg, tipo: "janela_correr", x: 2, larg, alt, peit: 1 });
  const casa = (ab) => [W(0, 0, 4, 0), W(4, 0, 4, 4), W(4, 4, 0, 4), W(0, 4, 0, 0, { ab: [ab] })];
  const dorm = { tipo: "ambiente", nome: "Dormitório 1", pts: ret(0.07, 0.07, 3.93, 3.93) }; // 14,9 m²
  // janela 1,5 × 1,2 = 1,8 m² de vão: ventilação 45% = 0,81 m² (5,4% do piso) e vidro 12%
  let r = T.tpDesempenhoAPP(dorm, casa(jan(1.5, 1.2)), { zona: "1-4" });
  assert.ok(Math.abs(r.Av - 0.81) < 1e-9 && !r.ventOk && r.vidroOk && r.pvMin === 7, JSON.stringify(r));
  // janela 2,0 × 1,5 = 3 m²: ventilação 1,35 m² (9,1%) ok; vidro 20,1% passa de 20%
  r = T.tpDesempenhoAPP(dorm, casa(jan(2.0, 1.5)), { zona: "1-4" });
  assert.ok(r.ventOk && !r.vidroOk, JSON.stringify(r));
  // a mesma janela única virada para o sul pode ter até 30% de vidro (latitude abaixo de −15°)
  r = T.tpDesempenhoAPP(dorm, casa(jan(2.0, 1.5)), { zona: "1-4", norte: 90 }); // parede x = 0 olha para o sul
  assert.ok(r.sulUnica && r.vidroOk, JSON.stringify(r));
  // sem zona informada não julga a ventilação; WC não é APP
  assert.strictEqual(T.tpDesempenhoAPP(dorm, casa(jan(1.5, 1.2)), {}).ventOk, null);
  assert.strictEqual(T.tpDesempenhoAPP({ ...dorm, nome: "WC" }, casa(jan(1.5, 1.2)), {}), null);
});
teste("NBR 15575-1: pé-direito mínimo de 2,50 m (2,30 m em banheiro, hall e despensa), da laje ao piso", () => {
  const laje = (cota) => ({ tipo: "laje", pts: ret(0, 0, 8, 4), esp: 0.1, cota });
  const dorm = { tipo: "ambiente", nome: "Dormitório 1", pts: ret(0.07, 0.07, 3.93, 3.93) };
  const wc = { tipo: "ambiente", nome: "WC", pts: ret(4.07, 0.07, 7.93, 3.93) };
  let r = T.tpPeDireito(dorm, [dorm, laje(2.5)]);          // 2,50 − 5 cm de contrapiso = 2,45
  assert.ok(r && !r.ok && r.min === 2.5 && Math.abs(r.pd - 2.45) < 1e-9, JSON.stringify(r));
  r = T.tpPeDireito(dorm, [dorm, laje(2.8)]); assert.ok(r.ok, JSON.stringify(r));
  r = T.tpPeDireito(wc, [wc, laje(2.4)]); assert.ok(r.ok && r.min === 2.3, JSON.stringify(r));
  assert.strictEqual(T.tpPeDireito(dorm, [dorm]), null); // sem laje: não verifica
});
teste("NBR 16655-3: rumo das fachadas pelo norte e carga térmica do ambiente", () => {
  // norte para o topo da planta (y cresce para baixo): normal (−1, 0) é oeste; norte a 90° (para a direita): a mesma normal é sul
  assert.strictEqual(T.tpRumo(-1, 0, 0), "O"); assert.strictEqual(T.tpRumo(0, -1, 0), "N"); assert.strictEqual(T.tpRumo(1, 1, 0), "SE");
  assert.strictEqual(T.tpRumo(-1, 0, 90), "S");
  const jan = (x) => ({ id: "j1", tipo: "janela_correr", x, larg: 1.2, alt: 1.2, peit: 1 });
  const casa1 = (comJanela) => [W(0, 0, 4, 0), W(4, 0, 4, 4), W(4, 4, 0, 4), W(0, 4, 0, 0, comJanela ? { ab: [jan(2)] } : {})];
  const dorm = { tipo: "ambiente", nome: "Dormitório 1", pts: ret(0.07, 0.07, 3.93, 3.93) };
  const r = T.tpCargaAr(dorm, [dorm], casa1(true), { norte: 0 });
  // 4 paredes externas (N, L, S, O) + vidro a oeste + teto + infiltração + 2 pessoas
  assert.ok(r.itens.some((x) => x.tipo === "vidro" && x.rumo === "O" && Math.abs(x.area - 1.44) < 1e-6), JSON.stringify(r.itens));
  assert.strictEqual(r.itens.filter((x) => x.tipo === "parede").length, 4);
  assert.strictEqual(r.pessoas, 2);
  assert.ok(r.btu > 9000 && r.btu < 22000 && T.TP_AR.aparelhos.includes(r.aparelho), `${r.btu} → ${r.aparelho}`);
  // a mesma janela virada para o norte esquenta menos que para o oeste (Tabelas 8 e 9)
  const rN = T.tpCargaAr(dorm, [dorm], casa1(true), { norte: 270 }); // a parede x = 0 passa a olhar para o norte
  assert.strictEqual(rN.itens.find((x) => x.tipo === "vidro").rumo, "N");
  assert.ok(rN.btu < r.btu);
  // com pavimento de cima com ar, o teto não entra
  assert.ok(T.tpCargaAr(dorm, [dorm], casa1(true), { norte: 0, acima: "ar" }).btu < r.btu);
});
teste("NBR 16655-3: parede com outro ambiente com ar não conta; com ambiente sem ar, conta como interna", () => {
  const ps = [W(0, 0, 8, 0), W(8, 0, 8, 4), W(8, 4, 0, 4), W(0, 4, 0, 0), W(4, 0, 4, 4)];
  const d1 = { tipo: "ambiente", nome: "Dormitório 1", pts: ret(0.07, 0.07, 3.93, 3.93) };
  const d2 = { tipo: "ambiente", nome: "Dormitório 2", pts: ret(4.07, 0.07, 7.93, 3.93) };
  const wc = { tipo: "ambiente", nome: "WC", pts: ret(4.07, 0.07, 7.93, 3.93) };
  assert.ok(!T.tpCargaAr(d1, [d1, d2], ps, { norte: 0 }).itens.some((x) => x.tipo === "interna"));
  const r = T.tpCargaAr(d1, [d1, wc], ps, { norte: 0 });
  const it = r.itens.find((x) => x.tipo === "interna");
  assert.ok(it && Math.abs(it.area - 3.86 * 2.8) < 0.2, JSON.stringify(it));
  assert.ok(!T.tpAmbienteComAr(wc) && T.tpAmbienteComAr(d1) && !T.tpAmbienteComAr({ ...d1, ar: false }));
});

teste("Área construída é a área coberta: o lote fechado por muros não vira área construída", () => {
  const c = T.tpDesenhoParaObra([...casa, ...muros], [{ tipo: "laje", pts: ret(0, 0, 6, 4), esp: 0.1, cota: 2.8 }]);
  assert.strictEqual(c.projeto.arquitetura.areaConstruida, 24);
  assert.strictEqual(c.projeto.terreo.area, 24);
  // os muros do lote (fora da cobertura) vão para o Muro de divisa, não para as paredes da casa
  assert.deepStrictEqual(c.projeto.externa.muroDivisa, { comprimento: 60, altura: 2.2 });
  assert.strictEqual(c.projeto.arquitetura.m2ParedesTotal, 56);   // 20 m × 2,8
  assert.strictEqual(c.projeto.arquitetura.m2ParedesExternas, 56); // a casa tem só paredes de fora
});

teste("Sem laje nem telhado no desenho: área construída zero, com aviso (nada de pegada das paredes)", () => {
  const c = T.tpDesenhoParaObra([...casa, ...muros], []);
  assert.strictEqual(c.projeto.arquitetura.areaConstruida, 0);
  assert.ok(/desenhe a cobertura/.test(c.linhas.find(([k]) => k === "Área construída")[1]));
});

teste("O desenho manda: pavimento de cima, laje, telhado, gabarito e piso externo antigos saem da obra", () => {
  const ant = { tipologia: "Sobrado", pav1: { area: 218.33 }, terreo: { area: 298.46, areaLoje: 225.93, perimetroLoje: 179.13, tipoLoje: "Treliça" },
    arquitetura: { areaConstruida: 516.79, gabarito: 102.96 }, cobertura: [{ tipo: "x" }], externa: { pavimentacao: 40, outro: 1 }, padrao: "Alto", origemDesenho: { projetoId: "p" } };
  const conv = T.tpDesenhoParaObraPavs([{ paredes: casa, areas: [{ tipo: "telhado", pts: ret(-0.5, -0.5, 6.5, 4.5), cota: 2.8, cotaManual: true, lados: [{ inclina: false }, { inclina: false }, { inclina: false }, { inclina: false }] }] }]);
  const r = T.tpMesclarProjetoObra(ant, conv, "p", { tipologia: "Sobrado" });
  assert.strictEqual(r.tipologia, "Térrea");          // o desenho tem um pavimento só
  assert.strictEqual(r.pav1, undefined);
  assert.strictEqual(r.arquitetura.areaConstruida, 35); // 7 × 5 (telhado com beiral desenhado)
  assert.strictEqual(r.arquitetura.gabarito > 0, true);
  assert.deepStrictEqual([r.terreo.areaLoje, r.terreo.perimetroLoje], [0, 0]);
  assert.strictEqual(r.externa.pavimentacao, 0); assert.strictEqual(r.externa.outro, 1);
  assert.strictEqual(r.padrao, "Alto");               // o que não é do desenho fica
  assert.strictEqual(r.cobertura.length, 1);
});

teste("Reforma: nos blocos só o novo; Construção existente com o demolido e a esquadria nova em parede existente", () => {
  const pav = { paredes: [
      W(0, 0, 6, 0, { fase: "existente", ab: [{ id: "jn", tipo: "janela_correr", x: 3, larg: 1.2, alt: 1, peit: 1.1, fase: "nova" }] }),
      W(6, 0, 6, 4, { fase: "existente", demolir: true, ab: [{ id: "pd", tipo: "porta_giro", x: 2, larg: 0.8, alt: 2.1, peit: 0, fase: "existente" }] }),
      W(6, 4, 0, 4, { fase: "existente" }), W(0, 4, 0, 0, { fase: "existente" }),
      W(6, 0, 10, 0, { fase: "nova" }), W(10, 0, 10, 4, { fase: "nova" }), W(10, 4, 6, 4, { fase: "nova" })],
    areas: [{ tipo: "laje", fase: "existente", pts: ret(0, 0, 6, 4), cota: 2.8 }, { tipo: "laje", fase: "nova", pts: ret(6, 0, 10, 4), cota: 2.8 },
      { tipo: "contrapiso", fase: "existente", demolir: true, pts: ret(0, 0, 2, 2) }] };
  const novo = T.tpSoNova(pav);
  assert.strictEqual(novo.paredes.length, 3); assert.deepStrictEqual(novo.areas.map((a) => a.fase), ["nova"]);
  const c = T.tpDesenhoParaObra(novo.paredes, novo.areas);
  assert.strictEqual(c.projeto.arquitetura.areaConstruida, 16); // só a ampliação 4 × 4
  const mx = T.tpMatrizReforma([pav]);
  assert.deepStrictEqual(mx, { alvenaria: { remover: 9.52, executar: 0 }, esquadria: { remover: 1, executar: 1 }, contrapiso: { remover: 4, executar: 0 } });
  // na obra: as linhas medidas entram; piso e banheiro do "Levar" saem na primeira vez; o resto da matriz fica
  const ant = { existente: { alvenaria: { remover: 55.43, executar: 129.7 }, piso: { executar: 150.44 }, banheiro: { executar: 3 }, pintura: { executar: 80 } }, origemDesenho: { projetoId: "p" } };
  const r = T.tpMesclarProjetoObra(ant, { ...c, projeto: { ...c.projeto, existente: mx } }, "p", null);
  assert.deepStrictEqual(r.existente.alvenaria, { remover: 9.52, executar: 0 });
  assert.deepStrictEqual([r.existente.piso.executar, r.existente.banheiro.executar, r.existente.pintura.executar], [0, 0, 80]);
  assert.strictEqual(r.origemDesenho.reforma, true);
  // depois de assumir, o banheiro digitado à mão fica
  const r2 = T.tpMesclarProjetoObra({ ...r, existente: { ...r.existente, banheiro: { executar: 1 } } }, { ...c, projeto: { ...c.projeto, existente: mx } }, "p", null);
  assert.strictEqual(r2.existente.banheiro.executar, 1);
  // mudou só a demolição: a assinatura muda (a obra é atualizada)
  assert.notStrictEqual(T.tpAssinaturaDesenho(r), T.tpAssinaturaDesenho({ ...r, existente: { ...r.existente, alvenaria: { remover: 1, executar: 0 } } }));
});

teste("Memorial da reforma (portal): demolição e construção nova, serviço por serviço, pelas fases", () => {
  const pav = { paredes: [
      W(0, 0, 6, 0, { fase: "existente", ab: [{ id: "jn", tipo: "janela_correr", x: 3, larg: 1.2, alt: 1, peit: 1.1, fase: "nova", mat: "aluminio" }, { id: "pv", tipo: "porta_giro", x: 1, larg: 0.8, alt: 2.1, peit: 0, fase: "existente", demolir: true }] }),
      W(6, 0, 6, 4, { fase: "existente", demolir: true, t: 0.15, ab: [{ id: "pd", tipo: "porta_giro", x: 2, larg: 0.8, alt: 2.1, peit: 0, fase: "existente" }] }),
      W(6, 4, 0, 4, { fase: "existente" }), W(0, 4, 0, 0, { fase: "existente" }),
      W(6, 0, 10, 0, { fase: "nova" }), W(10, 0, 10, 4, { fase: "nova" }), W(10, 4, 6, 4, { fase: "nova" })],
    areas: [{ tipo: "laje", fase: "existente", pts: ret(0, 0, 6, 4), cota: 2.8, esp: 0.1 },
      { tipo: "telhado", fase: "nova", telha: "Telha Metálica Simples", pts: ret(6, 0, 10, 4), cota: 2.8, cotaManual: true, lados: [{ inclina: true, pct: 10 }, { inclina: false }, { inclina: false }, { inclina: false }] },
      { tipo: "contrapiso", fase: "existente", demolir: true, acabamento: "Porcelanato 80x80 cm", pts: ret(0, 0, 2, 2) },
      { tipo: "contrapiso", fase: "nova", esp: 0.05, acabamento: "Porcelanato 80x80 cm", pts: ret(6, 0, 10, 4) }] };
  const m = T.tpMemorialReforma([pav]);
  const d = Object.fromEntries(m.demolicao.map((l) => [l.servico, l.qtd]));
  assert.strictEqual(d["Demolição de parede de alvenaria (15 cm)"], 9.52);
  assert.strictEqual(d["Retirada de porta de giro de madeira 0,80 × 2,10 m"], 2); // a da parede demolida e a da parede que fica
  assert.strictEqual(d["Demolição de contrapiso e piso porcelanato 80x80 cm"], 4);
  assert.ok(d["Retirada de entulho em caçamba"] > 0);
  const c = Object.fromEntries(m.construcao.map((l) => [l.servico, l.qtd]));
  assert.strictEqual(c["Alvenaria de vedação (14 cm)"], 33.6);       // 12 m × 2,8
  assert.strictEqual(c["Alvenaria do oitão, até o telhado (14 cm)"], 3.2); // telhado de uma água, 4 m a 10%: 0,4 × 4 + 2 × 0,8
  assert.strictEqual(c["Chapisco e reboco das paredes novas"], 73.6); // (33,6 + 3,2) × 2
  assert.strictEqual(c["Abertura de vão em parede existente"], 1);    // a janela nova na parede que fica
  assert.strictEqual(c["Fornecimento e instalação de janela de correr de alumínio 1,20 × 1,00 m"], 1);
  assert.strictEqual(c["Fechamento de vão em parede existente"], 1.68); // a porta retirada da parede que fica
  assert.strictEqual(c["Contrapiso de 5 cm e piso porcelanato 80x80 cm"], 16);
  assert.ok(c["Telhado em telha metálica simples, inclinação 10%"] > 16); // área real (com a inclinação)
  assert.ok(/3 trechos, 12,00 m, altura média 2,80 m/.test(m.construcao.find((l) => l.servico.startsWith("Alvenaria")).memorial));
  assert.deepStrictEqual(m.resumo, { areaExistente: 24, areaNova: 16, areaDemolida: 0 });
});

teste("Reforma: cômodo se mede por todas as paredes; só entra na lista o cômodo em que se mexe", () => {
  // casa 10 × 6 existente: banheiro (0–4) troca o piso, gourmet (4–10 × 0–3) ganha parede e porta, dormitório não muda.
  // Como no Revit, os três ambientes vêm na fase nova.
  const ex = { fase: "existente", t: 0.15 };
  const paredes = [W(0, 0, 10, 0, ex), W(10, 0, 10, 6, ex), W(10, 6, 0, 6, ex), W(0, 6, 0, 0, ex), W(4, 0, 4, 6, ex),
    W(4, 3, 10, 3, { fase: "nova", t: 0.15, ab: [{ id: "p", tipo: "porta_giro", x: 1.5, larg: 0.8, alt: 2.1, peit: 0, fase: "nova", mat: "madeira" }] })];
  const amb = (id, nome, x0, y0, x1, y1) => ({ tipo: "ambiente", id, nome, fase: "nova", ponto: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, pts: ret(x0 + 0.075, y0 + 0.075, x1 - 0.075, y1 - 0.075) });
  const areas = [{ tipo: "laje", fase: "existente", pts: ret(0, 0, 10, 6), cota: 2.8, esp: 0.1 }, amb("b", "Banheiro", 0, 0, 4, 6),
    { tipo: "contrapiso", fase: "nova", acabamento: "Porcelanato", pts: ret(0.075, 0.075, 3.925, 5.925) }, amb("g", "Área gourmet", 4, 0, 10, 3), amb("d", "Dormitório", 4, 3, 10, 6)];
  const m = T.tpMemorialReforma([{ paredes, areas }]), por = Object.fromEntries(m.comodos.map((c) => [c.nome, c]));
  assert.deepStrictEqual(por["Banheiro"].servicos, ["piso novo (Porcelanato)"]);
  assert.strictEqual(por["Banheiro"].rodapeM, 19.4); // 2 × (3,85 + 5,85): as quatro paredes, todas existentes
  assert.deepStrictEqual(por["Área gourmet"].servicos, ["parede nova", "porta nova"]);
  assert.deepStrictEqual(m.casa, { pavimentos: 1, peDireito: 2.8 });
  // sem a parede nova, o dormitório não tem serviço: fica fora da lista mesmo na fase nova
  const sem = T.tpMemorialReforma([{ paredes: paredes.slice(0, 5), areas: [areas[0], areas[1], areas[2], amb("d", "Dormitório", 4, 0, 10, 6)] }]).comodos;
  assert.deepStrictEqual(sem.map((c) => [c.nome, c.reforma]), [["Banheiro", true], ["Dormitório", false]]);
  // orçamento: o banheiro refeito (piso novo) mede as paredes existentes também;
  // o gourmet, que só ganhou uma parede, continua pela parede nova
  const pav = { paredes, areas }, novo = T.tpSoNova(pav);
  const des = (extra) => Object.fromEntries(T.tpDesenhoParaObraPavs([{ ...novo, cobertura: [ret(0, 0, 10, 6)], ...extra }]).projeto.ambientesDesenho.map((a) => [a.nome, a.paredeM]));
  assert.strictEqual(des({})["Banheiro"], 0);
  const r = des({ paredesRef: paredes, refeitos: new Set(["b"]) });
  assert.strictEqual(r["Banheiro"], 19.4); assert.strictEqual(r["Área gourmet"], des({})["Área gourmet"]); assert.ok(r["Área gourmet"] > 5 && r["Área gourmet"] < 6.1);
  // obra nova: sem referência, nada muda
  assert.deepStrictEqual(T.tpDesenhoParaObraPavs([pav]).projeto.ambientesDesenho, T.tpDesenhoParaObraPavs([{ ...pav, paredesRef: [] }]).projeto.ambientesDesenho);
  // ambiente novo desenhado no Projetar, sem piso à parte, ao lado de um existente: piso novo
  const nat = T.tpMemorialReforma([{ paredes: paredes.slice(0, 5), areas: [areas[0], areas[1], { ...amb("d", "Dormitório", 4, 0, 10, 6), fase: "existente" }] }]).comodos;
  assert.deepStrictEqual(nat.map((c) => [c.nome, c.reforma, c.pisoM2 > 0]), [["Banheiro", true, true], ["Dormitório", false, false]]);
});

teste("Reforma: área coberta conta uma vez (telhado sobre laje) e áreas repetidas saem do desenho", () => {
  const tel = (fase, x0, y0, x1, y1, extra) => ({ tipo: "telhado", fase, telha: "Telha Metálica Simples", pts: ret(x0, y0, x1, y1), cota: 3, lados: [{ inclina: true, pct: 10 }, { inclina: false }, { inclina: false }, { inclina: false }], ...extra });
  const laje = (fase, x0, y0, x1, y1, extra) => ({ tipo: "laje", fase, pts: ret(x0, y0, x1, y1), cota: 2.8, esp: 0.1, ...extra });
  const res = (areas) => T.tpMemorialReforma([{ paredes: [], areas }]).resumo;
  // casa 10 × 10 com laje e telhado por cima: 100 m², não 200
  const casa = [laje("existente", 0, 0, 10, 10), tel("existente", 0, 0, 10, 10)];
  assert.deepStrictEqual(res(casa), { areaExistente: 100, areaNova: 0, areaDemolida: 0 });
  // telhado velho trocado por um novo no mesmo lugar não é ampliação nem área demolida
  assert.deepStrictEqual(res([laje("existente", 0, 0, 10, 10), tel("existente", 0, 0, 10, 10, { demolir: true }), tel("nova", 0, 0, 10, 10)]), { areaExistente: 100, areaNova: 0, areaDemolida: 0 });
  // varanda demolida (2 × 10) e ampliação (5 × 4) com laje e telhado
  assert.deepStrictEqual(res([...casa, tel("existente", -2, 0, 0, 10, { demolir: true }), laje("nova", 10, 0, 15, 4), tel("nova", 10, 0, 15, 4)]), { areaExistente: 100, areaNova: 20, areaDemolida: 20 });
  // o erro antigo gravava as escondidas em dobro a cada abertura: a limpeza deixa uma de cada
  const amb = { tipo: "ambiente", id: "a1", nome: "Sala", ponto: { x: 1, y: 1 }, pts: ret(0, 0, 4, 4) };
  const base = [...casa, amb], oito = Array.from({ length: 8 }, () => base.map((a) => ({ ...a }))).flat();
  oito[11] = { ...oito[11], pts: ret(0, 0, 4, 5) }; // cópia do ambiente refeita com outro contorno
  assert.deepStrictEqual(T.tpSemRepetidas(oito.map((a, i) => (a.tipo === "laje" ? { ...a, id: "l" + i } : a))).map((a) => a.tipo), ["laje", "telhado", "ambiente"]);
  assert.strictEqual(T.tpSemRepetidas(base), base); // nada repetido: a mesma lista
  assert.strictEqual(T.tpSemRepetidas([laje("existente", 0, 0, 10, 10), laje("existente", 0, 0, 10, 10, { cota: 5.8 })]).length, 2); // outra altura é outra laje
});

teste("Tabela de ambientes: área total = ambientes + paredes que os limitam (o muro afastado não entra)", () => {
  // caixa 4 × 3 pelo eixo, paredes de 14 cm; ambiente pela face de dentro (3,86 × 2,86)
  const ps = [W(0, 0, 4, 0), W(4, 0, 4, 3), W(4, 3, 0, 3), W(0, 3, 0, 0), W(-3, -3, 7, -3, { h: 2 })];
  const amb = [{ tipo: "ambiente", pts: ret(0.07, 0.07, 3.93, 2.93) }];
  const total = T.tpAreaBruta(ps, amb);
  assert.ok(Math.abs(total - 4.14 * 3.14) < 1e-6, total);  // pela face de fora
  assert.strictEqual(T.tpAreaBruta(ps, []), 0);
});

teste("Tabelas do desenho: paredes por espessura, muro, laje e forro, contrapiso interno e calçada, telhado", () => {
  const areas = [{ tipo: "laje", pts: ret(0, 0, 6, 4), esp: 0.1, cota: 2.8 },
    { tipo: "contrapiso", pts: ret(0.07, 0.07, 5.93, 3.93), esp: 0.05, acabamento: "Porcelanato 80x80 cm" },
    { tipo: "contrapiso", pts: ret(-1, 4.2, 7, 5.2), esp: 0.08, acab: "pedra" },
    { tipo: "telhado", pts: ret(6, 0, 7, 4), cota: 2.8, cotaManual: true, telha: "Telha Metálica Simples", lados: [{ inclina: true, pct: 10 }, { inclina: false }, { inclina: false }, { inclina: false }] }];
  const T = T_.tpTabelasDesenho([...casa, W(3, 0, 3, 4, { t: 0.1 }), ...muros], areas);
  assert.deepStrictEqual(T.paredes.map((g) => [g.t, g.idx.length]), [[10, 1], [14, 4]]);
  assert.deepStrictEqual([T.muros.idx.length, T.muros.L, T.muros.altura], [4, 60, 2.2]);
  assert.strictEqual(T.lajes[0].area, 24); assert.strictEqual(T.forro.laje, 24); assert.strictEqual(T.forro.semLaje, 4); // o telhado sem laje
  assert.deepStrictEqual([T.cpInterno.length, T.cpExterno.length, T.cpExterno[0].acab], [1, 1, "Pedra"]);
  assert.strictEqual(T.telhados[0].telha, "Metálica simples");
  assert.strictEqual(T.coberta, 28);
});

teste("Ambiente repetido (o mesmo cômodo duas vezes, como o Wc Loc. em cima da Locação) não conta na área nem no orçamento", () => {
  const loc = { tipo: "ambiente", nome: "Locação", pts: ret(0.07, 0.07, 3.93, 2.93) };
  const wc = { tipo: "ambiente", nome: "Wc Loc.", pts: ret(0.07, 0.07, 3.93, 2.93) };
  const areas = [{ tipo: "laje", pts: ret(0, 0, 4, 3), cota: 2.8 }, loc, wc];
  const rep = T.tpAmbientesRepetidos(areas);
  assert.deepStrictEqual([...rep.entries()], [[2, 1]]);
  assert.strictEqual(T.tpAmbientesValidos(areas).length, 2);
  const ps = [W(0, 0, 4, 0), W(4, 0, 4, 3), W(4, 3, 0, 3), W(0, 3, 0, 0)];
  const util = 3.86 * 2.86, total = T.tpAreaBruta(ps, areas);
  assert.ok(Math.abs(total - 4.14 * 3.14) < 1e-6 && total > util);
  // no orçamento: um cômodo só no piso por ambiente
  const c = T.tpDesenhoParaObra(ps, areas);
  assert.strictEqual((c.projeto.ambientesDesenho || []).length, 1);
});

teste("Ambiente inserido: o piso vai por ambiente e o contrapiso interno acompanha a mesma área (só os cobertos)", () => {
  const ps = [W(0, 0, 4, 0), W(4, 0, 4, 3), W(4, 3, 0, 3), W(0, 3, 0, 0)];
  const sala = { tipo: "ambiente", nome: "Sala", pts: ret(0.07, 0.07, 3.93, 2.93) };
  const quintal = { tipo: "ambiente", nome: "Quintal", pts: ret(5, 0, 8, 3) }; // fora da laje
  const c = T.tpDesenhoParaObra(ps, [{ tipo: "laje", pts: ret(0, 0, 4, 3), cota: 2.8 }, sala, quintal]);
  assert.strictEqual(c.projeto.terreo.areaContrapiso, 11.04);       // 3,86 × 2,86 — só a Sala, sob a laje
  assert.strictEqual(c.projeto.terreo.area, 12);                    // área construída (coberta) continua
  // sem cobertura desenhada: todos os ambientes
  assert.strictEqual(T.tpDesenhoParaObra(ps, [sala]).projeto.terreo.areaContrapiso, 11.04);
});

teste("Contrapiso dos ambientes: cada ambiente leva o seu (3D e quantitativo); o desenhado vale onde já existe", () => {
  const sala = { tipo: "ambiente", nome: "Sala", pts: ret(0, 0, 4, 3) }, quarto = { tipo: "ambiente", nome: "Quarto", pts: ret(5, 0, 8, 3), cpEsp: 0.08 };
  let c = T.tpContrapisosAmbientes([sala, quarto]);
  assert.deepStrictEqual(c.map((x) => [x.nome, x.area, x.esp]), [["Sala", 12, 0.05], ["Quarto", 9, 0.08]]);
  assert.ok(Math.abs(c[1].vol - 0.72) < 1e-9);
  // contrapiso já desenhado (IFC) debaixo da Sala: não duplica
  c = T.tpContrapisosAmbientes([{ tipo: "contrapiso", pts: ret(0, 0, 4, 3) }, sala, quarto]);
  assert.deepStrictEqual(c.map((x) => x.nome), ["Quarto"]);
  // desligado no ambiente, ambiente aberto e ambiente repetido não entram
  assert.strictEqual(T.tpContrapisosAmbientes([{ ...sala, semContrapiso: true }, { ...quarto, aberto: true }]).length, 0);
  assert.strictEqual(T.tpContrapisosAmbientes([sala, { ...sala, nome: "Wc" }]).length, 1);
  // tabelas e orçamento contam a mesma coisa, sem somar duas vezes
  const ps = [W(0, 0, 4, 0), W(4, 0, 4, 3), W(4, 3, 0, 3), W(0, 3, 0, 0)];
  assert.strictEqual(T.tpTabelasDesenho(ps, [sala, quarto], null).cpAmbientes.length, 2);
  assert.strictEqual(T.tpDesenhoParaObra(ps, [sala, { ...sala, nome: "Wc" }]).projeto.terreo.areaContrapiso, 12);
});

teste("Parede que chegou na outra é unida (como no 3D): distância zero e o cômodo fecha (Casa POP)", () => {
  const sala = (yFim) => [W(0, 0, 4, 0), W(4, 0, 4, 3), W(4, 3, 0, 3), W(0, 3, 0, yFim)];
  // ponta parada na face da parede de baixo (ou quase): unida no cruzamento dos eixos
  assert.deepStrictEqual(T.tpParedesUnidas(sala(0.07))[3].b, { x: 0, y: 0 });
  assert.deepStrictEqual(T.tpParedesUnidas(sala(0.15))[3].b, { x: 0, y: 0 });
  assert.ok(!T.tpDetectarAmbiente(sala(0.15), { x: 2, y: 1.5 }).aberto);
  assert.deepStrictEqual(T.tpDetectarAmbiente(sala(0.15), { x: 2, y: 1.5 }).pts, [{ x: 0.07, y: 0.07 }, { x: 3.93, y: 0.07 }, { x: 3.93, y: 2.93 }, { x: 0.07, y: 2.93 }]);
  // ponta que não chegou na outra parede (fica um vão visível no 3D) continua aberta
  assert.ok(T.tpDetectarAmbiente(sala(0.3), { x: 2, y: 1.5 }).aberto);
  assert.ok(T.tpDetectarAmbiente(sala(1.0), { x: 2, y: 1.5 }).aberto);
  // caso real: parede esquerda parou em -1,80 e a de cima (eixo -1,95) começa na face (0,19)
  const pop = [W(0.12, 5, 5, 5), W(5, 5, 5, 2), W(5, 2, 1.86, 2), W(1.86, 2, 1.86, -5.09), W(1.86, -5.09, 5, -5.09), W(5, -5.09, 5, 2), W(0.12, 5, 0.12, -1.8), W(1.93, -0.61, 5, -0.61), W(4.93, -1.95, 0.19, -1.95), W(2.86, -0.61, 2.86, -1.87)];
  const un = T.tpParedesUnidas(pop);
  assert.deepStrictEqual([un[6].b, un[8].b], [{ x: 0.12, y: -1.95 }, { x: 0.12, y: -1.95 }]); // as duas no mesmo canto
  const r = T.tpDetectarAmbiente(pop, { x: 1, y: 0 }, [{ a: { x: 1.79, y: 2.07 }, b: { x: 0.19, y: 2.075 } }]);
  assert.deepStrictEqual(r.pts, [{ x: 0.19, y: -1.88 }, { x: 1.79, y: -1.88 }, { x: 1.79, y: 2.07 }, { x: 0.19, y: 2.07 }]);
  assert.strictEqual(T.tpPegadaConstruida(pop).length, 1);
});

teste("Cota presa nas paredes: mexeu a parede, a cota vai junto e a medida se refaz; fica reta", () => {
  const ps = [W(0, 0, 0, 3), W(4, 0, 4, 3, { ab: [{ id: "j1", tipo: "janela", x: 1.5, larg: 1, alt: 1.2, peit: 1 }] })];
  // cota da face de dentro da parede da esquerda (x=0,07) à face da direita (x=3,93), a 1 m
  let ars = [{ tipo: "cota", pts: [{ x: 0.07, y: 0.5 }, { x: 3.93, y: 0.5 }], off: 0.5, ang: 0 }];
  let r = T.tpAtualizarCotasLivres(ars, ps);
  assert.ok(r.ps[0].id && r.ps[1].id, "paredes ganham id");
  assert.strictEqual(r.ars[0].ref.length, 2); assert.strictEqual(r.ars[0].ref[1].face, 1);
  assert.strictEqual(T.tpAtualizarCotasLivres(r.ars, r.ps).ars, r.ars, "parado: nada muda");
  // a parede da direita anda 50 cm para a direita (e engorda para 20 cm): a ponta fica na face
  const ps2 = r.ps.map((w, i) => (i === 1 ? { ...w, a: { x: 4.5, y: 0 }, b: { x: 4.5, y: 3 }, t: 0.2 } : w));
  const r2 = T.tpAtualizarCotasLivres(r.ars, ps2);
  assert.deepStrictEqual(r2.ars[0].pts.map((q) => [+q.x.toFixed(3), +q.y.toFixed(3)]), [[0.07, 0.5], [4.4, 0.5]]);
  assert.ok(Math.abs(T.tpMedidaCota(r2.ars[0]) - 4.33) < 1e-9);
  // cota na beirada da janela: a janela anda 40 cm, a ponta vai junto
  ars = [{ tipo: "cota", pts: [{ x: 0.07, y: 1 }, { x: 3.93, y: 2 }], off: 0.3, ang: Math.PI / 2 }];
  r = T.tpAtualizarCotasLivres(ars, ps);
  assert.strictEqual(r.ars[0].ref[1].o, "j1");
  const ps3 = r.ps.map((w, i) => (i === 1 ? { ...w, ab: [{ ...w.ab[0], x: 1.9 }] } : w));
  assert.ok(Math.abs(T.tpAtualizarCotasLivres(r.ars, ps3).ars[0].pts[1].y - 2.4) < 1e-9);
  // a própria cota foi movida pelo usuário: não volta; prende onde ficou
  const movida = { ...r.ars[0], pts: r.ars[0].pts.map((q) => ({ x: q.x, y: q.y + 0.2 })) };
  const r4 = T.tpAtualizarCotasLivres([movida], r.ps);
  assert.deepStrictEqual(r4.ars[0].pts, movida.pts); assert.deepStrictEqual(r4.ars[0].refPts, movida.pts);
  // reta: pontos fora de esquadro medem na horizontal ou na vertical, conforme onde a linha é posta
  const p = { x: 0, y: 0 }, q = { x: 3, y: 1 };
  assert.strictEqual(T.tpAnguloCota(p, q, { x: 1.5, y: -1 }, []), 0);
  assert.ok(Math.abs(T.tpAnguloCota(p, q, { x: 4, y: 0.5 }, []) - Math.PI / 2) < 1e-6);
  assert.strictEqual(T.tpMedidaCota({ pts: [p, q], ang: 0 }), 3);
  // parede oblíqua: a cota pode seguir a direção dela
  const ob = [W(0, 0, 3, 3)], ang = T.tpAnguloCota({ x: 0.5, y: 0.5 }, { x: 2.5, y: 2.5 }, null, ob);
  assert.ok(Math.abs(ang - Math.PI / 4) < 1e-6);
});

teste("Portões: código PT, vão para Portões do orçamento (com motor e modelo), fora das esquadrias; portão entre pilares não é alvenaria nem muro", () => {
  const ps = [W(0, 0, 6, 0, { ab: [{ id: "g1", tipo: "portao_correr", x: 3, larg: 3, alt: 2.2, peit: 0, motor: true }, { id: "j1", tipo: "janela_correr", x: 0.9, larg: 1.2, alt: 1.2, peit: 1 }] }),
    W(6, 0, 6, 4), W(6, 4, 0, 4), W(0, 4, 0, 0),
    W(10, 0, 13, 0, { t: 0.06, h: 2.2, ab: [{ id: "g2", tipo: "portao_basculante", x: 1.5, larg: 3, alt: 2.2, peit: 0, modelo: "fechado" }] })];
  const q = T.tpQuadroEsquadrias(ps);
  assert.deepStrictEqual(q.grupos.filter((g) => g.portao).map((g) => g.codigo), ["PT1", "PT2"]);
  assert.ok(T.tpSoPortao(ps[4]) && !T.tpSoPortao(ps[0]));
  const c = T.tpDesenhoParaObra(ps, [{ tipo: "laje", pts: ret(0, 0, 6, 4), cota: 2.8 }]);
  assert.deepStrictEqual(c.projeto.portoes.map((p) => [p.codigo, p.tipo, p.modelo, p.motor, p.largura]), [["PT1", "CORRER", "barras", true, 3], ["PT2", "BASCULANTE", "fechado", false, 3]]);
  assert.deepStrictEqual(c.projeto.esquadrias.map((e) => e.familia), ["JANELA_CORRER"]); // portão não entra nas esquadrias de alumínio
  assert.ok(!(c.projeto.externa || {}).muroDivisa, "a linha só do portão não vira muro de divisa");
  assert.ok(T.tpTabelasDesenho(ps, [], null).paredes.every((g) => g.t !== 6), "nem parede de 6 cm");
});

teste("Telhado com beiral por lado (do IFC): o lado que termina na platibanda não sai para fora", () => {
  const base = { tipo: "telhado", pts: ret(0, 0, 4, 4), cota: 3, beiral: 0.5, telha: "Telha Metálica Simples", lados: [{ inclina: true, pct: 10 }, { inclina: false }, { inclina: false }, { inclina: false }] };
  assert.ok(Math.abs(T.tpTelhadoGeo(base).areaProjecao - 25) < 1e-9); // 0,5 nos 4 lados
  const g = T.tpTelhadoGeo({ ...base, lados: base.lados.map((l, k) => (k === 0 ? l : { ...l, beiral: 0 })) });
  assert.ok(Math.abs(g.areaProjecao - 4 * 4.5) < 1e-9, g.areaProjecao); // só o lado de baixo com beiral
});

teste("Grade fixa (código GR, sem motor) e portão paramétrico: material, perfil, vão das barras e 2 folhas no de correr", () => {
  const ps = [W(0, 0, 8, 0, { ab: [
    { id: "g1", tipo: "portao_correr", x: 2, larg: 3, alt: 2.2, peit: 0, folhas: 2, mat: "aluminio", perfil: 30, vaoBarras: 10, motor: true },
    { id: "g2", tipo: "grade_fixa", x: 6, larg: 2, alt: 1.5, peit: 0.5, motor: true }] })];
  const q = T.tpQuadroEsquadrias(ps);
  assert.deepStrictEqual(q.grupos.map((g) => g.codigo), ["PT1", "GR1"]);
  const c = T.tpDesenhoParaObra(ps, []);
  const [pc, gr] = c.projeto.portoes;
  assert.deepStrictEqual([pc.tipo, pc.folhas, pc.material, pc.perfil, pc.vaoBarras, pc.motor], ["CORRER", 2, "aluminio", 30, 10, true]);
  assert.deepStrictEqual([gr.codigo, gr.tipo, gr.motor, gr.material, gr.perfil, gr.vaoBarras], ["GR1", "GRADE", false, "aco", 20, 9]);
  // perfil/vão diferentes = outro código
  const q2 = T.tpQuadroEsquadrias([W(0, 0, 8, 0, { ab: [{ id: "a", tipo: "grade_fixa", x: 1.5, larg: 2, alt: 1.5, peit: 0 }, { id: "b", tipo: "grade_fixa", x: 5, larg: 2, alt: 1.5, peit: 0, vaoBarras: 12 }] })]);
  assert.deepStrictEqual(q2.grupos.map((g) => g.codigo), ["GR1", "GR2"]);
});

teste("Vão do IFC que passa 0,5 mm da ponta da parede (arredondamento) continua valendo (Tiago: portão de 3,69 m)", () => {
  const w = { a: { x: -5.963, y: -14.695 }, b: { x: 2.252, y: -14.695 }, t: 0.15, h: 2.9, ab: [{ id: "p", tipo: "portao_basculante", x: 6.371, larg: 3.689, alt: 2.5, peit: 0.4, mat: "aco" }] };
  assert.deepStrictEqual(T.tpQuadroEsquadrias([w]).grupos.map((g) => g.codigo), ["PT1"]);
  assert.strictEqual(T.tpDesenhoParaObra([w], []).projeto.portoes.length, 1);
});

teste("Quantitativo no 3D: cada peça na etapa do orçamento (iguais aos números do desenho→obra); fora do orçamento com motivo; reforma só o novo", () => {
  const ps = [W(0, 0, 6, 0, { ab: [{ id: "j", tipo: "janela_correr", x: 2, larg: 1.2, alt: 1.2, peit: 1 }, { id: "pm", tipo: "porta_giro", x: 4.5, larg: 0.8, alt: 2.1, peit: 0, mat: "madeira" }] }),
    W(6, 0, 6, 4), W(6, 4, 0, 4), W(0, 4, 0, 0),
    W(0, 8, 10, 8, { h: 2 }),                                                         // muro fora da laje
    W(10, 0, 13, 0, { t: 0.06, h: 2.2, ab: [{ id: "g", tipo: "portao_correr", x: 1.5, larg: 3, alt: 2.2, peit: 0 }] })];
  const ars = [{ tipo: "laje", pts: ret(0, 0, 6, 4), cota: 2.8, esp: 0.1 }, { tipo: "ambiente", nome: "Sala", pts: ret(0.07, 0.07, 5.93, 3.93) },
    { tipo: "contrapiso", pts: ret(0, 4, 6, 6), esp: 0.05 }];
  const { cls, totais } = T.tpClassificarQtd(ps, ars);
  assert.strictEqual(cls.get("p0").etapa, "alvenaria"); assert.strictEqual(cls.get("p4").etapa, "muro"); assert.strictEqual(cls.get("p5").conta, false);
  assert.strictEqual(cls.get("oj").etapa, "esq"); assert.strictEqual(cls.get("opm").etapa, "portas"); assert.strictEqual(cls.get("og").etapa, "portao");
  assert.strictEqual(cls.get("a0").etapa, "laje"); assert.strictEqual(cls.get("a1|piso").etapa, "piso"); assert.strictEqual(cls.get("a1|contrapiso").etapa, "cpInt"); assert.strictEqual(cls.get("a2").etapa, "cpExt");
  // mesmos números que vão para a obra
  const c = T.tpDesenhoParaObra(ps, ars).projeto;
  const parede = (c.terreo.m2Parede15 || 0) + (c.terreo.m2Parede20 || 0) + (c.terreo.m2Parede25 || 0);
  assert.ok(Math.abs(totais.alvenaria - parede) < 0.01, totais.alvenaria + " x " + parede);
  assert.ok(Math.abs(totais.muro - c.externa.muroDivisa.comprimento * c.externa.muroDivisa.altura) < 0.01);
  assert.ok(Math.abs(totais.cpInt - c.terreo.areaContrapiso) < 0.01, totais.cpInt + " x " + c.terreo.areaContrapiso);
  // reforma: parede existente que fica é fantasma; a nova conta; a demolida vai para a demolição
  const pr = ps.slice(0, 4).map((w, i) => ({ ...w, fase: i === 0 ? "nova" : "existente", ...(i === 1 ? { demolir: true } : {}) }));
  const r = T.tpClassificarQtd(pr, [], { reforma: true }).cls;
  assert.strictEqual(r.get("p0").etapa, "alvenaria"); assert.strictEqual(r.get("p1").etapa, "demolir"); assert.ok(!r.get("p2").conta && /reforma orça só o novo/.test(r.get("p2").motivo));
});

for (const [n, f] of testes) { try { f(); console.log("  ✓", n); } catch (e) { falhas++; console.log("  ✗", n, "\n    ", e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`); if (falhas) process.exit(1);
