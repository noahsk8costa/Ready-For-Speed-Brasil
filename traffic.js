// Tráfego: poucos carros por vez, em loop, sorteados da mesma lista da garagem. Se o jogador bater, o carro leva um empurrão e para um instante.
import * as THREE from 'three';
import { cx, dcx, SP, emSP, BR, emBR } from './env.js';
import { LEN, uOf } from './world.js';
import { loadScene, tex, SPECS } from './car.js';
import { daRua, sorteia, CORES, SUPER } from './frota.js';

const QTD = 10, COM_SOM = [0, 5, 7, 9]; // carros ativos ao mesmo tempo (6 a 10 é o ideal) e quais deles levam o pagode tocando
const FAIXA = [5.1, 9.1], VEL = [15.5, 12], ALCANCE = 300; // distância do canteiro (m), velocidade de cada faixa (m/s) e até onde o loop vai
const FAIXA_BR = [13.1, 16.7], VEL_BR = [24, 19], EXPRESSA = 9.5; // na Avenida Brasil a faixa da esquerda fica livre para os superesportivos
export const DESVIO = { s0: 0, s1: 0 }; // trecho em que a faixa da direita está fechada (a blitz preenche)
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// abre trafego.glb e frota.glb uma vez e separa por modelo: { gol: [malhas], honda_e: [malhas], ... }; a versão leve de longe fica em nome + '1'
export async function loadModels() {
  const src = await Promise.all([loadScene('trafego'), loadScene('frota').catch(e => { console.warn('frota não carregou:', e.message); return null; })]), M = {}, mats = { glass: new THREE.MeshStandardMaterial({ color: '#0a0e10', roughness: .06, metalness: .4 }), trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) };
  for (const o of src.flatMap(s => s ? [...s.children] : [])) { const [n, parte] = o.name.split('__'), longe = parte.endsWith('1'), k = parte.replace(/[FR1]$/, ''); if (k === 'tex' && !mats[n]) mats[n] = new THREE.MeshStandardMaterial({ map: await tex(n + '.jpg'), roughness: .5 }); o.material = k === 'tex' ? mats[n] : mats[k] || null; o.userData.roda = /[FR]$/.test(parte); o.castShadow = o.receiveShadow = true; (M[longe ? n + '1' : n] ??= []).push(o); }
  return M;
}
export function makeCar(M, nome, cor = '#ffffff') { const g = new THREE.Group(); g.userData.rodas = []; const tinta = g.userData.tinta = new THREE.MeshPhysicalMaterial({ color: cor, roughness: .36, metalness: .25, clearcoat: 1, clearcoatRoughness: .05 }); for (const m of M[nome]) { const c = m.clone(); c.material ??= tinta; g.add(c); if (m.userData.roda) g.userData.rodas.push(c); } return g; }

export class Traffic {
  constructor(scene, M) {
    this.scene = scene; this.M = M; this.ids = M ? daRua(M) : []; this.vazia = false; // vazia: na corrida, a mão dos pilotos fica livre
    this.list = this.ids.length ? Array.from({ length: QTD }, (_, i) => ({ dir: i % 2 ? 1 : -1, lane: (i >> 1) % 2, i, giro: 0, som: COM_SOM.includes(i) })) : []; for (const n of this.list) this.veste(n, sorteia(this.ids));
    this.sup = this.ids.length ? { giro: 0, espera: 4, k: 0, on: false } : null; // superesportivo que passa na Avenida Brasil
  }
  veste(n, id) { // troca o modelo e a cor de um carro da rua
    if (n.g) { this.scene.remove(n.g); n.g.userData.tinta.dispose(); } n.id = id; const S = SPECS[id]; n.g = makeCar(this.M, id, S.fixa ? '#ffffff' : CORES[Math.floor(Math.random() * CORES.length)]); n.len = S.len; n.half = S.half; n.r = n.g.userData.rodas[0]?.position.y || .33; n.g.visible = false; this.scene.add(n.g); }
  faixa(n) { return -n.dir * (emBR(n.s) ? FAIXA_BR : FAIXA)[n.lane]; }
  vel(n) { return (emBR(n.s) ? VEL_BR : VEL)[n.lane]; }
  fill(z) { this.list.forEach((n, k) => { n.s = z - ALCANCE + (k + .5) * 2 * ALCANCE / this.list.length; if (Math.abs(n.s - z) < 40) n.s += 45; n.u = this.faixa(n); n.v = this.vel(n); n.px = n.pz = n.vx = n.vz = n.w = n.rot = n.stop = 0; this.put(n); }); if (this.sup) { if (this.sup.g) this.sup.g.visible = false; this.sup.on = false; this.sup.espera = 4; } }
  put(n) { n.x = n.u + cx(n.s) + n.px; n.z = n.s; n.yaw = Math.atan(dcx(n.s)) + (n.dir > 0 ? 0 : Math.PI) + n.rot; n.on = !(this.vazia && n.dir > 0) && (emBR(n.s) ? Math.abs(n.s - BR) < 1100 : emSP(n.s) ? Math.abs(n.s - SP) < 560 : Math.abs(n.s) < LEN - 22); }
  step(h, d, onHit) {
    const pu = uOf(d.x, d.z);
    for (const n of this.list) {
      // loop: quem fica longe para trás reaparece na outra ponta, já como outro carro
      if (Math.abs(n.s - d.z) > ALCANCE) { n.s = d.z - Math.sign(n.s - d.z) * (ALCANCE - 1); n.stop = n.px = n.rot = n.vx = n.vz = n.w = 0; n.u = this.faixa(n); while (this.list.some(o => o !== n && o.dir === n.dir && Math.abs(o.s - n.s) < 14)) n.s += Math.sign(d.z - n.s) * 15; this.veste(n, sorteia(this.ids)); }
      // freia só se tiver alguém logo à frente na mesma faixa
      const livre = (s, u, L) => { const f = (s - n.s) * n.dir; return f < 0 || f > n.len / 2 + L / 2 + 5 || Math.abs(u - n.u) > 2.2; };
      const anda = n.stop <= 0 && livre(d.z, pu, d.S.len) && this.list.every(o => o === n || o.dir !== n.dir || livre(o.s, o.u, o.len));
      n.v += clamp((anda ? this.vel(n) : 0) - n.v, -14 * h, 4 * h); n.s += n.v * n.dir * h; n.giro += n.v * h / n.r;
      const fechado = n.dir > 0 && n.s > DESVIO.s0 - 45 && n.s < DESVIO.s1, alvo = fechado ? -FAIXA[0] : this.faixa(n); n.u += clamp(alvo - n.u, -1.6 * h, 1.6 * h) * Math.min(1, n.v / 5);
      this.empurra(n, h); this.put(n); if (n.on) this.bate(n, d, onHit);
    }
    this.superStep(h, d, pu, onHit);
  }
  empurra(n, h) { // empurrão da batida: escorrega, para e volta para a faixa
    if (n.stop > 0) { n.stop -= h; const f = 1 - Math.min(1, h * 2.6); n.vx *= f; n.vz *= f; n.w *= f; n.px = clamp(n.px + n.vx * h, -3, 3); n.s += n.vz * h; n.rot = clamp(n.rot + n.w * h, -.5, .5); } else { const f = 1 - Math.min(1, h * n.v * .16); n.px *= f; n.rot *= f; } }
  // batida entre o jogador (d) e outro carro (n): devolve a força, ou 0
  bate(n, d, onHit) {
    const dx = d.x - n.x, dz = d.z - n.z; if (dx * dx + dz * dz > 64) return 0; // longe: nem testa
    const sa = Math.sin(d.yaw), ca = Math.cos(d.yaw), sb = Math.sin(n.yaw), cb = Math.cos(n.yaw), ra = d.S.half, rb = n.half, ea = d.S.len / 2 - ra, eb = n.len / 2 - rb; let m = null;
    for (const p of [ea, 0, -ea]) for (const q of [eb, eb / 3, -eb / 3, -eb]) { const bx = n.x + sb * q, bz = n.z + cb * q, ex = d.x + sa * p - bx, ez = d.z + ca * p - bz, D = Math.hypot(ex, ez) || 1, o = ra + rb - D; if (o > 0 && (!m || o > m.o)) m = { o, nx: ex / D, nz: ez / D, x: bx + ex / D * rb, z: bz + ez / D * rb }; }
    if (!m) return 0; const f = d.bump(m.x, m.z, m.nx, m.nz, m.o, onHit, sb * n.v, cb * n.v, .55); if (f > 0) { n.vx = (n.vx || 0) - m.nx * f * .5; n.vz = (n.vz || 0) - m.nz * f * .5; n.w = (n.w || 0) + clamp(((m.z - n.z) * -m.nx + (m.x - n.x) * m.nz) * f * .08, -1.2, 1.2); } n.stop = 2.5; if (!n.drive) n.v = 0; return f;
  }
  // Avenida Brasil: de tempos em tempos um superesportivo passa voando na faixa da esquerda
  superStep(h, d, pu, onHit) {
    const n = this.sup; if (!n) return; if (!emBR(d.z)) { if (n.on) { n.on = false; n.g.visible = false; } return; }
    if (!n.on) { if ((n.espera -= h) > 0) return; const l = SUPER.filter(id => this.ids.includes(id)); if (!l.length) return; this.veste(n, l[n.k++ % l.length]); n.dir = Math.random() < .65 === Math.cos(d.yaw) > 0 ? 1 : -1; const atras = Math.cos(d.yaw) * n.dir > 0 && d.speed < 50; n.s = d.z - n.dir * (atras ? 260 : 420); n.v = 58 + Math.random() * 10; n.u = -n.dir * EXPRESSA; n.px = n.vx = n.vz = n.w = n.rot = n.stop = 0; n.on = true; }
    const f = (d.z - n.s) * n.dir, perto = f > 0 && f < 75 && Math.sign(pu) === -n.dir, trava = perto && f < 14 && Math.abs(pu - n.u) < 2; // jogador na frente: troca de faixa; sem espaço, freia
    const alvo = -n.dir * (perto && Math.abs(Math.abs(pu) - EXPRESSA) < 2.4 ? EXPRESSA + 3.6 : EXPRESSA), top = n.stop > 0 ? 0 : trava ? d.speed : 64; n.v += clamp(top - n.v, -16 * h, 9 * h); n.s += n.v * n.dir * h; n.giro += n.v * h / n.r; const du = clamp(alvo - n.u, -5 * h, 5 * h); n.u += du; this.empurra(n, h); n.rot += (clamp(du / h / Math.max(n.v, 8), -.12, .12) * n.dir - n.rot) * Math.min(1, h * 6) * (n.stop > 0 ? 0 : 1);
    const ok = Math.abs(n.s - BR) < 1100 && Math.abs(n.s - d.z) < 480; this.put(n); n.on = ok; if (!ok) { n.g.visible = false; n.espera = 9 + Math.random() * 12; return; } this.bate(n, d, onHit);
  }
  draw(z, vis = 700) { for (const n of this.sup?.on ? [...this.list, this.sup] : this.list) { n.g.visible = n.on && Math.abs(n.z - z) < vis; if (!n.g.visible) continue; n.g.position.set(n.x, 0, n.z); n.g.rotation.y = n.yaw; for (const r of n.g.userData.rodas) r.rotation.x = n.giro % 6.2832; } }
}
