// Corrida ponto a ponto na Orla: jogador contra um rival com potência parecida. O rival usa a mesma física do jogador (js/drive.js).
import * as THREE from 'three';
import { canvasTex } from './tex.js';
import { cx, dcx } from './env.js';
import { heightAt, uOf, mergeParts } from './world.js';
import { SPECS, STAGES, cvDe, comMotor, setupOf } from './car.js';
import { Drive } from './drive.js';
import { makeCar } from './traffic.js';
import { daRua } from './frota.js';

export const LARGADA = -1740, CHEGADA = -240; // posição na avenida, em metros
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, CORES = ['#e8a20f', '#0f3f86', '#7fae1c', '#c9480f', '#f1f1ee', '#3a1f5c'];

// rival: entre os carros da lista, sorteia um dos três com potência mais próxima; se faltar força, ganha o Stage que chegar mais perto
export function escolheRival(ids, id, cv) { return ids.filter(q => q !== id).map(q => { const m = STAGES.map((_, k) => k).reduce((a, b) => Math.abs(cvDe(q, b) - cv) < Math.abs(cvDe(q, a) - cv) ? b : a); return { id: q, motor: m, dif: Math.abs(cvDe(q, m) - cv) }; }).sort((a, b) => a.dif - b.dif)[Math.floor(Math.random() * 3)]; }

export function makeCorrida(scene, M, world, traffic) {
  const g = new THREE.Group(), ids = M ? daRua(M).filter(id => !SPECS[id].leve) : []; g.visible = false; scene.add(g);
  for (const [s, t] of [[LARGADA + 8, 'LARGADA'], [CHEGADA, 'CHEGADA']]) { const a = new THREE.Group(), fim = t === 'CHEGADA'; a.position.set(cx(s), 0, s); a.rotation.y = Math.atan(dcx(s)); const p = [-15.4, -2.4].map(u => [new THREE.BoxGeometry(.34, 5.6, .34), '#e9e6dd', u, 2.8, 0]); p.push([new THREE.BoxGeometry(13.4, .16, .3), '#e9e6dd', -8.9, 5.55, 0], [new THREE.BoxGeometry(13.4, .16, .3), '#e9e6dd', -8.9, 4.15, 0]); const q = new THREE.Mesh(mergeParts(p), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 })); q.castShadow = true; a.add(q);
    const tx = canvasTex(1024, 112, (c, w, h) => { c.fillStyle = fim ? '#13232e' : '#1c6b43'; c.fillRect(0, 0, w, h); if (fim) for (let i = 0; i < 40; i++) for (let k = 0; k < 4; k++) if ((i < 9 || i > 27) && (i + k) % 2) { c.fillStyle = '#f4f1e8'; c.fillRect(i * 28, k * 28, 28, 28); } c.fillStyle = '#fff'; c.font = '900 84px Archivo, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 5); }), f = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.3).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: tx, roughness: .6 })); f.position.set(-8.9, 4.85, -.17); a.add(f); const v = f.clone(); v.rotation.y = Math.PI; v.position.z = .17; a.add(v);
    const l = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 1.6).rotateX(-Math.PI / 2).translate(-8.9, .016, fim ? 0 : -3), new THREE.MeshStandardMaterial({ map: canvasTex(512, 64, (c, w, h) => { for (let i = 0; i < 32; i++) for (let k = 0; k < 4; k++) { c.fillStyle = (i + k) % 2 ? '#1a1b1d' : '#ece9e0'; c.fillRect(i * 16, k * 16, 16, 16); } }), roughness: .7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); l.receiveShadow = true; a.add(l); g.add(a); }
  const r = { half: .9, len: 4.3, drive: null, g: null }, c = { on: false, fase: '', t: 0, tempo: 0, rival: null, get pode() { return ids.length > 1; }, get carro() { return r; },
    comeca(d, id, cv) { // alinha os dois no grid
      c.sai(); const e = c.rival = escolheRival(ids, id, cv), S = SPECS[e.id]; r.id = e.id; r.S = S; r.half = S.half; r.len = S.len; r.g = makeCar(M, e.id, S.fixa ? '#ffffff' : CORES[Math.floor(Math.random() * CORES.length)]); scene.add(r.g); r.raio = r.g.userData.rodas[0]?.position.y || .33;
      r.drive = new Drive(); const k = .94 + Math.random() * .06, P = d.S; r.drive.car({ ...comMotor(S, e.motor), pm: P.pm * k, a0: P.a0 * k, vmax: P.vmax * (.97 + k * .03), solto: 0 }, setupOf(e.id)); // mesmo nível do jogador, um tico abaixo: quem pilota melhor ganha
      r.drive.reset(-6, LARGADA, 0); d.reset(-11, LARGADA, 0); r.lado = -6.4; Object.assign(c, { on: true, fase: 'grid', t: 3.6, tempo: 0, venceu: null }); g.visible = true; traffic.vazia = true; traffic.fill(d.z); c.põe(); },
    sai() { if (r.g) { scene.remove(r.g); r.g.userData.tinta.dispose(); r.g = null; } c.on = false; c.fase = ''; g.visible = false; if (traffic.vazia) traffic.vazia = false; },
    põe() { const q = r.drive; r.x = q.x; r.z = q.z; r.yaw = q.yaw; r.v = q.vf; r.g.position.set(q.x, q.y, q.z); r.g.rotation.set(q.pitch, q.yaw, q.roll, 'YXZ'); for (const w of r.g.userData.rodas) w.rotation.x = q.spin[0] % 6.2832; },
    // devolve o que mudou neste quadro: { conta: 3|2|1|0 } ou { fim: true|false }
    step(h, d, onHit) {
      if (!c.on) return null; const q = r.drive; let ev = null;
      if (c.fase === 'grid') { const a = Math.ceil(c.t); c.t -= h; const b = Math.ceil(c.t); if (a !== b) { ev = { conta: Math.max(0, b) }; if (b <= 0) c.fase = 'vai'; } }
      if (c.fase === 'vai') c.tempo += h; const solto = c.fase !== 'grid';
      // piloto: mira um ponto à frente na faixa, desvia do jogador e alivia um pouco quando abre muita vantagem
      const pu = uOf(d.x, d.z), f = d.z - q.z; if (Math.abs(f) < 22 && Math.abs(pu - r.lado) < 2.4 && f > -5) r.lado = pu < -8.9 ? -5.6 : -11.8; const olha = 9 + q.speed * .55, zs = q.z + olha, alvo = Math.atan2(r.lado + cx(zs) - q.x, olha), dy = Math.atan2(Math.sin(alvo - q.yaw), Math.cos(alvo - q.yaw)), chegou = q.z > CHEGADA + 30, gas = f < -55 ? .82 : 1;
      q.step(h, { up: solto && !chegou ? gas : 0, down: chegou && q.vf > 3 ? .8 : 0, steer: clamp(dy * 5, -1, 1), hand: !solto }, world); r.x = q.x; r.z = q.z; r.yaw = q.yaw; r.v = q.vf; r.vx = r.vz = r.w = 0; if (traffic.bate(r, d, onHit) > 0) { q.vx += r.vx; q.vz += r.vz; } c.põe();
      if (c.fase === 'vai') { if (d.z > CHEGADA || q.z > CHEGADA) { c.venceu = d.z >= q.z; c.fase = 'fim'; ev = { fim: c.venceu }; } else c.posicao = d.z >= q.z ? 1 : 2; }
      if (c.fase === 'fim' && Math.abs(d.z - q.z) > 400) r.g.visible = false; return ev; } };
  return c;
}
