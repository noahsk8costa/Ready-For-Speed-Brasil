// Avenida Paulista em frente ao MASP: um trecho reto, longe da orla (o F9 leva o carro para lá). Tudo em poucas malhas juntas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, canvasTex } from './tex.js';
import { macro, SP, SP_LEN, SP_RET } from './env.js';
import { mergeParts } from './world.js';

const M_U = -46, W_U = 27; // eixo do MASP e linha das fachadas, em metros a partir do meio da avenida
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s).translate(0, h / 2, 0);

function fachada(tipo, R) { // 8 vãos por 8 andares; devolve cor e janelas acesas
  const acesa = Array.from({ length: 64 }, () => R() < .1), tom = Array.from({ length: 64 }, () => R()), draw = luz => (g, w) => { const c = w / 8; if (luz) { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); } else { g.fillStyle = ['#7f8d96', '#d3cdc2', '#b8ab9a'][tipo]; g.fillRect(0, 0, w, w); }
    for (let i = 0; i < 64; i++) { const x = i % 8 * c, y = (i >> 3) * c, [a, b, l, h] = [[.03, .06, .94, .8], [0, .3, 1, .5], [.2, .16, .6, .66]][tipo]; if (luz) { if (acesa[i]) { g.fillStyle = `rgb(${200 + tom[i] * 50},${160 + tom[i] * 40},110)`; g.fillRect(x + a * c, y + b * c, l * c, h * c); } continue; }
      const t = tom[i] * 26; g.fillStyle = tipo === 0 ? `rgb(${52 + t},${74 + t},${88 + t})` : `rgb(${46 + t},${54 + t},${60 + t})`; g.fillRect(x + a * c, y + b * c, l * c, h * c); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + a * c, y + b * c, l * c, h * c * .3); g.fillStyle = ['#3a464d', '#8b867c', '#8a7f70'][tipo]; g.fillRect(x + c * .49, y + b * c, c * .03, h * c); if (tipo === 1) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + .8 * c, c, c * .04); } } };
  const map = canvasTex(512, 512, draw(false)), em = canvasTex(512, 512, draw(true)); return new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: .4, vertexColors: true, roughness: tipo ? .75 : .16, metalness: tipo ? 0 : .55 });
}
const texto = (w, h, t, bg, fg, px, extra) => canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `800 ${px}px Archivo, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; t.split('\n').forEach((l, i, a) => g.fillText(l, w / 2, h / 2 + (i - (a.length - 1) / 2) * px * 1.1 + px * .05)); extra?.(g); });

export function buildPaulista(scene, T, world) {
  const R = rng(1968), root = new THREE.Group(), pick = a => a[Math.floor(R() * a.length)]; root.position.z = SP; root.visible = false; scene.add(root);
  const torres = [], add = (g, m, cast = true) => { const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; root.add(q); return q; };
  const solid = (u, s, hw, hd) => world.solid({ x: u, z: SP + s, hw, hd, c: 1, s: 0 }), post = (u, s, r = .2) => world.solid({ x: u, z: SP + s, r });
  const pbr = (t, o = {}) => macro(new THREE.MeshStandardMaterial({ ...t, normalScale: new THREE.Vector2(.4, .4), ...o }), T.noise, { amt: .16, scale: .02 });
  const chao = (m, u0, u1, s0, s1, y, size) => { const g = new THREE.PlaneGeometry(u1 - u0, s1 - s0, 1, Math.ceil((s1 - s0) / 60)).rotateX(-Math.PI / 2).translate((u0 + u1) / 2, y, (s0 + s1) / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / size, p.getZ(i) / size); return add(g, m, false); };
  const FIM = 900, trechos = []; { let a = -FIM; for (const r of SP_RET) { trechos.push([a, r - 9]); a = r + 9; } trechos.push([a, FIM]); }

  // ---------- chão: pista, ciclovia no canteiro, calçadas largas e o piso do vão livre ----------
  chao(pbr(T.asphalt, { color: 0xe4e2e2 }), -15, 15, -FIM, FIM, 0, 5); const calc = pbr(T.sidewalk, { color: 0xd2cfca }), conc = pbr(T.concrete, { color: 0xbdb9b2 });
  chao(calc, -W_U, -15, -FIM, FIM, .14, 4); chao(calc, 15, W_U, -FIM, FIM, .14, 4); chao(pbr(T.paver, { color: 0xb5aea6 }), -72, -W_U, -52, 52, .141, 3.4); chao(conc, -900, -W_U, -FIM, FIM, .13, 6); chao(conc, W_U, 900, -FIM, FIM, .13, 6); chao(pbr(T.grass, { color: 0xb9c4a0 }), W_U + .6, 74, -62, 172, .15, 3);
  const verm = pbr(T.cycle); for (const [a, b] of trechos) chao(verm, -2.1, 2.1, a, b, .161, 3);
  const P = []; // peças lisas com cor própria: tudo vira uma malha só
  for (const [a, b] of trechos) for (const g of [-1, 1]) for (let s = a; s < b; s += 60) { const e = Math.min(b, s + 60); P.push([box(.85, .17, e - s), '#bdb8b0', g * 2.52, .085, (s + e) / 2]); }
  for (const g of [-1, 1]) for (let s = -FIM; s < FIM; s += 60) P.push([box(.3, .16, 60), '#c4c0b8', g * 15.05, .08, s + 30]);
  // pintura da pista
  const tinta = [], t = (u0, u1, s0, s1, y = .012, c = '#dcd9d2') => tinta.push([new THREE.PlaneGeometry(u1 - u0, s1 - s0).rotateX(-Math.PI / 2), c, (u0 + u1) / 2, y, (s0 + s1) / 2]);
  const FX = [-215, -58, 58, 215]; for (const g of [-1, 1]) { for (let s = -600; s < 600; s += 8) if (!FX.some(f => Math.abs(s + 2 - f) < 7)) t(g * 7 - .06, g * 7 + .06, s, s + 3.4); t(g * 11 - .1, g * 11 + .1, -600, 600); for (let s = -600; s < 600; s += 8) t(g * 1.02 - .04 - g, g * 1.02 + .04 - g, s, s + 3, .17); for (const f of FX) { for (let u = 3.6; u < 14.6; u += .95) t(g > 0 ? u : -u - .48, g > 0 ? u + .48 : -u, f - 2.4, f + 2.4); t(g > 0 ? 3.5 : -14.6, g > 0 ? 14.6 : -3.5, f + g * 4 - .2, f + g * 4 + .2); } }
  add(mergeParts(tinta), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false);

  // ---------- MASP: caixa de vidro suspensa a 8 m, vão livre de 74 m, quatro pilares e duas vigas vermelhas ----------
  const RED = '#b3150f', CZ = '#9b978f'; for (const s of [-1, 1]) for (const d of [-1, 1]) { P.push([box(4, 26, 2.6), RED, M_U + d * 11.6, 13, s * 38.4]); solid(M_U + d * 11.6, s * 38.4, 2, 1.3); }
  for (const d of [-1, 1]) P.push([box(2.6, 3.4, 79.4), RED, M_U + d * 11.6, 25.6, 0]);
  for (const [y, h, e] of [[8, 1, .5], [14.7, .7, 0], [21.6, .9, .5]]) P.push([box(29 + e, h, 73.4 + e), CZ, M_U, y + h / 2, 0]); P.push([box(27, .6, 70), '#8b877f', M_U, 22.8, 0]);
  const vid = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#39474a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const v = 44 + R() * 30; g.fillStyle = `rgb(${v},${v + 16},${v + 18})`; g.fillRect(i * 64 + 3, 0, 58, h); g.fillStyle = 'rgba(255,214,150,.10)'; g.fillRect(i * 64 + 3, h * .55, 58, h * .45); } g.fillStyle = '#1b1e1f'; for (let i = 0; i <= 8; i++) g.fillRect(i * 64 - 3, 0, 6, h); });
  const vm = new THREE.MeshStandardMaterial({ map: vid, metalness: .55, roughness: .08, emissive: '#ffb765', emissiveMap: vid, emissiveIntensity: .22 }), vg = box(28, 13, 72.4), vu = vg.attributes.uv, vn = vg.attributes.normal; for (let i = 0; i < vu.count; i++) vu.setX(i, vu.getX(i) * (Math.abs(vn.getX(i)) > .5 ? 7 : 3)); add(vg.translate(M_U, 14.9, 0), vm);
  P.push([box(5, .5, 8), CZ, M_U + 2, .25, -24], [box(4.4, 8, .3), CZ, M_U + 2, 4, -27.6], [box(4.4, 8, .3), CZ, M_U + 2, 4, -20.4]); add(box(4, 7.6, 6.8).translate(M_U + 2, 4.1, -24), vm); solid(M_U + 2, -24, 2.6, 4); // elevador
  for (let i = 0; i < 16; i++) P.push([box(2.6, .16, .5), CZ, M_U + 2, .3 + i * .5, -18.6 + i * .62]); P.push([box(.2, .5, 11.8), '#7c786f', M_U + .8, 4, -13.8, .68], [box(.2, .5, 11.8), '#7c786f', M_U + 3.2, 4, -13.8, .68]); solid(M_U + 2, -14, 1.5, 4.4); // escada
  P.push([box(1.2, 1, 100), '#a9a49b', -67, .5, 0]); solid(-67, 0, .6, 50); for (const s of [-51.4, 51.4]) { P.push([box(38, 1, 1), '#a9a49b', -48, .5, s]); solid(-48, s, 19, .5); }

  // ---------- prédios dos dois lados (nomes inventados) ----------
  const FM = [0, 1, 2].map(i => fachada(i, R)), FG = [[], [], []], NOMES = ['BANCO IPIRANGA', 'EDIFÍCIO AURORA', 'CENTRO TRIANON', 'LIVRARIA DA AVENIDA', 'CAFÉ PAULISTANO', 'CINE CONSOLAÇÃO', 'GALERIA BELA VISTA', 'HOTEL ALAMEDA'], letreiros = [];
  const predio = (g, s, w, d, h, tipo, cor, frente = true) => { const q = box(d, h, w), uv = q.attributes.uv, n = q.attributes.normal, c = new THREE.Color(cor), k = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) { const top = Math.abs(n.getY(i)) > .5; uv.setXY(i, top ? 0 : Math.round(uv.getX(i)) * Math.round((Math.abs(n.getX(i)) > .5 ? w : d) / 3) / 8, top ? .001 : uv.getY(i) * Math.round(h / 3.4) / 8); k.set([c.r, c.g, c.b], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(k, 3)); const u = g * (W_U + d / 2 + (frente ? 0 : 40)); FG[tipo].push(q.translate(u, h / 2 + (frente ? 4.6 : 0), s)); if (!frente) return;
    P.push([box(d - 1.6, 4.6, w - 1), '#2c2f31', u + g * .8, 2.3, s], [box(d + .8, .7, w + .3), '#cfcac0', u, 4.6, s], [box(d - 2, 3, w * .5), '#9d978c', u, h + 6.1, s]); for (let x = -w / 2 + 1; x < w / 2; x += 5) P.push([box(.7, 4.4, .7), '#c9c3b8', g * (W_U + .5), 2.2, s + x]); solid(u, s, d / 2, w / 2); };
  for (const g of [-1, 1]) for (let s = -620; s < 620;) { const w = 20 + R() * 22, m = s + w / 2; const vago = g < 0 ? m + w / 2 > -56 && m - w / 2 < 56 : m + w / 2 > -64 && m - w / 2 < 174; if (vago) { s += 4; continue; } const h = 38 + R() * 62; predio(g, m, w, 22 + R() * 8, h, Math.floor(R() * 3), pick(['#ffffff', '#e9e2d6', '#d8dee2', '#f2e6d2', '#c9c4bd'])); if (R() < .5 && Math.abs(m) < 330) letreiros.push([g, m, Math.min(12, w * .55)]);
    if (R() < .3) { const H = 26 + R() * 18; torres.push([g * (W_U + 12), h + 7, m, H]); } s += w + 1.5; }
  FG.forEach((l, i) => l.length && add(mergeGeometries(l), FM[i]));
  letreiros.forEach(([g, s, w], i) => { const m = add(new THREE.PlaneGeometry(w, 1.5), new THREE.MeshStandardMaterial({ map: texto(1024, 128, NOMES[i % NOMES.length], pick(['#7a1512', '#12304a', '#1d3b2c', '#2a2a2c']), '#f4efe4', 84), roughness: .5 }), false); m.position.set(g * (W_U - .45), 4.4, s); m.rotation.y = -g * Math.PI / 2; });
  // antenas de TV no alto dos prédios
  if (torres.length) { const tr = canvasTex(64, 512, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.strokeStyle = i % 2 ? '#d8d4cc' : '#b3261c'; g.lineWidth = 6; const y = i * 64; g.beginPath(); g.moveTo(3, y); g.lineTo(3, y + 64); g.moveTo(61, y); g.lineTo(61, y + 64); g.moveTo(3, y); g.lineTo(61, y + 32); g.lineTo(3, y + 64); g.moveTo(61, y); g.lineTo(3, y + 32); g.lineTo(61, y + 64); g.stroke(); } }), L = []; for (const [u, y, s, H] of torres) for (const a of [0, Math.PI / 2]) { const q = new THREE.PlaneGeometry(4, H), p = q.attributes.position; for (let i = 0; i < 4; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * .14); L.push(q.rotateY(a).translate(u, y + H / 2, s)); } add(mergeGeometries(L), new THREE.MeshStandardMaterial({ map: tr, alphaTest: .4, side: THREE.DoubleSide, roughness: .6 })); torres.length = 0; }
  // cidade ao fundo: caixas repetidas, sem sombra
  { const N = 260, q = new THREE.InstancedMesh(box(1, 1, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial({ map: canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#cfc8bd'; g.fillRect(0, 0, w, h); for (let y = 0; y < 26; y++) for (let x = 0; x < 9; x++) { const v = 60 + R() * 50; g.fillStyle = R() < .07 ? '#ffd79a' : `rgb(${v},${v + 8},${v + 14})`; g.fillRect(x * 28 + 6, y * 19.6 + 5, 17, 11); } }), roughness: .8 }), N), O = new THREE.Object3D(), C = new THREE.Color(); let i = 0; while (i < N) { const u = (R() < .5 ? -1 : 1) * (95 + R() * R() * 620), s = (R() - .5) * 1700, livre = u > 0 && u < 260 && s > -90 && s < 420; O.position.set(u, 0, s); O.scale.set(18 + R() * 16, livre ? 12 + R() * 16 : 30 + R() * 75, 18 + R() * 16); O.updateMatrix(); q.setMatrixAt(i, O.matrix); q.setColorAt(i++, C.set(pick(['#ffffff', '#e8dcc8', '#d5d9dc', '#e9d3bd', '#cfcac4']))); } root.add(q); }

  // ---------- Parque Trianon, árvores, postes, ponto de ônibus, metrô e banca ----------
  const [fg, fm, tg, tm] = world.arvore, AR = []; for (let i = 0; i < 95; i++) AR.push([W_U + 3.5 + R() * 42, -58 + R() * 226, 1.5 + R() * 1.25]); for (const g of [-1, 1]) for (let s = -330; s < 340; s += 27) { if (g < 0 && Math.abs(s) < 70) continue; AR.push([g * 17.4, s + R() * 4, .85 + R() * .3]); post(g * 17.4, AR.at(-1)[1]); }
  { const O = new THREE.Object3D(); for (const [g, m] of [[fg, fm], [tg, tm]]) { const q = new THREE.InstancedMesh(g, m, AR.length); AR.forEach(([u, s, k], i) => { O.position.set(u, .1, s); O.rotation.y = i * 2.4; O.scale.setScalar(k); O.updateMatrix(); q.setMatrixAt(i, O.matrix); }); q.castShadow = q.receiveShadow = true; q.computeBoundingSphere(); root.add(q); } }
  P.push([box(.5, .9, 226), '#8d877c', W_U + .3, .45, 55]); for (let s = -57; s < 168; s += 1.5) P.push([box(.05, 1.5, .05), '#23312a', W_U + .3, 1.6, s]); P.push([box(.07, .07, 226), '#23312a', W_U + .3, 2.3, 55]); solid(W_U + .3, 55, .5, 113);
  for (let s = -330; s < 340; s += 33) for (const g of [-1, 1]) { P.push([cyl(.07, .13, 9.5), '#5b5f60', g * 15.9, .1, s], [box(2.6, .09, .09), '#5b5f60', g * 14.7, 9.5, s], [box(.9, .12, .3), '#e9e2d0', g * 13.6, 9.45, s]); post(g * 15.9, s); }
  for (const f of FX) for (const g of [-1, 1]) { const z = f - g * -4.6; P.push([cyl(.08, .1, 5.6), '#3c4042', g * 15.6, .1, z], [box(5, .1, .1), '#3c4042', g * 13.2, 5.6, z], [box(.34, .95, .3), '#17191a', g * 10.8, 5.3, z], [box(.2, .2, .34), '#2fd06a', g * 10.8, 5, z]); post(g * 15.6, z, .16); }
  const placa = (tx, w, h, u, y, s, r) => { const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tx, roughness: .5, side: THREE.DoubleSide }), false); m.position.set(u, y, s); m.rotation.y = r; };
  P.push([box(.3, 4.2, 1.7), '#14306b', -21, 2.2, 66]); placa(texto(256, 512, 'M\nMETRÔ', '#14306b', '#fff', 78), 1.6, 3.6, -20.83, 2.4, 66, Math.PI / 2); solid(-21, 66, .3, .9); // totem do metrô
  P.push([box(.5, 3.2, 7.6), '#e9e5dc', -27.6, 1.75, -46]); placa(texto(1024, 400, 'MASP', '#e9e5dc', '#b3150f', 330), 7.2, 2.8, -27.3, 1.85, -46, Math.PI / 2); solid(-27.6, -46, .4, 3.9);
  placa(texto(1024, 200, 'PARQUE TRIANON', '#23312a', '#f0ead9', 110), 6, 1.1, W_U - .02, 2.9, 0, -Math.PI / 2); P.push([box(.3, 1.3, 6.3), '#23312a', W_U + .2, 2.9, 0]);
  for (const [g, s] of [[1, -30], [-1, 92]]) { const u = g * 18.6; P.push([box(1.7, .12, 9), '#2d3336', u, 2.7, s], [box(.08, 2.2, 8.6), '#8fa3a8', u + g * .75, 1.4, s], [box(.5, .1, 6), '#b08a5a', u + g * .3, .6, s]); for (const e of [-4, 4]) P.push([box(.1, 2.6, .1), '#2d3336', u, 1.4, s + e]); solid(u + g * .7, s, .25, 4.4); }
  P.push([box(3, 2.7, 5), '#1f5b3a', -22.5, 1.45, -84], [box(3.8, .16, 5.8), '#e6dfcf', -22.5, 2.9, -84], [box(.1, 1.3, 4.2), '#d9c9a4', -20.95, 1.6, -84]); solid(-22.5, -84, 1.5, 2.5); // banca de jornal
  add(mergeParts(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 })); return root;
}
