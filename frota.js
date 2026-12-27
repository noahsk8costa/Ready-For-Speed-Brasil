// Frota única: a mesma lista de carros da garagem (SPECS, em car.js) serve ao tráfego, aos estacionados e ao encontro do MASP.
// Parados: três malhas em lote (lataria, vidro e detalhes). De perto entra o modelo completo; de longe, a versão leve.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPECS, CARS } from './car.js';
import { cx, dcx, SP } from './env.js';
import { heightAt } from './world.js';

export const CORES = ['#e9e9e6', '#ffffff', '#b9bcbe', '#8f9396', '#2a2c2f', '#0f1012', '#8c1412', '#a80f14', '#1d3a63', '#0f3f86', '#5b4a3a', '#1d4a38', '#c9b080'];
const VIVAS = ['#a80f14', '#e8a20f', '#0f3f86', '#c9480f', '#7fae1c', '#3a1f5c', '#f1f1ee', '#0f1012', '#a9adb0', '#0b6e78', '#d9c21a', '#6d0f2b'];
const RAROS = new Set(['dodge_viper', 'lamborghini_aventador', 'lamborghini_centenario', 'bugatti_veyron', 'nissan_skyline_v38', 'nissan_skyline_r34', 'porsche_930', 'mazda_rx7', 'toyota_supra', 'nissan_z', 'bmw_m3', 'bmw_m3_e30']);
export const SUPER = ['bugatti_veyron', 'lamborghini_centenario', 'lamborghini_aventador', 'dodge_viper'];

export const daRua = M => CARS.filter(id => M?.[id] && !SPECS[id].segredo); // quem pode aparecer pela cidade
export function sorteia(ids, f = Math.random, raro = .3) { const l = ids.filter(id => RAROS.has(id) === (f() < raro)); return (l.length ? l : ids)[Math.floor(f() * (l.length || ids.length))]; }

function geo(partes, cor) { // junta as peças já na posição final, com os mesmos atributos para caberem no lote
  const v = new THREE.Vector3(), n = new THREE.Matrix3(); return mergeGeometries(partes.map(o => { o.updateMatrix(); n.getNormalMatrix(o.matrix); const A = o.geometry.attributes, q = A.position.count, P = new Float32Array(q * 3), N = new Float32Array(q * 3), C = cor && new Float32Array(q * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < q; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(o.matrix).toArray(P, i * 3); v.fromBufferAttribute(A.normal, i).applyMatrix3(n).normalize().toArray(N, i * 3); if (cor) A.color ? C.set([A.color.getX(i), A.color.getY(i), A.color.getZ(i)], i * 3) : C.fill(.05, i * 3, i * 3 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (cor) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(o.geometry.index.array), 1)); return g; })); }

export function makeFrota(scene, M, world, R) {
  const L = [], ids = daRua(M).filter(id => M[id].some(o => o.name === id + '__paint') && M[id + '1']); if (!ids.length) return { list: L, draw() { } };
  const põe = (id, x, z, yaw, c) => { const S = SPECS[id]; world.solid({ x, z, hw: S.half, hd: S.len / 2, c: Math.cos(yaw), s: Math.sin(yaw) }); L.push({ id, x, y: heightAt(x, z), z, yaw, c, lod: -1 }); };
  // 1) vagas da orla e das ruas
  for (const v of world.vagas) põe(sorteia(ids, R, .16), v.u + cx(v.s), v.s, v.r + Math.atan(dcx(v.s)), CORES[Math.floor(R() * CORES.length)]);
  // 2) encontro embaixo do MASP: duas filas de frente uma para a outra, com corredor livre no meio, sem repetir modelo
  const todos = [...ids].sort(() => R() - .5).sort((a, b) => RAROS.has(b) - RAROS.has(a)); let k = 0; const enc = (u, s, r) => { const i = k++; põe(todos[i % todos.length], u, SP + s, r + (R() - .5) * .08, VIVAS[(i * 5 + (i / VIVAS.length | 0)) % VIVAS.length]); };
  for (let i = 0; i < 10; i++) { enc(-53, -3 + i * 3.7, Math.PI / 2 - .35); enc(-39, -3 + i * 3.7, -Math.PI / 2 + .35); } for (let i = 0; i < 6; i++) enc(-54, -32 + i * 4.2, Math.PI / 2);
  // lote
  const usados = [...new Set(L.map(e => e.id))], mats = { paint: new THREE.MeshPhysicalMaterial({ roughness: .34, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 }), glass: new THREE.MeshStandardMaterial({ color: '#0a0e10', roughness: .06, metalness: .4 }), trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) }, lotes = {}, G = {};
  for (const p in mats) { G[p] = {}; let nv = 0, ni = 0; for (const id of usados) { const q = s => M[id + s].filter(o => o.name.split('__')[1].startsWith(p)); G[p][id] = [geo(q(''), p === 'trim'), geo(q('1'), p === 'trim')]; for (const g of G[p][id]) { nv += g.attributes.position.count; ni += g.index.count; } }
    const b = lotes[p] = new THREE.BatchedMesh(L.length, nv, ni, mats[p]); for (const id of usados) G[p][id] = G[p][id].map(g => { const r = b.addGeometry(g); g.dispose(); return r; });
    const O = new THREE.Object3D(), C = new THREE.Color(); L.forEach((e, i) => { b.addInstance(G[p][e.id][1]); O.position.set(e.x, e.y, e.z); O.rotation.y = e.yaw; O.updateMatrix(); b.setMatrixAt(i, O.matrix); if (p === 'paint') b.setColorAt(i, C.set(e.c)); b.setVisibleAt(i, false); }); b.castShadow = b.receiveShadow = true; b.sortObjects = false; b.frustumCulled = false; scene.add(b); }
  let ux = 1e9, uz = 1e9, uv = 0; return { list: L, lotes, draw(x, z, vis, perto = 36) { if (Math.abs(x - ux) + Math.abs(z - uz) < 4 && vis === uv) return; ux = x; uz = z; uv = vis; // só refaz a conta quando a câmera andou
    L.forEach((e, i) => { const d = Math.hypot(e.x - x, e.z - z), l = d > vis ? 2 : d > perto + (e.lod === 0 ? 4 : 0) ? 1 : 0; if (l === e.lod) return; for (const p in lotes) { if (l < 2) lotes[p].setGeometryIdAt(i, G[p][e.id][l]); if ((l === 2) !== (e.lod === 2 || e.lod < 0)) lotes[p].setVisibleAt(i, l < 2); } e.lod = l; }); } };
}
