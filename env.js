// Céu, sol, maresia (névoa), mar e variações de material.
import * as THREE from 'three';

// a orla faz uma curva suave: tudo é posicionado por (u = distância do eixo, mar é +; s = ao longo da avenida)
export const SP = 8000, SP_LEN = 330, SP_RET = [-290, -135, 135, 290], emSP = z => z > 5000 && z < 10500; // Avenida Paulista: centro (MASP), alcance para cada lado e retornos
export const BR = -8000, BR_LEN = 720, BR_RET = [-600, -180, 250, 600], emBR = z => z < -5000, BA = 12000, BA_LEN = 138, emBA = z => z > 10500, reta = z => z > 5000 || z < -5000; // Avenida Brasil: outro trecho reto, do lado oposto. BA: bairro residencial, uma malha de três por três ruas
export const cx = s => reta(s) ? 0 : 18 * Math.sin(s / 330) + 6 * Math.sin(s / 140 + 1);
export const dcx = s => reta(s) ? 0 : 18 / 330 * Math.cos(s / 330) + 6 / 140 * Math.cos(s / 140 + 1);
export const GLSL_CX = 'float cxf(float z){return 18.*sin(z/330.)+6.*sin(z/140.+1.);}';
export const SHORE = 142, SEA_Y = -.35;
export const SUN = new THREE.Vector3(.62, .185, .76).normalize(); // direção do sol (ou da lua): o clima.js muda ao longo do dia

// cores e luzes que mudam com o horário e a chuva. Uma lista só, lida por todos os materiais do jogo (quem escreve nela é o clima.js):
// [0] ar frio rgb, noite  [1] ar quente rgb, chuva  [2] direção do sol xyz, força do sol  [3] postes: afastamento do eixo, altura, distância entre eles, início  [4] repetição lateral, curva da orla (0/1), força, meio do trecho  [5] fim do trecho
export const LUZ = new Float32Array(24), CEU = new Float32Array(28); // CEU: zênite, meio, nuvem escura, nuvem clara, halo, disco, [cobertura de nuvens, estrelas, -, -]
export const uLUZ = { value: LUZ }, uCEU = { value: CEU };
LUZ.set([.40, .40, .47, 0, 1.25, .70, .36, 0, SUN.x, SUN.y, SUN.z, 1, 2.45, 9.4, 39, -1978, 1e5, 1, 0, 0, 2000]);
const DEC = '#ifndef TEM_LUZ\n#define TEM_LUZ\nuniform vec4 uL[6];\n#endif\n';
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms.fogColor) THREE.ShaderLib[k].uniforms.uL = uLUZ;
// à noite: luz dos quatro postes mais próximos, calculada por ponto da tela (sem criar luzes de verdade)
THREE.ShaderChunk.lights_pars_begin += `\n${DEC}
#ifndef TEM_POSTE\n#define TEM_POSTE
float eixo(float z){return uL[4].y*(18.*sin(z/330.)+6.*sin(z/140.+1.));}
vec3 postes(vec3 w,vec3 n,vec3 v,float ru,out vec3 br){br=vec3(0.);float k=uL[4].z;if(k<.01)return vec3(0.);float u=w.x-eixo(w.z);u-=uL[4].x*floor(u/uL[4].x+.5);float s0=floor((w.z-uL[3].w)/uL[3].z);float o=0.;vec3 q=vec3(0.);
for(int i=0;i<2;i++)for(int j=0;j<2;j++){float s=uL[3].w+(s0+float(i))*uL[3].z;if(abs(s-uL[4].w)>uL[5].x)continue;vec3 l=vec3((j==0?1.:-1.)*uL[3].x-u,uL[3].y,s-w.z);l.y-=w.y;float d2=dot(l,l);l/=sqrt(d2);float baixo=smoothstep(.12,.55,l.y);float a=baixo*uL[3].y*uL[3].y/(d2+8.);o+=a*max(0.,dot(n,l));float h=max(0.,dot(n,normalize(l+v)));q+=vec3(a*pow(h,mix(260.,14.,ru))*(1.-ru)*(1.-ru)*2.2);}
br=q*k*vec3(1.,.74,.42);return o*k*vec3(1.,.74,.42);}
#endif`;
THREE.ShaderChunk.lights_fragment_end += `
#if defined(STANDARD)||defined(PHONG)||defined(LAMBERT)
{vec3 wp=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz,wn=(vec4(normal,0.)*viewMatrix).xyz,br;
#ifdef STANDARD
float ru=material.roughness;
#else
float ru=1.;
#endif
reflectedLight.directDiffuse+=diffuseColor.rgb*postes(wp,wn,normalize(cameraPosition-wp),ru,br);reflectedLight.directSpecular+=br;}
#endif`;
// chuva: o que está virado para cima fica molhado (mais escuro e mais liso)
THREE.ShaderChunk.lights_physical_fragment += `\nif(uL[1].w>.01){vec3 wp=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;float cima=smoothstep(.72,.96,(vec4(normal,0.)*viewMatrix).y)*uL[1].w,po=.5+.5*sin(wp.x*.55+sin(wp.z*.31)*1.7)*sin(wp.z*.23+sin(wp.x*.4));material.roughness=mix(material.roughness,mix(.34,.10,smoothstep(.45,.85,po)),cima*.92);material.diffuseColor*=1.-.42*cima;}`;

const SKYF = `
${DEC}vec3 airColor(vec3 d){ // cor do ar perto do horizonte, mais quente do lado do sol
  float s=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(uL[2].x,0.,uL[2].z))),-1.)*.5+.5;
  return mix(uL[0].rgb,uL[1].rgb,pow(s,2.6));
}`;

// névoa atmosférica: troca os trechos de névoa do three por uma versão que clareia na direção do sol
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\nvFogP=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogP;uniform vec3 fogColor;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;uniform float fogFar;\n#endif\n${SKYF}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n{float fd=length(vFogP);vec3 fn=vFogP/fd;float ff=1.-exp(-pow(fd*fogDensity,1.25));ff*=mix(1.,.55,clamp(fn.y*4.,0.,1.));gl_FragColor.rgb=mix(gl_FragColor.rgb,airColor(fn)*.92,ff);}\n#endif`;

export function makeSky(noiseTex) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tN: { value: noiseTex }, time: { value: 0 }, disc: { value: 1 }, uL: uLUZ, uC: uCEU },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vD;uniform sampler2D tN;uniform float time,disc;uniform vec4 uC[7];${SKYF}
    float cl(vec2 p){float a=texture2D(tN,p*.055+time*.00016).r,b=texture2D(tN,p*.21-time*.0002).g,c=texture2D(tN,p*.83).g;return a*.62+b*.27+c*.11;}
    void main(){vec3 d=normalize(vD);float y=d.y,yy=max(y,0.);float sd=max(dot(d,uL[2].xyz),0.);
      vec3 zen=uC[0].rgb,mid=uC[1].rgb;
      vec3 c=mix(airColor(d),mid,smoothstep(0.,.26,yy));c=mix(c,zen,smoothstep(.14,.85,yy));
      c+=uC[4].rgb*(pow(sd,7.)*.26+pow(sd,60.)*.55);
      if(uC[6].y>.01&&y>.02){vec3 g=d*150.,f=floor(g);float h=fract(sin(dot(f,vec3(12.9898,78.233,37.719)))*43758.5453);vec3 o=fract(g)-.5;c+=uC[6].y*step(.986,h)*smoothstep(.30,.04,length(o))*(.4+fract(h*517.)*1.6)*smoothstep(.02,.3,y);}
      if(y>.008){vec2 p=d.xz/(y+.10);float n=cl(p),n2=cl(p+uL[2].xz*.42);
        float cov=smoothstep(.50-uC[6].x,.74-uC[6].x,n)*smoothstep(.008,.14,y);float lit=clamp((n-n2)*5.+.55,0.,1.);
        vec3 cc=mix(uC[2].rgb,uC[3].rgb,lit);cc+=uC[4].rgb*1.75*pow(sd,10.)*lit;
        float ci=smoothstep(.5,.85,texture2D(tN,vec2(p.x*.05+p.y*.03,p.y*.16-p.x*.05)).g)*smoothstep(.04,.3,y);
        c=mix(c,uC[3].rgb*.83,ci*.28);c=mix(c,cc,cov*.82);}
      c+=disc*uC[5].rgb*(smoothstep(.99965,.99985,sd)*45.+pow(sd,1200.)*3.);
      if(y<0.)c=mix(c,airColor(d)*.9,smoothstep(0.,-.02,y));
      gl_FragColor=vec4(c,1.);}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

// quebra a repetição das texturas com manchas grandes em coordenadas do mundo
export function macro(mat, tN, { amt = .35, scale = .012, tint = [1, 1, 1], extra = '', head = '', uniforms = {} } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tMac: { value: tN } }, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{vec4 wq=vec4(position,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform sampler2D tMac;${GLSL_CX}${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n vec3 mac=texture2D(tMac,vW.xz*${scale.toFixed(5)}).rgb;float mac2=texture2D(tMac,vW.zx*${(scale * 5.3).toFixed(5)}+.3).g;float macv=(mac.r*.65+mac2*.35-.5)*2.;diffuseColor.rgb*=(1.+macv*${amt.toFixed(3)})*vec3(${tint.map(x => x.toFixed(3)).join()});`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${extra}`);
  };
  mat.customProgramCacheKey = () => 'mac' + amt + scale + tint + extra + head; return mat;
}

export function makeSea(T, time) {
  // malha fina perto da praia, larga até o horizonte
  const us = [], N = 90; for (let i = 0; i <= N; i++) us.push(SHORE - 16 + 70 * i / N); for (let k = 1; k <= 16; k++) us.push(SHORE + 54 + 9 * Math.pow(k, 2.05) * 1.6);
  us.push(4200); const ss = []; for (let s = -4600; s < -2800; s += 200) ss.push(s); for (let s = -2800; s <= 2800; s += 16) ss.push(s); for (let s = 3000; s <= 4600; s += 200) ss.push(s);
  const pos = [], idx = []; for (const s of ss) for (const u of us) { const k = u > 600 ? 0 : 1; pos.push(u + cx(s) * k, 0, s); }
  const w = us.length; for (let j = 0; j < ss.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .1, metalness: 0, ior: 1.34, transparent: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.time = time; sh.uniforms.tW = { value: T.water }; sh.uniforms.tN = { value: T.noise };
    const WV = `${GLSL_CX}
    float swash(float s,float t){return sin(t*.42+s*.012)*2.6+sin(t*.29+s*.031)*1.6;}
    float ph(float d,float s,float t){return d*.30-d*d*.0008+t*.85+sin(s*.021)*1.3+sin(s*.0063+1.)*2.2;}`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float time;varying vec3 vW;varying float vD0;${WV}`)
      .replace('#include <begin_vertex>', `vec3 transformed=position;float dd=position.x-cxf(position.z)-${SHORE.toFixed(1)};vD0=dd;float p0=ph(dd,position.z,time);
      float amp=smoothstep(-4.,14.,dd)*(1.-smoothstep(38.,54.,dd))*.34;float cr=pow(.5+.5*sin(p0),3.);transformed.y=${SEA_Y.toFixed(2)}+cr*amp+(sin(time*.42+position.z*.012)*.03);
      vW=transformed;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time;uniform sampler2D tW,tN;varying vec3 vW;varying float vD0;${WV}`)
      .replace('#include <map_fragment>', `float s0=vW.z,d0=vD0;float dist=length(vW-cameraPosition);vec3 nz=texture2D(tN,vW.xz*.045+vec2(time*.012,0.)).rgb;vec3 nz2=texture2D(tN,vW.xz*.17-vec2(time*.02,.01*time)).rgb;
      float edge=d0+4.5+swash(s0,time)+(nz.r-.5)*5.;
      vec3 deep=vec3(.012,.060,.075),shal=vec3(.17,.19,.13);vec3 wc=mix(shal,deep,smoothstep(0.,60.,d0));
      float p1=ph(d0,s0,time),cr=.5+.5*sin(p1),beh=.5+.5*sin(p1+1.1);float zone=smoothstep(2.,10.,d0)*(1.-smoothstep(30.,48.,d0+nz.r*14.));
      float foam=smoothstep(.80,.97,cr+(nz2.g-.5)*.5)*zone+smoothstep(.55,.95,beh)*zone*smoothstep(.55,.72,nz2.b)*.75;
      foam+=smoothstep(2.6,.2,edge)*smoothstep(-.2,.5,edge)*(.55+.6*nz2.g)+smoothstep(14.,0.,edge)*smoothstep(.62,.8,nz2.b)*.55;foam=clamp(foam,0.,1.);
      diffuseColor.rgb=mix(wc,vec3(.86,.84,.80),foam);diffuseColor.a=clamp(max(smoothstep(0.,16.,edge)*.95,foam)*smoothstep(-.1,.25,edge),0.,1.);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nroughnessFactor=mix(mix(.07,.24,smoothstep(20.,900.,dist)),.8,foam);`)
      .replace('#include <normal_fragment_maps>', `vec3 w1=texture2D(tW,vW.xz*.09+vec2(-time*.022,time*.013)).xyz*2.-1.,w2=texture2D(tW,vW.zx*.031+vec2(time*.009,-time*.012)).xyz*2.-1.,w3=texture2D(tW,vW.xz*.0071+vec2(-time*.0021,0.)).xyz*2.-1.;
      float k1=1.-smoothstep(30.,260.,dist),k2=1.-smoothstep(150.,1300.,dist);vec2 wn=w1.xy*.20*k1+w2.yx*.26*(k2*.8+.2)+w3.xy*.30;wn*=smoothstep(-2.,24.,d0)*.8+.2;
      wn.x+=cos(p1)*zone*.22;vec3 wN=normalize(vec3(wn.x,1.,wn.y));normal=normalize((viewMatrix*vec4(wN,0.)).xyz);`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}
