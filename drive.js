// Direção arcade no estilo Underground 2: o volante pede um giro, o pneu segura, e o freio de mão abre uma derrapagem com ângulo controlado.
import { heightAt, groundType, LAKE, uOf, LEN } from './world.js';
import { cx, dcx, SP, SP_LEN, emSP, BR, BR_LEN, emBR, BA, BA_LEN, emBA } from './env.js';
import { IDS, SPECS, setupOf } from './car.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, G = 9.81, STEPS = [.2, .36, .55, .77, 1.03];
const GRIP = { asfalto: [1, 0], 'calçada': [.95, .1], grama: [.72, .9], areia: [.62, 1.7], mar: [.5, 5] }; // aderência e arrasto (m/s²)
const CHUVA = .15; // quanto a aderência cai com o asfalto molhado
const CURVA = 1; // quanto o carro vira a mais em alta: 0 = realista, 1 = arcade, 1.4 = kart

export class Drive {
  constructor() { this.car(SPECS.fiat_bravo, setupOf('fiat_bravo')); this.sens = 1; this.molhado = 0; this.modoDrift = false; this.forca = 1; this.reset(9, -330, 0); }
  car(spec, set, geo) { this.S = spec; this.set = set; this.geo = geo; this.P = IDS.map(i => { const a = spec[i[0]]; return [(i[1] === 'L' ? 1 : -1) * a[0], a[1], a[2]]; }); this.L = spec.F[1] - spec.R[1]; }
  reset(u, s, rot = 0) { Object.assign(this, { x: u + cx(s), z: s, yaw: Math.atan(dcx(s)) + rot, vx: 0, vz: 0, r: 0, steer: 0, st: 0, dr: 0, thr: 0, brk: 0, gear: 1, rpm: 900, shift: 0, vh: 0, pitch: 0, vp: 0, roll: 0, vr: 0, ax: 0, ay: 0, spin: [0, 0, 0, 0], slip: 0, slipF: 0, burn: 0, edge: 0, acc: 0, wy: [0, 0, 0, 0], ground: 'asfalto', hb: false, braking: false }); this.y = heightAt(this.x, this.z); this.wy.fill(this.y); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get vf() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
  step(dt, inp, world, onHit) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= 1 / 120) { this.acc -= 1 / 120; this.sub(1 / 120, inp, world, onHit); } }
  sub(h, inp, world, onHit) {
    const S = this.S, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let vf = this.vx * sn + this.vz * cs, vl = this.vx * cs - this.vz * sn; const sp = Math.abs(vf), low = this.set.low;
    const type = this.ground = groundType(this.x, this.z), [mu0, drag] = GRIP[type], mu = mu0 * (1 - CHUVA * this.molhado * (mu0 > .9 ? 1 : .4)), dri = this.modoDrift, solto = Math.max(S.solto || 0, dri ? .72 : 0), cam = Math.max(0, this.set.camF - 5, this.set.camR - 5), grip = S.grip * mu * (1 + low * .05 - cam * .006), soft = mu < .8;
    // pedais
    let wantT = 0, wantB = 0, rev = this.gear === -1; if (inp.up > 0) { if (vf < -1) wantB = inp.up; else { wantT = inp.up; rev = false; } } if (inp.down > 0) { if (vf > 1) wantB = inp.down; else if (!wantT) { wantT = inp.down; rev = true; } } if (rev !== (this.gear === -1) && wantT > 0) this.gear = rev ? -1 : 1;
    this.thr += clamp(wantT - this.thr, -h * 8, h * 6); this.brk += clamp(wantB - this.brk, -h * 10, h * 7); this.hb = !!inp.hand; this.braking = this.brk > .05;
    // volante leve: responde na hora ao toque na tecla e volta macio para o centro
    const fast = clamp(sp / 55, 0, 1), solta = Math.abs(inp.steer) < Math.abs(this.st) && inp.steer * this.st >= 0, resp = (solta ? 9 : 16 - fast * 3) * (.55 + .45 * this.sens); this.st += (inp.steer - this.st) * (1 - Math.exp(-resp * h)); if (!inp.steer && Math.abs(this.st) < .004) this.st = 0;
    // câmbio
    const vm = S.vmax, top = this.gear > 0 ? STEPS[this.gear - 1] * vm : .2 * vm, bot = this.gear > 1 ? STEPS[this.gear - 2] * vm : 0; if (this.shift > 0) this.shift -= h;
    if (this.gear > 0 && this.shift <= 0) { if (sp > top * .985 && this.gear < 5) { this.gear++; this.shift = .16; } else if (this.gear > 1 && sp < bot * (this.thr > .7 ? .86 : .68)) { this.gear--; this.shift = .1; } }
    const k = clamp(sp / top, 0, 1.04), launch = this.gear === 1 || rev ? this.thr * clamp(1 - sp / (vm * .12), 0, 1) : 0; const tr = 900 + 5400 * Math.max(k, launch * .62, this.burn * .8); this.rpm += (tr - this.rpm) * Math.min(1, h * (this.shift > 0 ? 11 : 18));
    // motor: arrancada firme, cada marcha enche até a troca
    const curve = .82 + .3 * Math.sin(clamp(k, 0, 1) * 2.35), cap = S.a0 * (.45 + .55 * mu); let pull = Math.min(cap, S.pm / Math.max(sp, 4)) * curve * this.thr; if (this.shift > 0) pull *= .25; pull *= this.forca; if (dri && this.dr > .2) pull *= 1.18; if (rev) pull = sp < 11 ? -S.a0 * .6 * this.thr * this.forca : 0;
    this.burn = Math.max(0, this.burn - h * 2.2); if (!rev && this.thr > .85 && sp < 7 + S.pm / 40 && S.pm > 100 && !soft) this.burn = Math.min(1, this.burn + h * 5 * (1 - sp / (7 + S.pm / 40)) * S.pm / 150); if (this.hb && this.thr > .5 && sp < 6 && S.pm > 60) this.burn = 1;
    const air = S.pm * .94 / (vm * vm * vm) * vf * sp, hold = clamp(vf * 1.5, -1, 1); let a = pull - air - hold * (.16 + drag * (.4 + Math.min(1, sp / 14))) - (this.thr < .05 ? hold * 1.5 : 0) - this.brk * hold * 11.5 * (.5 + .5 * mu) * (1 + low * .04) - (this.hb ? hold * (this.thr > .3 ? 2 : 3.4) : 0);
    // derrapagem
    const beta = sp > 2.5 && vf > 0 ? -Math.atan2(vl, vf) : 0; // positivo: o bico aponta para a esquerda do movimento
    if (this.hb && vf > 6) this.dr = Math.min(1, this.dr + h * 6); else { const calm = Math.abs(this.st) < .15 || beta * this.st < 0; this.dr = Math.max(0, this.dr - h * (sp < 6 ? 4 : Math.abs(beta) < .12 ? 3.2 : calm ? 1.5 : this.thr > .4 ? .42 : 1.1)); }
    if (solto && vf > 7 && !rev) this.dr = Math.max(this.dr, solto * Math.abs(this.st) * (.35 + .65 * this.thr)); // carros de drift (RX-7) e o Modo Drift (tecla X) soltam a traseira sem o freio de mão
    const cola = 1 + CURVA * (clamp((sp - 12) / 16, 0, 1) + .45 * clamp((sp - 28) / 25, 0, 1)) * (soft ? .3 : 1), D = this.dr, aMax = grip * G * (1 + (cola - 1) * (1 - D)), v = Math.max(sp, .1), dirS = vf < -.3 ? -1 : 1;
    const Rmin = 4.7, rGrip = Math.min(v / Rmin, aMax / Math.max(v, 3)) * this.st * dirS; // giro pedido com aderência
    const want = clamp(this.st, -1, 1) * (.62 + (this.hb ? .16 : 0)) * clamp(sp / 9, 0, 1), path = clamp(vl * 5, -aMax * .8, aMax * .8) / Math.max(v, 6) * -1, rDrift = clamp(path + (want - beta) * 3.4, -2.6, 2.6);
    const rt = rGrip * (1 - D) + rDrift * D; this.r += (rt - this.r) * Math.min(1, h * S.turn * (1.4 + D * .5) * (1 + low * .15) * (1.9 - fast * .3)); if (sp < .4) this.r *= 1 - h * 12;
    // aderência lateral: puxa a velocidade para onde o bico aponta
    const latMax = aMax * (1.28 - D * .5), ay = clamp(-vl * (22 - D * 18.2), -latMax, latMax) ; const slide = Math.abs(vl) * D; a += D * this.thr * Math.min(5, slide * .55) * (rev ? 0 : 1);
    if (sp < .6 && this.thr < .02) { a = 0; vf *= 1 - Math.min(1, h * 9); } const vf0 = vf; vf += a * h; if (vf0 * vf < 0 && this.thr < .05) vf = 0; vl += ay * h; if (Math.abs(vl) < .002) vl = 0;
    const latA = this.r * vf + ay * .15; this.ax += ((vf - vf0) / h - this.ax) * Math.min(1, h * 12); this.ay += (latA - this.ay) * Math.min(1, h * 11);
    this.vx = vf * sn + vl * cs; this.vz = vf * cs - vl * sn; this.yaw += this.r * h; this.x += this.vx * h; this.z += this.vz * h;
    const grd = Math.atan(this.L * this.r / Math.max(v, 3)) * dirS, vis = D > .05 ? grd * (1 - D) + (-beta * .85 + this.st * .22) * D : grd; this.steer += (clamp(vis * (sp < 3 ? 0 : 1) + (sp < 3 ? this.st * .5 : 0), -.62, .62) - this.steer) * Math.min(1, h * 16);
    this.slip = clamp((Math.abs(vl) - 1.1) / 5, 0, 1) * clamp(sp / 6, 0, 1); if (this.hb && sp > 4) this.slip = Math.max(this.slip, .5); this.slip = Math.max(this.slip, this.burn * .8); this.slipF = this.brk > .9 && sp > 16 ? .32 : 0;
    this.limits(h); this.collide(world, onHit); this.body(h, vf);
  }
  limits(h) { // bordas macias: o carro perde força e volta para a orla
    const u = uOf(this.x, this.z), s = this.z; let e = 0; const push = (dx, dz, d, w) => { const k = clamp(d / w, 0, 1); e = Math.max(e, k); const vn = this.vx * dx + this.vz * dz; if (vn < 0) { const q = Math.min(1, h * (1 + k * 9)); this.vx -= vn * dx * q; this.vz -= vn * dz * q; } this.vx += dx * k * 9 * h; this.vz += dz * k * 9 * h; if (d > w) { this.x += dx * (d - w); this.z += dz * (d - w); } };
    if (emBA(s)) { const d = s - BA; if (d > BA_LEN) push(0, -1, d - BA_LEN, 5); if (d < -BA_LEN) push(0, 1, -BA_LEN - d, 5); if (u > BA_LEN) push(-1, 0, u - BA_LEN, 5); if (u < -BA_LEN) push(1, 0, -BA_LEN - u, 5); this.edge = e; return; } // bairro
    if (emBR(s)) { const d = s - BR; if (d > BR_LEN) push(0, -1, d - BR_LEN, 14); if (d < -BR_LEN) push(0, 1, -BR_LEN - d, 14); const uM = Math.abs(d + 40) < 20 ? 56 : 36; if (u > uM) push(-1, 0, u - uM, 6); if (u < -36) push(1, 0, -36 - u, 6); this.edge = e; return; } // Avenida Brasil
    if (emSP(s)) { const d = s - SP; if (d > SP_LEN) push(0, -1, d - SP_LEN, 14); if (d < -SP_LEN) push(0, 1, -SP_LEN - d, 14); if (u > 70) push(-1, 0, u - 70, 6); if (u < -70) push(1, 0, -70 - u, 6); this.edge = e; return; } // Paulista
    if (s > LEN + 52) push(0, -1, s - LEN - 52, 14); if (s < -LEN - 52) push(0, 1, -LEN - 52 - s, 14); if (u > 143) push(-1, 0, u - 143, 9); if (u < -64) push(1, 0, -64 - u, 6);
    const du = (u - LAKE.u) / (LAKE.a + 1.7), ds = (s - LAKE.s) / (LAKE.b + 1.7), d = Math.hypot(du, ds); if (d < 1) { let nx = du / (LAKE.a), nz = ds / (LAKE.b); const n = Math.hypot(nx, nz) || 1; nx /= n; nz /= n; this.x += nx * (1 - d) * 4; this.z += nz * (1 - d) * 4; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.2; this.vz -= vn * nz * 1.2; } } this.edge = e;
  }
  // empurrão de colisão com qualquer coisa: parede (vo = 0) ou outro carro (vo = velocidade dele, share = fração que sobra para nós)
  bump(px, pz, nx, nz, dep, onHit, ovx = 0, ovz = 0, share = 1) { this.x += nx * dep; this.z += nz * dep; const vn = (this.vx - ovx) * nx + (this.vz - ovz) * nz; if (vn >= 0) return 0; const j = -(1.22) * vn * share; this.vx += j * nx; this.vz += j * nz; const rx = px - this.x, rz = pz - this.z, rn = rz * nx - rx * nz; this.r += clamp(rn * j * .16, -.9, .9); const f = 1 - Math.min(.05, -vn * .004); this.vx *= f; this.vz *= f; if (-vn > 1.2) onHit?.(-vn, px, pz); return -vn; }
  collide(world, onHit) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), R = this.S.half, e = this.S.len / 2 - R; for (const o of [e, 0, -e]) { const px = this.x + sn * o, pz = this.z + cs * o; for (const c of world.near(pz)) { const dx = px - c.x, dz = pz - c.z; if (c.r) { const d = Math.hypot(dx, dz), m = c.r + R; if (d < m && d > 1e-4) this.bump(c.x + dx / d * c.r, c.z + dz / d * c.r, dx / d, dz / d, m - d, onHit); } else { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d > R) continue; let dep; if (d < 1e-5) { const a = c.hw - Math.abs(lx), b = c.hd - Math.abs(lz); if (a < b) { ex = Math.sign(lx) || 1; ez = 0; dep = a + R; } else { ex = 0; ez = Math.sign(lz) || 1; dep = b + R; } } else { ex /= d; ez /= d; dep = R - d; } const nx = ex * c.c + ez * c.s, nz = -ex * c.s + ez * c.c; this.bump(px - nx * R, pz - nz * R, nx, nz, dep, onHit); } } }
  }
  body(h, vf) { // suspensão: rebaixado fica mais firme; bico sobe na arrancada, mergulha na freada e o carro inclina na curva
    const S = this.S, st = (1 + this.set.low * .9) / S.soft, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), y = this.wy, P = this.P; let avg = 0; const rough = this.ground === 'areia' || this.ground === 'grama';
    for (let i = 0; i < 4; i++) { const [a, b, R] = P[i], X = this.x + cs * a + sn * b, Z = this.z - sn * a + cs * b, t = heightAt(X, Z) + (rough ? Math.sin(X * 2.1) * Math.sin(Z * 1.7) * .022 : 0); y[i] += (t - y[i]) * Math.min(1, h * 45); avg += y[i] / 4; const v = i > 1 && this.hb ? 0 : vf / R + (i > 1 ? this.burn * 42 : 0); this.spin[i] += v * h; }
    const f = 1 / (1 + this.set.low * .55), tp = (y[2] + y[3] - y[0] - y[1]) / 2 / this.L - clamp(this.ax, -12, 10) * .0056 * S.soft * f, tr = (y[0] + y[2] - y[1] - y[3]) / 2 / (P[0][0] * 2) + clamp(this.ay, -13, 13) * .0062 * S.soft * f;
    this.vh += ((avg - this.y) * 150 * st - this.vh * 12.5 * Math.sqrt(st)) * h; this.y += this.vh * h; this.vp += ((tp - this.pitch) * 95 * st - this.vp * 10.5 * Math.sqrt(st)) * h; this.pitch += this.vp * h; this.vr += ((tr - this.roll) * 90 * st - this.vr * 10.5 * Math.sqrt(st)) * h; this.roll += this.vr * h; this.y = clamp(this.y, avg - .05 * (1 - this.set.low * .5), avg + .3);
  }
  apply(car) { car.root.position.set(this.x, 0, this.z); car.root.rotation.y = this.yaw; car.pose(this.y, this.pitch, this.roll, this.wy, this.steer, this.spin, this.st); }
}
