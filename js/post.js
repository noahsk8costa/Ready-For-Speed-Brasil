// Pós-processamento: MSAA + HDR, oclusão de ambiente, bloom contido, ACES Filmic e leve ajuste de cor.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q); const S = (u, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, ...o });
    this.ao = S({ tD: { value: null }, iP: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } }, `uniform sampler2D tD;uniform mat4 iP,P;uniform vec2 px;
      vec3 vp(vec2 u){vec4 p=iP*vec4(u*2.-1.,texture2D(tD,u).x*2.-1.,1.);return p.xyz/p.w;}
      void main(){vec3 p=vp(vUv);if(-p.z>90.){gl_FragColor=vec4(1.);return;}
      vec3 rx=vp(vUv+vec2(px.x,0.))-p,lx=p-vp(vUv-vec2(px.x,0.)),uy=vp(vUv+vec2(0.,px.y))-p,dy=p-vp(vUv-vec2(0.,px.y));vec3 n=normalize(cross(abs(rx.z)<abs(lx.z)?rx:lx,abs(uy.z)<abs(dy.z)?uy:dy));
      float a0=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2832,R=.75+(-p.z)*.02,rs=min(R*P[1][1]/(-p.z)*.5,.16),o=0.;
      for(int i=0;i<12;i++){float t=(float(i)+.5)/12.,a=a0+float(i)*2.39996;vec2 d=vec2(cos(a)*P[0][0]/P[1][1],sin(a))*sqrt(t)*rs;vec3 v=vp(vUv+d)-p;float l=length(v);o+=max(0.,dot(v/max(l,1e-4),n)-.12)*(1.-smoothstep(R*.5,R*1.5,l));}
      float k=1.-o/12.*2.1;gl_FragColor=vec4(vec3(mix(clamp(k,0.,1.),1.,smoothstep(45.,90.,-p.z))),1.);}`);
    this.blur = S({ t: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t,tD;uniform vec2 px;void main(){float d0=texture2D(tD,vUv).x,s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 u=vUv+(vec2(float(x),float(y))+.5)*px;float k=exp(-abs(texture2D(tD,u).x-d0)*(1.-d0>1e-5?12./(1.-d0):0.));s+=texture2D(t,u).x*k;w+=k;}gl_FragColor=vec4(vec3(w>.01?s/w:1.),1.);}`);
    this.comp = S({ t: { value: null }, tA: { value: null }, k: { value: 1 } }, 'uniform sampler2D t,tA;uniform float k;void main(){vec4 c=texture2D(t,vUv);float a=mix(1.,texture2D(tA,vUv).x,k);c.rgb*=mix(vec3(a),vec3(1.),vec3(.10,.05,.03)*(1.-a));gl_FragColor=vec4(min(c.rgb,vec3(80.)),1.);}');
    this.fin = S({ t: { value: null }, sp: { value: 0 }, asp: { value: 1.7 }, tm: { value: 0 }, ex: { value: 1 }, fl: { value: 0 } }, `uniform sampler2D t;uniform float sp,asp,tm,ex,fl;void main(){vec2 c=vUv-vec2(.5,.52);float d=dot(c*vec2(asp*.62,1.),c*vec2(asp*.62,1.));vec3 o=texture2D(t,vUv).rgb;if(sp>.01){float k=sp*smoothstep(.05,.34,d)*.055;for(int i=1;i<7;i++)o+=texture2D(t,vUv-c*k*float(i)/6.).rgb;o/=7.;}
      o*=ex*(1.-d*(fl>1.5&&fl<2.5?1.1:.55));if(fl>.5&&fl<1.5)o*=vec3(1.24,.98,.70);gl_FragColor=vec4(o,1.);
      #include <tonemapping_fragment>
      vec3 q=gl_FragColor.rgb;float l=dot(q,vec3(.2126,.7152,.0722));q=mix(vec3(l),q,1.07);q=mix(q,q*q*(3.-2.*q),.16);q+=vec3(.010,.004,-.002)*(1.-l);if(fl>.5&&fl<1.5){q=mix(vec3(dot(q,vec3(.2126,.7152,.0722))),q,1.16);q+=vec3(.004,.001,-.002);}else if(fl>1.5&&fl<2.5){float m=dot(q,vec3(.2126,.7152,.0722));q=mix(vec3(m),q,.82);q=mix(q,q*q*(3.-2.*q),.45);q+=mix(vec3(-.002,.002,.005),vec3(.022,.006,-.016),smoothstep(.12,.6,m));}else if(fl>2.5){float m=dot(q,vec3(.30,.58,.12));m=mix(m,m*m*(3.-2.*m),.5);q=vec3(m)*vec3(1.01,1.,.98);}gl_FragColor.rgb=max(q,0.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+tm,vec2(.06711056,.00583715))))-.5)/255.;}`, { toneMapped: true });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .28, .55, 1.7);
  }
  size(w, h, q) { for (const k of ['rt', 'rc', 'ra', 'rb']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); } const T = THREE.HalfFloatType; this.rt = new THREE.WebGLRenderTarget(w, h, { type: T, samples: q.msaa }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.rc = new THREE.WebGLRenderTarget(w, h, { type: T, depthBuffer: false }); const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.ra = new THREE.WebGLRenderTarget(a, b, { depthBuffer: false }); this.rb = new THREE.WebGLRenderTarget(a, b, { depthBuffer: false }); this.bloom.setSize(w, h); this.w = w; this.h = h; this.q2 = q; }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam, speed, time) { const r = this.r, sa = r.shadowMap.needsUpdate; r.setRenderTarget(this.rt); r.shadowMap.needsUpdate = sa; r.render(scene, cam);
    if (this.q2.ao) { const u = this.ao.uniforms; u.tD.value = this.rt.depthTexture; u.iP.value.copy(cam.projectionMatrixInverse); u.P.value.copy(cam.projectionMatrix); u.px.value.set(1 / this.w, 1 / this.h); this.pass(this.ao, this.ra); this.blur.uniforms.t.value = this.ra.texture; this.blur.uniforms.tD.value = this.rt.depthTexture; this.blur.uniforms.px.value.set(2 / this.w, 2 / this.h); this.pass(this.blur, this.rb); this.comp.uniforms.tA.value = this.rb.texture; }
    this.comp.uniforms.k.value = this.q2.ao ? .85 : 0; this.comp.uniforms.t.value = this.rt.texture; this.pass(this.comp, this.rc); this.bloom.render(r, null, this.rc, 0, false); const f = this.fin.uniforms; f.t.value = this.rc.texture; f.sp.value = this.q2.blur ? speed : 0; f.asp.value = this.w / this.h; f.tm.value = (time * 60 | 0) % 64; this.pass(this.fin, null); }
}
