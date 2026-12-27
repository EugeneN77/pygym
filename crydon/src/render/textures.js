import * as THREE from 'three';

/**
 * GPU texture synthesis. Each material is a GLSL `surface()` returning albedo, height,
 * roughness, AO and metalness for a tileable uv. One MRT draw writes three maps, deriving
 * the tangent-space normal from finite differences of the height. Nothing is downloaded.
 */
const NOISE = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oM;
uniform float uSeed; uniform float uTexel; uniform float uBump;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)+uSeed*.0137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+uSeed*.0137); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// periodic value noise: lattice coordinates wrap at 'per', so every octave tiles
float vn(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  #define H(o) h1(mod(i+o,per))
  return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y); }
float fbm(vec2 p, vec2 per){ float a=.5,s=0.,n=0.; for(int i=0;i<6;i++){ s+=a*vn(p+float(i)*17.,per); n+=a; p*=2.; per*=2.; a*=.5; } return s/n; }
float ridge(vec2 p, vec2 per){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*(1.-abs(vn(p+float(i)*11.,per)*2.-1.)); p*=2.; per*=2.; a*=.5; } return s; }
// periodic Worley: x = F1, y = F2, z = cell id
vec3 worley(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); vec3 r=vec3(9.,9.,0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),c=mod(i+o,per); vec2 d=o+h2(c)-f; float l=dot(d,d);
    if(l<r.x){ r.y=r.x; r.x=l; r.z=h1(c+7.7);} else if(l<r.y) r.y=l; } return vec3(sqrt(r.xy),r.z); }
float sat(float x){return clamp(x,0.,1.);}
struct S { vec3 a; float h; float r; float ao; float m; float alpha; };
`;

const SURF = {
  // Coursed ashlar: 5 courses per 2.5 m tile, random offsets, eroded arrises, cracks, lichen
  ashlar: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; s.m=0.;
    vec2 g=vec2(uv.x*3.,uv.y*5.); float row=floor(g.y); g.x+=h1(vec2(row,3.))*3.; 
    vec2 w=(vec2(fbm(uv*8.,vec2(8.)),fbm(uv*8.+5.,vec2(8.)))-.5)*.10; vec2 c=vec2(mod(floor(g.x+w.x),3.),row); vec2 f=fract(g+w*vec2(1.,.6));
    float id=h1(c+1.3), id2=h1(c+9.1);
    vec2 e=min(f,1.-f)*vec2(.833,.5); float chip=fbm(uv*24.,vec2(24.)); float ed=min(e.x,e.y)-.012-.03*smoothstep(.5,.85,chip);
    float blk=smoothstep(0.,.045,ed);
    float n=fbm(uv*16.,vec2(16.)), fine=fbm(uv*64.,vec2(64.)); vec3 wo=worley(uv*20.,vec2(20.)); float pit=smoothstep(.34,.1,wo.x)*step(.55,wo.z);
    float cr=smoothstep(.03,.0,abs(fbm(uv*5.+3.,vec2(5.))-.5))*step(.45,id2);
    s.h=blk*(.62+.2*id+.22*n)+fine*.10-pit*.16*blk-cr*.3*blk;
    vec3 base=mix(vec3(.30,.285,.25),vec3(.43,.40,.34),id); base=mix(base,vec3(.27,.30,.29),step(.75,id2)*.6);
    base*=.72+.5*n; base*=.85+.3*fine; base=mix(base,vec3(.10,.095,.08),(1.-blk)*.75); base*=1.-.45*cr-.3*pit;
    s.a=base; s.r=.74+.2*fine; s.ao=mix(.42,1.,blk)*(1.-.4*cr); return s; }`,
  // Weathered carved stone for ribs, tracery, statues and rubble
  rock: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; s.m=0.;
    float n=fbm(uv*6.,vec2(6.)), f=fbm(uv*40.,vec2(40.)); vec3 w=worley(uv*14.,vec2(14.)), w2=worley(uv*38.+4.,vec2(38.));
    float pit=smoothstep(.36,.08,w.x)*step(.5,w.z), pit2=smoothstep(.35,.05,w2.x)*step(.45,w2.z);
    float cr=smoothstep(.022,.0,abs(fbm(uv*4.+9.,vec2(4.))-.5));
    s.h=.6*n+.22*f-.24*pit-.10*pit2-.3*cr+.3;
    s.a=mix(vec3(.25,.245,.22),vec3(.45,.425,.37),n)*(.75+.5*f)*(1.-.35*pit-.5*cr);
    s.a=mix(s.a,vec3(.36,.38,.33),smoothstep(.6,.75,fbm(uv*9.+2.,vec2(9.)))*.5);
    s.r=.78+.18*f; s.ao=1.-.45*pit-.5*cr; return s; }`,
  // Jungle floor: mud, leaf litter, pebbles, fine roots
  ground: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; s.m=0.;
    float n=fbm(uv*5.,vec2(5.)), f=fbm(uv*48.,vec2(48.)); vec3 pb=worley(uv*26.,vec2(26.)); float peb=smoothstep(.42,.2,pb.x)*step(.72,pb.z);
    vec3 a=mix(vec3(.060,.048,.030),vec3(.125,.098,.060),n)*(.7+.6*f); float h=.35*n+.2*f+peb*.3;
    a=mix(a,vec3(.20,.19,.165)*(.6+.8*pb.z),peb);
    for(int i=0;i<3;i++){ float k=11.+float(i)*4.; vec2 g=uv*k+float(i)*3.3, id=mod(floor(g),k); vec2 r=h2(id+float(i)*31.); vec2 p=fract(g)-.5-(r-.5)*.35;
      float an=r.x*6.283; p=mat2(cos(an),-sin(an),sin(an),cos(an))*p; float lf=smoothstep(.0,.03,.17*(1.-pow(abs(p.y)/.36,2.))-abs(p.x));
      lf*=step(.35,r.y); vec3 lc=mix(vec3(.15,.085,.03),vec3(.085,.10,.03),h1(id+3.)); lc*=.6+.8*smoothstep(0.,.02,abs(p.x)); a=mix(a,lc,lf); h=mix(h,.55+.2*float(i)-abs(p.x),lf); }
    float rt=smoothstep(.05,.0,abs(fbm(uv*4.+1.,vec2(4.))-.5)); a=mix(a,vec3(.095,.07,.045),rt*.8); h+=rt*.35;
    s.a=a; s.h=h; s.r=.86-.12*f; s.ao=.6+.4*sat(h*1.4); return s; }`,
  bark: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; s.m=0.;
    vec2 q=uv+vec2((fbm(uv*vec2(4.,3.),vec2(4.,3.))-.5)*.12,0.);
    float r=ridge(q*vec2(9.,2.),vec2(9.,2.)), f=fbm(q*vec2(48.,16.),vec2(48.,16.)), n=fbm(uv*5.,vec2(5.)); float cut=smoothstep(.45,.75,r);
    s.h=cut*.8+f*.25; s.a=mix(vec3(.055,.045,.034),vec3(.235,.205,.165),cut)*(.65+.7*f); s.a=mix(s.a,vec3(.27,.29,.24),smoothstep(.62,.72,n)*.45*cut);
    s.r=.88; s.ao=.4+.6*cut; return s; }`,
  // Hammered, scratched plate with rust creeping out of the dents
  plate: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.;
    float n=fbm(uv*5.,vec2(5.)), f=fbm(uv*50.,vec2(50.)); vec3 d=worley(uv*9.,vec2(9.)); float dent=smoothstep(.55,.0,d.x);
    float sc=0.; for(int i=0;i<4;i++){ float a=float(i)*1.9+.4; vec2 dir=vec2(floor(cos(a)*3.+.5),floor(sin(a)*3.+.5)); float t=dot(uv,dir); float l=vn(vec2(t*60.+float(i)*9.,dot(uv,vec2(-dir.y,dir.x))*3.),vec2(60.,3.)); sc=max(sc,smoothstep(.93,.99,l)); }
    float rust=smoothstep(.61,.78,fbm(uv*7.+4.,vec2(7.))+dent*.10+f*.14-.05);
    s.h=.5-dent*.18+.05*f-.16*sc+rust*.10*f+.08*n;
    s.a=mix(vec3(.33,.335,.345)*(.62+.6*n),vec3(.62,.62,.60),sc*.7); s.a=mix(s.a,mix(vec3(.13,.052,.022),vec3(.27,.115,.045),f),rust);
    s.m=mix(1.,.15,rust); s.r=mix(.34+.22*f+.16*n-.08*sc,.88,rust); s.ao=1.-.3*dent*rust; return s; }`,
  // Coarse woven cloth; near-neutral so the vertex tint sets the dye
  cloth: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; s.m=0.; vec2 g=uv*72.; vec2 c=floor(g); float over=mod(c.x+c.y,2.); vec2 f=fract(g)-.5;
    float th=over>.5? cos(f.x*3.1)*(.6+.4*cos(f.y*6.2)) : cos(f.y*3.1)*(.6+.4*cos(f.x*6.2)); float n=fbm(uv*6.,vec2(6.)), fz=fbm(uv*70.,vec2(70.));
    s.h=th*.35+fz*.35+n*.6; s.a=vec3(.80)*(.45+.55*th)*(.55+.75*n); s.a=mix(s.a,vec3(.34,.26,.18),smoothstep(.55,.8,fbm(uv*4.+7.,vec2(4.)))*.6); s.r=.93; s.ao=.65+.35*th; return s; }`,
  // Car bodies and collapsed towers: paint flaking off rust
  rust: /* glsl */`S surface(vec2 uv){ S s; s.alpha=1.; float n=fbm(uv*4.,vec2(4.)), f=fbm(uv*36.,vec2(36.)); float p=smoothstep(.50,.53,n*.75+f*.28);
    vec3 r=mix(vec3(.10,.038,.016),vec3(.32,.135,.05),f); r=mix(r,vec3(.40,.21,.09),smoothstep(.6,.8,fbm(uv*12.+3.,vec2(12.)))*.5);
    s.a=mix(r,vec3(.24,.30,.29)*(.7+.5*f),p); s.h=p*.35+f*.3*(1.-p); s.r=mix(.92,.5,p); s.m=.12; s.ao=.8+.2*p; return s; }`,
  // 2x2 alpha atlas: leafy bough | fern frond / broad split leaf | hanging creeper
  leaves: /* glsl */`
    float leaf(vec2 p,float L,float W){ float t=p.y/L; if(t<0.||t>1.) return -1.; return W*sin(3.14159*pow(t,.62))*(1.-.25*t)-abs(p.x); }
    mat2 rot(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
    S surface(vec2 uv){ S s; s.m=0.; s.ao=1.; s.alpha=0.; vec2 cell=floor(uv*2.), p=fract(uv*2.); vec3 dk=vec3(.030,.062,.016), lt=vec3(.105,.175,.040); s.a=mix(dk,lt,.4); s.h=0.; s.r=.55;
      if(cell.x<.5&&cell.y<.5){ // bough: leaves fan out from a central twig, later ones on top
        float tw=.007-abs(p.x-.5-.04*sin(p.y*7.)); if(tw>0.&&p.y<.9){ s.alpha=1.; s.a=vec3(.07,.05,.03); s.h=.2; }
        for(int i=0;i<46;i++){ vec2 r=h2(vec2(float(i),4.)), r2=h2(vec2(float(i),9.)); float y=.03+.80*float(i)/46.; float side=mod(float(i),2.)*2.-1.;
          vec2 o=vec2(.5+side*r.x*.30*(1.-.5*y),y+.03*r.y); vec2 q=rot(side*(-.35-1.0*r2.x))*(p-o); float L=.13+.09*r2.y; float d=leaf(q,L,L*.27);
          if(d>0.){ s.alpha=1.; float rib=smoothstep(.0,.006,abs(q.x)); s.a=mix(dk,lt,r.y*.75+.25*q.y/L)*(.55+.45*rib)*(.65+.45*float(i)/46.); if(r2.x>.93) s.a=vec3(.20,.15,.04); s.h=.3+.5*float(i)/46.+d*2.; } } }
      else if(cell.y<.5){ // fern
        vec2 q=p-vec2(.5,.02); float st=.006*(1.-q.y)-abs(q.x); if(st>0.&&q.y<.95){ s.alpha=1.; s.a=vec3(.08,.085,.03); s.h=.5; }
        for(int i=0;i<30;i++){ float y=.05+.88*float(i)/30.; float L=.42*pow(sin(3.14*min(1.,(.12+y)*.92)),.8)*(1.-.35*y); for(int k=0;k<2;k++){ float sd=float(k)*2.-1.; vec2 r=rot(sd*-1.18)*(q-vec2(0.,y)); 
          float d=leaf(r,L,.017+.004*sin(r.y*190.)); if(d>0.){ s.alpha=1.; s.a=mix(dk,lt*vec3(.95,1.05,.9),.25+.75*r.y/L)*(.7+.3*smoothstep(0.,.004,abs(r.x))); s.h=.4+d*8.; } } } }
      else if(cell.x<.5){ // split leaf
        vec2 q=p-vec2(.5,.03); float d=leaf(q,.94,.42); float slit=abs(fract((q.y-abs(q.x)*.75)*8.5)-.5); float cut=smoothstep(.10,.26,abs(q.x))*smoothstep(.40,.47,slit);
        if(d>0.&&cut<.5){ s.alpha=1.; float v=abs(fract((q.y-abs(q.x)*.75)*17.)-.5); s.a=mix(dk,lt,.45+.4*fbm(p*8.,vec2(8.)))*(.72+.28*smoothstep(0.,.012,abs(q.x))); s.a*=.86+.14*smoothstep(.0,.1,v); s.h=.5+.25*v-abs(q.x)*.4; s.r=.34; } }
      else { // creeper
        float cx=.5+.05*sin(p.y*12.57); if(abs(p.x-cx)<.008){ s.alpha=1.; s.a=vec3(.075,.055,.03); s.h=.4; }
        for(int i=0;i<40;i++){ vec2 r=h2(vec2(float(i),14.)); float y=fract(float(i)/40.); float sd=mod(float(i),2.)*2.-1.; vec2 q=rot(sd*(-1.1-.9*r.x))*(p-vec2(.5+.05*sin(y*12.57)+sd*r.y*.10,y+.05)); float L=.11+.07*r.y; float d=leaf(q,L,L*.36);
          if(d>0.){ s.alpha=1.; s.a=mix(dk,lt,r.x)*(.6+.4*smoothstep(0.,.006,abs(q.x))); s.h=.3+.4*r.y+d*2.; } } }
      return s; }`,
  // Utility noise: R broad fbm, G detail fbm, B caustic web, A Worley cells
  noise: /* glsl */`S surface(vec2 uv){ S s; vec2 w=vec2(fbm(uv*4.,vec2(4.)),fbm(uv*4.+8.,vec2(4.)))*.9; vec3 c=worley(uv*6.+w,vec2(6.)); 
    s.a=vec3(fbm(uv*4.+2.,vec2(4.)),fbm(uv*16.,vec2(16.)),pow(1.-sat((c.y-c.x)*1.55),5.)); s.alpha=c.x; s.h=0.; s.r=1.; s.ao=1.; s.m=0.; return s; }`,
};

const SPEC = { // size, bump strength
  ashlar: [1024, 0.055], rock: [1024, 0.045], ground: [1024, 0.05], bark: [512, 0.05], plate: [1024, 0.016],
  cloth: [512, 0.010], rust: [512, 0.02], leaves: [1024, 0.012], noise: [512, 0],
};

export function bakeTextures(renderer, seed) {
  const cam = new THREE.Camera(), scene = new THREE.Scene(), lib = {};
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const [name, code] of Object.entries(SURF)) {
    const [size, bump] = SPEC[name], linear = name === 'noise';
    const rt = new THREE.WebGLRenderTarget(size, size, {
      count: 3, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso,
    });
    if (!linear) rt.textures[0].colorSpace = THREE.SRGBColorSpace;   // GPU encodes on write
    const mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { uSeed: { value: seed % 97 }, uTexel: { value: 1 / size }, uBump: { value: bump } },
      vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `${NOISE}\n${code}\nvoid main(){ S s=surface(vUv); float hx=surface(vUv+vec2(uTexel,0.)).h, hy=surface(vUv+vec2(0.,uTexel)).h;
        vec3 n=normalize(vec3((s.h-hx)*uBump/uTexel,(s.h-hy)*uBump/uTexel,1.)); if(uBump==0.) n=vec3(0.,0.,1.);
        oA=vec4(s.a,s.alpha); oN=vec4(n*.5+.5,s.h); oM=vec4(s.ao,s.r,s.m,1.); }`,
    });
    quad.material = mat;
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    mat.dispose();
    lib[name] = { map: rt.textures[0], normalMap: rt.textures[1], orm: rt.textures[2], rt };
  }
  renderer.setRenderTarget(null); quad.geometry.dispose();
  return lib;
}
