// Bairro residencial e postos de gasolina, feitos com a cidade enviada (cidade.glb). Combustível de cada carro e reboque.
import * as THREE from 'three';
import { loadScene, tex, SPECS } from './car.js';
import { cx, dcx, BA, BR, emSP, emBR, emBA, uLUZ } from './env.js';
import { heightAt, mergeParts, POSTO } from './world.js';
import { canvasTex, rng } from './tex.js';

const bx = (a, b, c) => new THREE.BoxGeometry(a, b, c), cy = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0);
const BOMBA = { x: 10.4, z: [-4.6, .8] }, AREA = { x: 10.4, z: -1.6, hx: 9.5, hz: 10 }; // no desenho do posto, em metros a partir do meio dele

export async function buildCidade(scene, T, world) {
  const root = new THREE.Group(); root.position.z = BA; root.visible = false; scene.add(root); const postos = [], src = await loadScene('cidade').catch(e => { console.warn('cidade não carregou:', e.message); return null; }), M = {}; if (src) for (const o of [...src.children]) M[o.name] = o;
  const map = src && await tex('cidade.jpg'), mat = new THREE.MeshStandardMaterial({ map, roughness: .86 }), vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 });
  const letra = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#c4231c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5b62b'; g.fillRect(0, 168, w, 14); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 74px Archivo, Arial'; g.fillText('POSTO', w / 2, 90); g.font = '700 38px Archivo, Arial'; ['GASOLINA', 'ETANOL', 'DIESEL', 'RECARGA'].forEach((t, i) => g.fillText(t, w / 2, 238 + i * 66)); }), aceso = new THREE.MeshStandardMaterial({ map: letra, emissive: '#ffffff', emissiveMap: letra, emissiveIntensity: .35, roughness: .5 });
  const teto = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff1d6', emissiveIntensity: 1.6 });
  const clarao = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { uL: uLUZ }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec4 uL[6];void main(){float a=smoothstep(1.,.25,abs(v.x))*smoothstep(1.,.3,abs(v.y));gl_FragColor=vec4(vec3(.42,.38,.30)*a*uL[0].w,1.);}' }); // clarão da cobertura no piso, só à noite
  // bombas, luzes da cobertura e totem; serve para os dois postos feitos com o modelo
  const monta = (x, y, z, yaw, g, nome, solid) => { const q = new THREE.Group(), c = Math.cos(yaw), s = Math.sin(yaw), P = []; q.position.set(x, y, z); q.rotation.y = yaw; const poe = (a, b, hw, hd) => solid({ x: x + c * a + s * b, z: z - s * a + c * b, hw, hd, c, s });
    for (const k of BOMBA.z) { P.push([bx(1.5, .16, 2.4), '#d9d4c8', BOMBA.x, .1, k], [bx(.62, 1.75, .95), '#e9e6df', BOMBA.x, 1.05, k], [bx(.66, .5, .99), '#c4231c', BOMBA.x, 1.72, k], [bx(.68, .34, .6), '#15191c', BOMBA.x, 1.25, k]); for (const e of [-1, 1]) P.push([bx(.1, .5, .12), '#1a1c1e', BOMBA.x + e * .36, .8, k + .3]); poe(BOMBA.x, k, .55, .8); }
    P.push([cy(.12, .16, 7), '#c9c4b8', 18.4, 0, 9.2]); poe(18.4, 9.2, .3, .3); const m = new THREE.Mesh(mergeParts(P), vc), t = new THREE.Mesh(bx(.3, 3.4, 1.7), aceso), l = new THREE.Mesh(mergeParts(BOMBA.z.flatMap(k => [-2.6, 2.6].map(e => [bx(.5, .05, 1.8), '#ffffff', BOMBA.x + e, 3.7, k]))), teto); t.position.set(18.4, 5.4, 9.2); for (const o of [m, t]) o.castShadow = o.receiveShadow = true; q.add(m, t, l); const luz = new THREE.Mesh(new THREE.PlaneGeometry(15, 21).rotateX(-Math.PI / 2).translate(BOMBA.x, .05, -1.9), clarao); luz.renderOrder = 2; luz.layers.set(1); q.add(luz); g.add(q);
    postos.push({ nome, x: x + c * AREA.x + s * AREA.z, z: z - s * AREA.x + c * AREA.z, hx: AREA.hx, hz: AREA.hz, c, s, vaga: { x: x + c * 5.6 + s * -1, z: z - s * 5.6 + c * -1, yaw } }); return q; };
  if (M.bairro) { M.bairro.material = mat; M.bairro.castShadow = M.bairro.receiveShadow = true; root.add(M.bairro); for (const [x, z, hw, hd] of M.bairro.userData.col) world.solid({ x, z: BA + z, hw, hd, c: 1, s: 0 }); const w = o => world.solid(o), q = monta(-30, .2, BA - 80, 0, scene, 'Posto do bairro', w); root.add(q); q.position.z -= BA;
    // arredores: gramado, árvores em volta e postes nas ruas
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2).translate(0, -.24, 0), new THREE.MeshStandardMaterial({ ...T.grass, color: 0xa9b886, roughness: 1 })); g.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 480; }); g.receiveShadow = true; root.add(g); const R = rng(31), A = [], O = new THREE.Object3D(); for (let i = 0; i < 230; i++) { const a = R() * 6.283, r = 176 + R() * R() * 190; A.push([Math.cos(a) * r, Math.sin(a) * r, 1.3 + R() * 1.6]); }
    const [fg, fm, tg, tm] = world.arvore; for (const [ge, m] of [[fg, fm], [tg, tm]]) { const q = new THREE.InstancedMesh(ge, m, A.length); A.forEach(([x, z, k], i) => { O.position.set(x, -.2, z); O.rotation.y = i * 2.4; O.scale.setScalar(k); O.updateMatrix(); q.setMatrixAt(i, O.matrix); }); q.castShadow = true; q.computeBoundingSphere(); root.add(q); }
    const P = [], L = []; for (const u of [-60, 0, 60]) for (let s = -105; s <= 105; s += 30) for (const e of [-1, 1]) { if (Math.abs(s - 60 * Math.round(s / 60)) < 9) continue; P.push([cy(.07, .11, 8), '#4b5054', u + e * 7, .2, s], [bx(1.7, .08, .08), '#4b5054', u + e * 6.2, 8.1, s]); L.push([bx(.6, .05, .24), '#ffffff', u + e * 5.5, 8.03, s]); world.solid({ x: u + e * 7, z: BA + s, r: .16 }); } const p = new THREE.Mesh(mergeParts(P), vc); p.castShadow = true; root.add(p, new THREE.Mesh(mergeParts(L), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd9a0, emissiveIntensity: 1.6 }))); }
  if (M.posto) { const z = POSTO.s, x = POSTO.u + cx(z), yaw = Math.atan(dcx(z)) + Math.PI / 2, y = heightAt(x, z) - .19, m = new THREE.Mesh(M.posto.geometry, mat), c = Math.cos(yaw), s = Math.sin(yaw); m.applyMatrix4(M.posto.matrix); m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; g.add(m); world.root.add(g); for (const [a, b, hw, hd] of M.posto.userData.col) world.solid({ x: x + c * a + s * b, z: z - s * a + c * b, hw, hd, c, s }); monta(x, y + .2, z, yaw, world.root, 'Posto da Orla', o => world.solid(o)); }
  postos.push({ nome: 'Posto Brasil', x: 40, z: BR - 40, hx: 13, hz: 15, c: 1, s: 0, vaga: { x: 42, z: BR - 40, yaw: -Math.PI / 2 } });
  return { root, postos, tem: !!M.bairro };
}

// ---------- combustível ----------
export function makeTanque(postos, S0) {
  const t = { nivel: 100, vazio: false, enchendo: false, avisou: false, eletrico: id => !!SPECS[id].eletrico,
    gasto: id => .11 + Math.min(.34, SPECS[id].cv * .00062), // % do tanque por segundo com o pé no fundo: dá uns 4 minutos nos mais fortes e uns 8 no Bravo
    aqui: d => postos.find(p => { const dx = d.x - p.x, dz = d.z - p.z; return Math.abs(dx * p.c - dz * p.s) < p.hx && Math.abs(dx * p.s + dz * p.c) < p.hz; }),
    regiao: z => postos.filter(p => emSP(z) ? 0 : emBR(z) === emBR(p.z) && emBA(z) === emBA(p.z)), perto(d) { const l = t.regiao(d.z), q = l.length ? l : postos.filter(p => p.nome === 'Posto da Orla'); return (q.length ? q : postos).reduce((a, b) => Math.hypot(a.x - d.x, a.z - d.z) <= Math.hypot(b.x - d.x, b.z - d.z) ? a : b); },
    // devolve: 'baixo' | 'vazio' | 'cheio' | 'enchendo' quando algo muda
    step(h, d, id, livre) { let ev = null; const p = d.speed < 7 && t.aqui(d); if (p && t.nivel < 99.95) { if (!t.enchendo) ev = 'enchendo'; t.enchendo = true; t.nivel = Math.min(100, t.nivel + h * 32); if (t.nivel >= 99.95) { t.nivel = 100; t.enchendo = false; ev = 'cheio'; } } else { t.enchendo = false; if (!livre && !p) { const a = t.nivel; t.nivel = Math.max(0, t.nivel - h * t.gasto(id) * (.05 + .95 * d.thr)); if (a > 15 && t.nivel <= 15) ev = 'baixo'; if (a > 0 && t.nivel <= 0) ev = 'vazio'; } }
      t.vazio = t.nivel <= 0; d.forca += ((t.vazio ? 0 : 1) - d.forca) * Math.min(1, h * (t.vazio ? .55 : 4)); if (t.vazio && d.forca < .06) d.forca = 0; return ev; } };
  return t;
}

// ---------- pontos de drift ----------
export function makeDrift(cfg) {
  const m = cfg.drift = { total: 0, melhor: 0, ...cfg.drift }, s = { on: false, pts: 0, combo: 1, tempo: 0, calmo: 0, ang: 0,
    bateu() { const p = s.pts; s.pts = 0; s.combo = 1; s.tempo = s.calmo = 0; return p > 60 ? Math.round(p) : 0; },
    // devolve { ganhou, recorde } quando o carro estabiliza
    step(h, d) { if (!s.on) return null; const vf = d.vf, vl = d.vx * Math.cos(d.yaw) - d.vz * Math.sin(d.yaw), a = s.ang = d.speed > 6 && vf > 0 ? Math.abs(Math.atan2(vl, vf)) : 0, ok = a > .16 && a < 1.5 && d.speed > 8 && d.ground === 'asfalto';
      if (ok) { s.tempo += h; s.calmo = 0; s.combo = Math.min(8, 1 + Math.floor(s.tempo / 1.6)); s.pts += h * d.speed * (6 + a * 22) * s.combo * .32; return null; }
      if (!s.pts) return null; s.calmo += h; if (s.calmo < 1.1) return null; const g = Math.round(s.pts); s.pts = 0; s.combo = 1; s.tempo = s.calmo = 0; if (g < 60) return null; const rec = g > m.melhor; m.total += g; if (rec) m.melhor = g; return { ganhou: g, recorde: rec }; } };
  return s;
}
