// Texturas procedurais: tudo é desenhado aqui, sem imagens externas.
import * as THREE from 'three';

export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const PERM = (() => { const r = rng(7), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
const hash = (x, y, s) => PERM[(x * 73 + y * 1987 + s * 9176) & 65535];
export function noise(u, v, per, s = 0) { // ruído de valor que repete a cada "per"
  const x = u * per, y = v * per, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const m = n => ((n % per) + per) % per, a = m(xi), b = m(xi + 1), c = m(yi), d = m(yi + 1);
  return lerp(lerp(hash(a, c, s), hash(b, c, s), sx), lerp(hash(a, d, s), hash(b, d, s), sx), sy);
}
export function fbm(u, v, per, oct = 4, s = 0) { let a = .5, t = 0, n = 0; for (let i = 0; i < oct; i++) { t += a * noise(u, v, per << i, s + i); n += a; a *= .5; } return t / n; }

let ANISO = 8; export const setAniso = a => { ANISO = a; };
function finish(t, srgb, rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.repeat.set(rep, rep); t.needsUpdate = true; return t; }
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export const canvasTex = (w, h, draw, srgb = true) => finish(new THREE.CanvasTexture(canvas(w, h, draw)), srgb);

// fn(u,v) devolve [r,g,b (0..1 sRGB), rugosidade, altura]; gera cor, rugosidade e relevo
export function surface(n, fn, bump = 2) {
  const col = new Uint8Array(n * n * 4), orm = new Uint8Array(n * n * 4), nor = new Uint8Array(n * n * 4), H = new Float32Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const p = fn((x + .5) / n, (y + .5) / n), k = i * 4; col[k] = clamp(p[0]) * 255; col[k + 1] = clamp(p[1]) * 255; col[k + 2] = clamp(p[2]) * 255; col[k + 3] = 255; orm[k] = 255; orm[k + 1] = clamp(p[3]) * 255; orm[k + 2] = 0; orm[k + 3] = 255; H[i] = p[4]; }
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const l = H[y * n + (x + n - 1) % n], r = H[y * n + (x + 1) % n], d = H[((y + n - 1) % n) * n + x], u = H[((y + 1) % n) * n + x]; let a = (l - r) * bump, b = (d - u) * bump; const q = 1 / Math.hypot(a, b, 1), k = i * 4; nor[k] = (a * q * .5 + .5) * 255; nor[k + 1] = (b * q * .5 + .5) * 255; nor[k + 2] = (q * .5 + .5) * 255; nor[k + 3] = 255; }
  const mk = (d, s) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return finish(t, s); };
  return { map: mk(col, true), roughnessMap: mk(orm, false), normalMap: mk(nor, false) };
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function makeTextures() {
  const T = {};
  T.asphalt = surface(512, (u, v) => { // brita aparente, trincas finas e manchas de óleo
    const g = noise(u, v, 256, 3), g2 = noise(u, v, 128, 5), big = fbm(u, v, 4, 4, 9), w = fbm(u, v, 6, 3, 20) * .12, cr = Math.abs(noise(u + w, v + w * .7, 5, 31) - .5), crack = smooth(.012, .0, cr) * smooth(.58, .75, noise(u, v, 3, 40));
    let c = .285 + (g - .5) * .16 + (g2 - .5) * .07 + (big - .5) * .1; c -= crack * .16; const chip = g > .93 ? .13 : 0;
    return [c + chip, c * .985 + chip, c * .96 + chip, .83 + (g - .5) * .2 - (big < .38 ? .08 : 0), g * .55 + g2 * .35 - crack * .9]; }, 1.5);
  T.concrete = surface(256, (u, v) => { const g = noise(u, v, 128, 1), b = fbm(u, v, 4, 5, 2), c = .62 + (g - .5) * .08 + (b - .5) * .2; return [c, c * .975, c * .93, .86 + (g - .5) * .1, g * .3 + b]; }, 1.2);
  T.plaster = surface(256, (u, v) => { const g = noise(u, v, 128, 11), b = fbm(u, v, 4, 5, 12), st = fbm(u, v * .12 + .1, 16, 3, 50), c = .93 + (g - .5) * .035 - smooth(.55, .8, b) * .06 - smooth(.6, .85, st) * .06; return [c, c * .99, c * .97, .84, g * .25 + b * .6]; }, 1);
  T.grass = surface(512, (u, v) => { const g = noise(u, v, 256, 21), g2 = noise(u, v, 128, 22), b = fbm(u, v, 5, 5, 23), dry = smooth(.52, .75, b); let c = mix3([.2, .29, .09], [.44, .4, .19], dry); const k = .62 + g * .5 + g2 * .25; return [c[0] * k, c[1] * k, c[2] * k, .95, g + g2 * .8]; }, 2.2);
  T.sand = surface(512, (u, v) => { const g = noise(u, v, 256, 61), b = fbm(u, v, 5, 5, 62), w = fbm(u, v, 3, 3, 63), rip = Math.sin((v * 34 + w * 5) * 6.2832) * .5 + .5, foot = smooth(.62, .74, noise(u, v, 24, 66)); const c = .8 + (g - .5) * .09 + (b - .5) * .1 - foot * .05; return [c, c * .885, c * .72, .93, rip * .35 * b + g * .22 - foot * .55 + b * .8]; }, 2.6);
  T.paver = surface(1024, (u, v) => { // calçadão em pedra portuguesa: pedrinhas irregulares claras com faixas largas em cinza
    const n = 54, x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9, id = 0, px = 0, py = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const m = (xi + i + n) % n, q = (yi + j + n) % n, cx = xi + i + .16 + hash(m, q, 71) * .68, cy = yi + j + .16 + hash(m, q, 72) * .68, d = Math.max(Math.abs(cx - x), Math.abs(cy - y)) * .45 + Math.hypot(cx - x, cy - y) * .55; if (d < a) { b = a; a = d; id = hash(m, q, 73); px = cx / n; py = cy / n; } else if (d < b) b = d; }
    const gap = smooth(.02, .11, b - a), w = (((py + .13 * Math.sin(px * 6.2832)) * 2) % 1 + 1) % 1, dark = w < .3, c = dark ? [.40, .415, .44] : [.84, .805, .74], g = noise(u, v, 256, 74), big = fbm(u, v, 4, 4, 75), k = (.8 + id * .26 + (g - .5) * .08 + (big - .5) * .16), mort = [.60, .565, .51], o = [0, 1, 2].map(i => lerp(mort[i] * .85, c[i] * k, gap));
    return [...o, .7 + id * .15 + (1 - gap) * .12, gap * .7 + id * .2 + g * .06]; }, 1.7);
  T.sidewalk = surface(512, (u, v) => { const n = 8, x = u * n, y = v * n, fx = x - Math.floor(x), fy = y - Math.floor(y), j = Math.min(fx, 1 - fx, fy, 1 - fy), gap = smooth(0, .03, j), r = hash(Math.floor(x), Math.floor(y), 81), g = noise(u, v, 256, 82), b = fbm(u, v, 4, 5, 83), c = (.63 + r * .06 + (g - .5) * .07 + (b - .5) * .14) * lerp(.6, 1, gap); return [c, c * .965, c * .9, .85, gap * .7 + g * .12]; }, 2);
  T.cycle = surface(256, (u, v) => { const g = noise(u, v, 128, 91), b = fbm(u, v, 4, 5, 92), k = .82 + g * .16 + (b - .5) * .35; return [.56 * k, .27 * k, .2 * k, .88, g * .5 + b]; }, 1.2);
  T.wood = surface(256, (u, v) => { const n = 6, x = u * n, f = x - Math.floor(x), gap = smooth(0, .05, Math.min(f, 1 - f)), r = hash(Math.floor(x), 3, 101), gr = noise(u * 8 % 1, v, 64, 102) * .5 + noise(u, v * .25, 128, 103) * .5, k = (.7 + r * .3 + (gr - .5) * .4) * lerp(.4, 1, gap); return [.52 * k, .36 * k, .23 * k, .72, gap + gr * .3]; }, 2);
  T.roof = surface(256, (u, v) => { const n = 8, x = u * n, y = v * n, f = x - Math.floor(x), h = Math.sin(f * Math.PI), ry = y - Math.floor(y), r = hash(Math.floor(x), Math.floor(y), 111), g = noise(u, v, 128, 112), k = .55 + h * .4 + (r - .5) * .22 + (g - .5) * .15 - (ry < .08 ? .25 : 0); return [.66 * k, .33 * k, .21 * k, .85, h * 1.6 + ry * .7]; }, 3.5);
  T.thatch = surface(256, (u, v) => { const g = noise(u, v * .12, 128, 121), b = fbm(u, v, 4, 4, 122), ly = (v * 5) % 1, k = .5 + g * .55 + (b - .5) * .3 - (ly < .1 ? .22 : 0); return [.62 * k, .49 * k, .31 * k, .96, g + ly]; }, 3);
  T.bark = surface(256, (u, v) => { const n = 10, y = v * n + Math.sin(u * 6.2832) * .15, r = y - Math.floor(y), g = noise(u, v, 64, 131), k = .72 + g * .4 - (r < .16 ? .28 : 0); return [.56 * k, .5 * k, .43 * k, .93, r * 1.2 + g * .5]; }, 3);
  T.tile = surface(512, (u, v) => { // pastilhas azuis dos Arcos
    const n = 40, x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, gap = smooth(.02, .1, Math.min(fx, 1 - fx, fy, 1 - fy)), r = hash(ix, iy, 141), r2 = hash(ix, iy, 142), c = mix3([.20, .22, .50], [.38, .41, .72], r); const k = .85 + r2 * .25; return gap < .5 ? [.6, .63, .66, .8, 0] : [c[0] * k, c[1] * k, c[2] * k, .16 + r2 * .14, gap + r * .2]; }, 1.3);
  T.water = surface(512, (u, v) => { const a = fbm(u, v, 6, 5, 151), b = 1 - Math.abs(fbm(u + .3, v + .6, 5, 5, 152) * 2 - 1); return [1, 1, 1, 1, a * .5 + b * .5]; }, 9).normalMap;
  T.noise = surface(256, (u, v) => { const a = fbm(u, v, 5, 5, 161), b = fbm(u, v, 12, 4, 162), w = fbm(u, v, 4, 3, 163) * .25, c = 1 - Math.abs(noise(u + w, v + w, 14, 164) * 2 - 1); return [a, b, c, 1, 0]; }).map; T.noise.colorSpace = THREE.NoColorSpace; T.noise.needsUpdate = true;

  T.interior = canvasTex(512, 512, (g, w, h) => { // salão visto pelo vidro: teto claro, luminárias, prateleiras e silhuetas
    const r = rng(77), k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#c99a62'); k.addColorStop(.3, '#a87646'); k.addColorStop(.75, '#5d3d25'); k.addColorStop(1, '#2c1d13'); g.fillStyle = k; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = r() * w, b = 26 + r() * 60, y = 120 + r() * 60; g.fillStyle = ['#6b4327', '#8a5a34', '#4a3324', '#94704a'][i % 4]; g.fillRect(x, y, b, h - y); for (let j = 0; j < 6; j++) { g.fillStyle = ['#d9a566', '#7f9a8c', '#b4533a', '#e2cfa8'][Math.floor(r() * 4)]; g.globalAlpha = .55; g.fillRect(x + 4 + r() * (b - 14), y + 12 + j * 40, 8 + r() * 14, 20); g.globalAlpha = 1; } }
    for (let i = 0; i < 7; i++) { const x = (i + .5) * w / 7, y = 58 + (i % 2) * 16, q = g.createRadialGradient(x, y, 2, x, y, 46); q.addColorStop(0, 'rgba(255,240,205,1)'); q.addColorStop(.18, 'rgba(255,214,150,.75)'); q.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = q; g.fillRect(x - 50, y - 50, 100, 100); }
    g.fillStyle = 'rgba(24,16,11,.8)'; for (let i = 0; i < 6; i++) { const x = r() * w, y = 330 + r() * 30; g.beginPath(); g.ellipse(x, y, 11, 14, 0, 0, 7); g.fill(); g.fillRect(x - 17, y + 13, 34, 110); g.fillRect(x + 26, y + 88, 60, 9); g.fillRect(x + 50, y + 90, 7, 90); } });
  T.frond = canvasTex(256, 1024, (g, w, h) => { // folha do coqueiro: talo + folíolos com transparência
    const r = rng(5); g.clearRect(0, 0, w, h); for (let i = 0; i < 150; i++) { const t = i / 150, y = h - 20 - t * (h - 60), s = i % 2 ? 1 : -1, L = w * .5 * Math.pow(Math.sin(Math.min(1, t * .98 + .12) * Math.PI * .92), .5) * (.8 + r() * .22), c = r(); g.strokeStyle = r() < .07 ? '#a58b4c' : `rgb(${66 + c * 60 | 0},${92 + c * 50 | 0},${28 + c * 22 | 0})`; g.lineWidth = 6.2 * (1 - t * .4); g.lineCap = 'round'; const dy = -L * (.25 + t * .75); g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * .62, y + dy * .55, w / 2 + s * L * .95, y + dy * .5 + 24 * r()); g.stroke(); }
    g.strokeStyle = '#a49a55'; g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 30); g.stroke(); });
  T.frond.wrapS = T.frond.wrapT = THREE.ClampToEdgeWrapping;
  T.tuft = canvasTex(256, 256, (g, w, h) => { const r = rng(8); for (let i = 0; i < 130; i++) { const x = w * (.15 + r() * .7), L = h * (.35 + r() * .6), dx = (x - w / 2) * (.5 + r()) + (r() - .5) * 40, c = r(); g.strokeStyle = `rgb(${82 + c * 78 | 0},${98 + c * 46 | 0},${40 + c * 26 | 0})`; g.lineWidth = 2 + r() * 2.4; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + dx * .3, h - L * .6, x + dx, h - L); g.stroke(); } });
  T.leafy = canvasTex(256, 256, (g, w, h) => { const r = rng(12); for (let i = 0; i < 620; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * w * .44, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, c = r(); g.fillStyle = `rgb(${44 + c * 60 | 0},${70 + c * 62 | 0},${26 + c * 26 | 0})`; g.beginPath(); g.ellipse(x, y, 5 + r() * 6, 3 + r() * 3, r() * 3, 0, 7); g.fill(); } });
  T.smoke = canvasTex(128, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, r = Math.hypot(u - .5, v - .5) * 2, a = smooth(1, .15, r + (fbm(u, v, 5, 4, 171) - .5) * .75) * (.55 + .45 * fbm(u, v, 8, 3, 172)), k = (y * w + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = a * 255; } g.putImageData(d, 0, 0); });
  T.blob = canvasTex(64, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, Math.abs(x / w * 2 - 1) - .45) / .55, b = Math.max(0, Math.abs(y / h * 2 - 1) - .72) / .28, k = (y * w + x) * 4; d.data[k + 3] = 255 * Math.pow(clamp(1 - Math.hypot(a, b)), 1.5); } g.putImageData(d, 0, 0); });
  return T;
}

// Placas dos comércios (nomes inventados) numa única textura
export const SIGNS = [
  ['HOTEL MARÉ MANSA', '#0e3a5c', '#fff'], ['POUSADA SOL DA ORLA', '#c9772b', '#fff'], ['HOTEL COQUEIRAL', '#f3efe6', '#1c5a43'], ['ATLÂNTICO PRAIA HOTEL', '#f7f7f5', '#14406b'],
  ['CARANGUEJO DO CHICO', '#b3261e', '#ffe9b8'], ['TAPIOCARIA DA VILA', '#f6d9a0', '#7a3b12'], ['SORVETES MANGABA', '#f4a7b5', '#fff'], ['PEIXADA SERGIPANA', '#0b5b73', '#fff'],
  ['MODA PRAIA BRISA', '#13a1a0', '#fff'], ['FARMÁCIA CAJUEIRO', '#fff', '#c2201d'], ['MERCADINHO ATALAIA', '#1f7a3a', '#ffe14a'], ['ARTESANATO SERGIPE', '#8a4b25', '#ffedcf'],
  ['CHURRASCARIA BOI BOM', '#3a1512', '#f7c463'], ['PADARIA PÃO QUENTE', '#f2c14b', '#5b2c10'], ['AÇAÍ DA PRAIA', '#4a1a5c', '#fff'], ['ÓTICA HORIZONTE', '#fff', '#1a2f5a'],
  ['QUIOSQUE DO CAJU', '#d9541e', '#fff3d6'], ['BAR PÉ NA AREIA', '#1c6e8c', '#fff'], ['ÁGUA DE COCO', '#2c7d3f', '#fff'], ['BARRACA DO MAR', '#f0e2c0', '#134b6e'],
  ['PASTEL E CALDO DE CANA', '#e8b21c', '#5a1f0c'], ['LANCHES DA ORLA', '#a11d22', '#fff'], ['ALUGA-SE BIKE', '#f7f4ec', '#0b6b5a'], ['PIZZARIA FORNO A LENHA', '#234a2b', '#fff']];
export const signTexture = () => canvasTex(2048, 2048, (g, w, h) => { const cw = w / 2, ch = h / 12; SIGNS.forEach(([t, b, f], i) => { const x = (i % 2) * cw, y = Math.floor(i / 2) * ch; g.fillStyle = b; g.fillRect(x, y, cw, ch); g.strokeStyle = f; g.globalAlpha = .5; g.lineWidth = 4; g.strokeRect(x + 12, y + 12, cw - 24, ch - 24); g.globalAlpha = 1; g.fillStyle = f; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 104; do { g.font = `800 ${s}px Archivo, Arial Narrow, sans-serif`; s -= 4; } while (g.measureText(t).width > cw - 80); g.fillText(t, x + cw / 2, y + ch / 2 + 5); }); });
