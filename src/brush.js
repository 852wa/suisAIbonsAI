// 筆。立体の盆栽を、紙の上の水彩や墨の絵にする。
//   1. 写しとる … 見えている面ごとに、どれだけ絵の具を置くかを決める(光の当たる所ほど薄く、塗り残しもつくる)
//   2. にじませる … ぬれた所からだけ、となりの紙へ絵の具が流れる。ぬれ具合は、その葉が出た日の雨
//   3. 紙に置く … ふちに色がたまり、紙のくぼみに顔料が残る。最後に線を引き、判を押す
import { link } from './gl.js';

export const LOOKS = ['watercolor', 'ink', 'solid'];
const PAPER = 1024;
const STEPS = [7, 5, 3.6, 2.6, 1.8, 1.2, 0.8];                       // にじみの歩幅。遠くから近くへ

const FULL_VS = `#version 300 es
out vec2 q; void main(){ q=vec2(gl_VertexID==1?2.:0., gl_VertexID==2?2.:0.); gl_Position=vec4(q*2.-1.,0.,1.); }`;

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(.1031,.1137)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y); }
float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

const SHADOW = `
uniform highp sampler2DShadow uShadow;
float sunlight(vec4 s, float spread, float bias){ vec3 q=s.xyz*.5+.5; float sum=0.;
  for(int i=0;i<16;i++){ float r=sqrt((float(i)+.5)/16.), t=float(i)*2.39996; sum+=texture(uShadow, vec3(q.xy+vec2(cos(t),sin(t))*r*spread, q.z-bias)); }
  return sum/16.; }`;

// --- 1. 写しとる ---------------------------------------------------------------------

const LAY_VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec4 k;
uniform mat4 uView, uSun; uniform vec2 uSpan;
out vec3 vP, vN; out vec4 vC, vS; out vec3 vK; flat out float vId; out float vZ;
void main(){ vP=p; vN=n; vC=c; vK=k.xzw; vId=k.y; vS=uSun*vec4(p,1.); gl_Position=uView*vec4(p,1.); vZ=clamp((gl_Position.w-uSpan.x)/(uSpan.y-uSpan.x),0.,1.); }`;

/** 絵の具は、光を吸う量で持つ。重ねると足し算になる。3 で割って 8 ビットに収める */
const LAY_FS = `#version 300 es
precision highp float; in vec3 vP, vN; in vec4 vC, vS; in vec3 vK; flat in float vId; in float vZ;
layout(location=0) out vec4 oPaint; layout(location=1) out vec4 oKey;
uniform vec3 uEye, uLight; uniform float uInk; ${SHADOW} ${NOISE}
void main(){
  float m=vC.a*25.5, leafy=step(.8,vC.a), wet=vK.x, around=vK.y, along=vK.z;
  bool petal=m>20. && m<23., leaf=m>23., bark=m<1.5, moss=m>1.5&&m<2.5, wood=m>3.5&&m<4.5, bare=m>4.5&&m<5.5, fruit=m>7.5&&m<8.5;
  vec3 V=normalize(uEye-vP), N=normalize(vN);
  if(leafy<.5 && dot(N,V)<0.) N=-N;
  float d=dot(N,uLight), lit=sunlight(vS,.0045,.0016);
  float tone=mix(max(d,0.),max((d+.38)/1.38,0.),leafy)*lit*.86+(N.y*.5+.5)*.2;

  // 筆の毛の跡。幹はぐるりと細い筋になって上へ走り、葉は付け根から先へ走る
  float hair = bark||bare ? n2(vec2(around*46.,along*11.+vId*19.))*.55+n2(vec2(around*120.,along*26.))*.45
             : wood ? n2(vP.xz*vec2(14.,150.)) : n2(vec2(around*9.+vId*61.,along*2.6))*.6+n2(vP.xz*60.+vP.y*41.)*.4;
  tone+=(hair-.5)*(bark?.34:.16);
  float mid=smoothstep(.17,.31,tone), high=smoothstep(.47,.63,tone);       // 影・中間・日なたの3段に塗り分ける

  vec3 base=clamp(vC.rgb,.05,.985), paint=-log(base);
  if(uInk<.5){
    float load=mix(mix(1.02,.6,mid),.25,high);
    if(leafy>.5) load*=mix(.7,1.2,along)*mix(.9,1.06,wet);
    if(petal) load=mix(1.05,.6,mid)*mix(1.6,.72,along);
    if(wood) load*=.72;
    if(moss) load*=.62+.7*n2(vP.xz*70.);
    paint=paint*load+vec3(.15,.085,.0)*(1.-mid)*(petal?.6:1.);              // 影には青みを差す
  } else {
    float dark=1.-dot(base,vec3(.3,.59,.11)), load=mix(mix(1.75,.72,mid),.17,high);
    float k = leaf ? mix(.34,1.4,dark*dark*.6+dark*.4)*mix(.55,1.3,along) : bark ? 1.3 : moss ? .42*step(.42,n2(vP.xz*95.)) : bare ? .2 : wood ? .27 : petal ? .035+.16*pow(1.-along,3.) : fruit ? .1 : .75*dark+.12;
    k*=load*mix(1.28,.62,vZ);                                               // 奥ほど淡く
    float full = bark ? smoothstep(-.06,.2,hair-mix(.2,.66,smoothstep(.1,.62,tone)))      // 飛白。日の当たる側は、筆がかすれて紙が見える
               : leaf ? smoothstep(-.1,.16,hair+wet*.95-.36) : 1.;                          // 晴れて乾いた日の葉も、かすれる
    k*=mix(.1,1.,full);
    paint=k*vec3(1.,.985,.93)+(petal?paint*mix(.5,.26,high):fruit?paint*.7:vec3(0.));    // 花と実にだけ、うすく色を差す
  }
  float line = leaf?(uInk<.5?.34:.12) : petal?mix(.5,.72,uInk) : bark?.85 : moss?.12 : 1.;
  oPaint=vec4(paint/3.,1.);
  oKey=vec4(wet,vId,vZ,line);
}`;

const CAST_VS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 uView,uSun; uniform float uY,uR; out vec4 vS; out vec2 q;
void main(){ vec3 w=vec3(p.x*uR,uY,p.z*uR); q=p.xz; vS=uSun*vec4(w,1.); gl_Position=uView*vec4(w,1.); }`;
const CAST_FS = `#version 300 es
precision highp float; in vec4 vS; in vec2 q; layout(location=0) out vec4 oPaint; layout(location=1) out vec4 oKey; uniform float uInk; ${SHADOW}
void main(){ float dark=(1.-sunlight(vS,.009,.002))*smoothstep(1.,.45,length(q));
  oPaint=vec4(mix(vec3(.30,.215,.145),vec3(.235,.23,.215),uInk)*dark/3.,dark); oKey=vec4(.78*dark,0.,1.,0.); }`;

// --- 2. にじませる -------------------------------------------------------------------

/** 紙。R=目の粗さ G=繊維 B=大きなむら。端と端がつながる */
const PAPER_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(.1031,.1137)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y); }
float wrapped(vec2 x, vec2 n){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  #define H(a) hash(mod(i+a,n)+n*1.7)
  return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y); }
float cloud(vec2 p, vec2 n){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*wrapped(p*n,n); n*=2.; a*=.5; } return v/.9375; }
void main(){
  float tooth=cloud(q,vec2(150.))*.7+cloud(q.yx,vec2(64.))*.3, hair=0.;
  for(int i=0;i<9;i++){                                                     // こうぞの繊維。1本ずつ、ゆるく曲がった細い線
    vec2 cell=vec2(5.), id; vec2 g=q*cell+float(i)*vec2(.37,.61), c=floor(g), f=fract(g)-.5; id=mod(c,cell)+float(i)*17.;
    float a=hash(id)*3.1416, u=dot(f,vec2(cos(a),sin(a))), v=dot(f,vec2(-sin(a),cos(a)))+(hash(id+3.)-.5)*.35+u*u*(hash(id+5.)-.5)*1.6;
    hair=max(hair,smoothstep(.0045,.001,abs(v))*smoothstep(.42,.2,abs(u))*hash(id+9.)); }
  o=vec4(tooth,hair,cloud(q+.37,vec2(5.)),1.);
}`;

const SOAK_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uPaint, uKey; uniform vec2 uTexel;
void main(){ o=vec4(0.); for(int i=0;i<4;i++){ vec2 d=(vec2(i&1,i>>1)-.5)*uTexel; vec4 p=texture(uPaint,q+d); o+=vec4(p.rgb*3.,texture(uKey,q+d).r*p.a)*.25; } }`;

/** となりがぬれているほど、そこから絵の具と水が流れ込む。乾いた紙は、繊維に沿ってしか受け取らない */
const BLEED_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uWash, uSheet; uniform vec2 uReach, uGrain; uniform float uTurn, uSoak;
void main(){
  vec4 sheet=texture(uSheet,q*uGrain), sum=texture(uWash,q); float total=1., take=(sheet.r-.5)*1.5+sheet.g*.35+(sheet.b-.5)*.9;
  for(int i=0;i<8;i++){ float a=uTurn+float(i)*.7854; vec4 s=texture(uWash,q+vec2(cos(a),sin(a))*uReach);
    float flow=smoothstep(.16,.86,s.a+take*.42)*uSoak; sum+=s*flow; total+=flow; }
  o=sum/total;
}`;

// --- 3. 紙に置く ---------------------------------------------------------------------

const REST_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; ${NOISE}
uniform sampler2D uPaint, uKey, uWash, uSheet, uSeal; uniform vec2 uSize, uGrain; uniform vec4 uStamp; uniform float uInk, uSoak, uUnit;
float weight(vec4 w){ return dot(w.rgb,vec3(.333)); }
void main(){
  vec2 px=1./uSize, at=q*uSize/uUnit; vec4 sheet=texture(uSheet,q*uGrain);
  vec2 shake=vec2(n2(at*.075),n2(at*.075+71.))-.5, p=q+shake*px*uUnit*3.2+(sheet.r-.5)*px*uUnit*1.6;      // 手のゆれと、紙の目
  vec4 paint=texture(uPaint,p), key=texture(uKey,p), wash=texture(uWash,q+shake*px*uUnit*5.);
  float wet=clamp(wash.a*1.25,0.,1.), melt=mix(.16,mix(.74,.66,uInk),wet)*mix(.45,1.,uSoak);
  vec3 a=mix(paint.rgb*3.,wash.rgb,melt);

  // ふちに色がたまる
  vec2 e=px*uUnit*2.2; float gx=weight(texture(uWash,q+vec2(e.x,0.)))-weight(texture(uWash,q-vec2(e.x,0.))), gy=weight(texture(uWash,q+vec2(0.,e.y)))-weight(texture(uWash,q-vec2(0.,e.y)));
  a*=1.+min(length(vec2(gx,gy))*mix(2.2,1.2,uInk),.8);
  a*=1.+(sheet.b-.5)*mix(.7,.45,uInk);                                      // 水の量のむら
  a*=1.+(sheet.r-.5)*mix(.8,.6,uInk)*smoothstep(.02,.5,weight(vec4(a,0.)));  // くぼみに残る顔料

  // 線。となりの面と、奥行きか持ち主が変わる所に引く。太さがゆれ、ところどころ切れる
  float press=n2(at*.03+13.), r=uUnit*mix(.55,mix(1.15,1.7,uInk),press), line=0.;
  for(int i=0;i<8;i++){ float t=float(i)*.7854; vec4 n=texture(uKey,p+vec2(cos(t),sin(t))*r*px);
    line=max(line,max(smoothstep(.014,.05,abs(n.b-key.b)),step(.02,abs(n.g-key.g))*.6)*max(n.a,key.a)); }
  line*=smoothstep(.2,.46,press+(sheet.r-.5)*.5);
  a+=line*mix(vec3(.62,.70,.80),vec3(.95,.94,.9),uInk);

  vec3 ground=mix(vec3(.978,.970,.948),vec3(.957,.940,.898),uInk);
  ground*=1.-sheet.g*mix(.0,.07,uInk)-(sheet.r-.5)*mix(.05,.03,uInk)-(sheet.b-.5)*.03;
  vec2 s=(q*uSize-uStamp.xy)/uStamp.zw;
  if(s.x>0.&&s.y>0.&&s.x<1.&&s.y<1.) a+=texture(uSeal,vec2(s.x,1.-s.y)).a*vec3(.16,1.5,1.62)*clamp(.45+sheet.r*1.05,0.,1.);
  o=vec4(ground*exp(-a)+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}`;

export class Brush {
  constructor(gl) {
    this.gl = gl;
    this.fine = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.programs = {
      lay: link(gl, LAY_VS, LAY_FS), cast: link(gl, CAST_VS, CAST_FS),
      soak: link(gl, FULL_VS, SOAK_FS), bleed: link(gl, FULL_VS, BLEED_FS), rest: link(gl, FULL_VS, REST_FS),
    };
    this.empty = gl.createVertexArray();
    this.sheets = new Map();
    this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));

    const paper = this.surface(PAPER, PAPER, gl.RGBA8, true);
    this.paper = paper.texture;
    gl.bindFramebuffer(gl.FRAMEBUFFER, paper.target);
    gl.viewport(0, 0, PAPER, PAPER);
    gl.disable(gl.DEPTH_TEST);
    this.fill(link(gl, FULL_VS, PAPER_FS));
    gl.bindTexture(gl.TEXTURE_2D, this.paper);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.enable(gl.DEPTH_TEST);
    this.seal = makeSeal(gl);
  }

  surface(w, h, format, repeat = false) {
    const gl = this.gl, texture = gl.createTexture(), target = gl.createFramebuffer(), edge = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, repeat ? 1 + Math.log2(w) : 1, format, w, h);
    for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', edge], ['WRAP_T', edge]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, target, w, h };
  }

  /** 大きさごとの画板。大きな絵と小さな絵を行き来しても作り直さないよう、2つまで取っておく */
  sheet(w, h) {
    const name = `${w}x${h}`, found = this.sheets.get(name);
    if (found) { this.sheets.delete(name); this.sheets.set(name, found); return found; }
    const gl = this.gl;
    if (this.sheets.size > 1) { const [old, sheet] = this.sheets.entries().next().value; this.sheets.delete(old); this.discard(sheet); }
    const target = gl.createFramebuffer(), buffers = [gl.RGBA8, gl.RGBA8, gl.DEPTH_COMPONENT24].map((format, i) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, format, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i < 2 ? gl.COLOR_ATTACHMENT0 + i : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
      return buffer;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const half = [Math.max(1, w >> 1), Math.max(1, h >> 1)], format = this.fine ? gl.RGBA16F : gl.RGBA8;
    const sheet = { target, buffers, paint: this.surface(w, h, gl.RGBA8), key: this.surface(w, h, gl.RGBA8), wash: [this.surface(...half, format), this.surface(...half, format)] };
    this.sheets.set(name, sheet);
    return sheet;
  }
  discard({ target, buffers, paint, key, wash }) {
    const gl = this.gl;
    gl.deleteFramebuffer(target);
    buffers.forEach((b) => gl.deleteRenderbuffer(b));
    for (const s of [paint, key, ...wash]) { gl.deleteTexture(s.texture); gl.deleteFramebuffer(s.target); }
  }

  fill(program, textures = {}) {
    const gl = this.gl;
    gl.useProgram(program.id);
    Object.entries(textures).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(program[name], i);
    });
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** @param soak にじみの進みぐあい 0〜1 */
  draw({ look, soak = 1, area, matrix, sun, eye, light, floorY, radius, away, shadow, ratio }, tree, floor) {
    const gl = this.gl, [x, y, w, h] = area, sheet = this.sheet(w, h), ink = look === 'ink' ? 1 : 0;
    const unit = Math.max(0.5, Math.min(h, w * 1.2) / 720), grain = [w / PAPER / Math.max(1, ratio), h / PAPER / Math.max(1, ratio)];
    const { lay, cast, soak: wetting, bleed, rest } = this.programs;

    // 1. 写しとる
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.target);
    gl.viewport(0, 0, w, h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 1, 0]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow);
    gl.useProgram(cast.id);
    gl.uniformMatrix4fv(cast.uView, false, matrix);
    gl.uniformMatrix4fv(cast.uSun, false, sun);
    gl.uniform1f(cast.uY, floorY);
    gl.uniform1f(cast.uR, radius * 2.4);
    gl.uniform1f(cast.uInk, ink);
    gl.depthMask(false);
    floor();
    gl.depthMask(true);
    gl.useProgram(lay.id);
    gl.uniformMatrix4fv(lay.uView, false, matrix);
    gl.uniformMatrix4fv(lay.uSun, false, sun);
    gl.uniform2f(lay.uSpan, away - radius, away + radius);
    gl.uniform3fv(lay.uEye, eye);
    gl.uniform3fv(lay.uLight, light);
    gl.uniform1f(lay.uInk, ink);
    tree();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet.target);
    [sheet.paint, sheet.key].forEach((s, i) => {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.target);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    });

    // 2. にじませる
    gl.disable(gl.DEPTH_TEST);
    let [from, to] = sheet.wash;
    gl.viewport(0, 0, from.w, from.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.target);
    gl.useProgram(wetting.id);
    gl.uniform2f(wetting.uTexel, 1 / w, 1 / h);
    this.fill(wetting, { uPaint: sheet.paint.texture, uKey: sheet.key.texture });
    STEPS.forEach((step, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.target);
      gl.useProgram(bleed.id);
      gl.uniform2f(bleed.uReach, (step * unit) / w, (step * unit) / h);
      gl.uniform2f(bleed.uGrain, ...grain);
      gl.uniform1f(bleed.uTurn, i * 1.1);
      gl.uniform1f(bleed.uSoak, soak);
      this.fill(bleed, { uWash: from.texture, uSheet: this.paper });
      [from, to] = [to, from];
    });

    // 3. 紙に置く
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(...area);
    gl.useProgram(rest.id);
    gl.uniform2f(rest.uSize, w, h);
    gl.uniform2f(rest.uGrain, ...grain);
    gl.uniform1f(rest.uInk, ink);
    gl.uniform1f(rest.uSoak, soak);
    gl.uniform1f(rest.uUnit, unit);
    const stamp = h / ratio > 320 ? 54 * unit : 0;                                  // 小さな絵には判を押さない
    gl.uniform4f(rest.uStamp, w - stamp * 1.5, stamp * 0.5, stamp || 1e-6, stamp || 1e-6);
    this.fill(rest, { uPaint: sheet.paint.texture, uKey: sheet.key.texture, uWash: from.texture, uSheet: this.paper, uSeal: this.seal });
    gl.enable(gl.DEPTH_TEST);
    void [x, y];
  }
}

/** 朱の判「水彩盆栽」。縦書きで、右の行から読む。字のほうを彫り残した白文 */
function makeSeal(gl) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), c = canvas.getContext('2d');
  c.beginPath();
  c.roundRect(6, 6, 244, 244, 22);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.font = '800 104px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 3;
  [['水', 182, 76], ['彩', 182, 184], ['盆', 74, 76], ['栽', 74, 184]].forEach(([letter, x, y]) => { c.fillText(letter, x, y); c.strokeText(letter, x, y); });
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [['MIN_FILTER', gl.LINEAR_MIPMAP_LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], v);
  return texture;
}
