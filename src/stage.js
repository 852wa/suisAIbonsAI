// 舞台。WebGL2 で株を描く。日なたの影と、葉を透ける光まで自前で計算する。
import { cos, sin, unit, sub, cross, dot, add, scale } from './math.js';
import { link } from './gl.js';
import { Brush } from './brush.js';

const SHADOW = 2048;
const LIGHT = unit([-0.55, 1.05, 0.62]);
const FOV = 0.5;

const LIT_VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c;
uniform mat4 uView, uSun; out vec3 vP, vN; out vec4 vC; out vec4 vS;
void main(){ vP=p; vN=n; vC=vec4(pow(c.rgb,vec3(2.2)),c.a); vS=uSun*vec4(p,1.); gl_Position=uView*vec4(p,1.); }`;

const SHADE = `
uniform highp sampler2DShadow uShadow;
float grainOf(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); }
float sunlight(vec4 s, float spread, float bias){
  vec3 q=s.xyz*.5+.5; float a=grainOf(gl_FragCoord.xy)*6.2832, sum=0.;
  for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.), t=a+float(i)*2.39996;
    sum+=texture(uShadow, vec3(q.xy+vec2(cos(t),sin(t))*r*spread, q.z-bias)); }
  return sum/12.; }`;

const LIT_FS = `#version 300 es
precision highp float; in vec3 vP, vN; in vec4 vC; in vec4 vS; out vec4 o;
uniform vec3 uEye, uLight; ${SHADE}
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float relief(vec3 p, float m){                                                // 材質ごとの、表面のでこぼこ
  if(m<1.5) return n3(p*vec3(70.,26.,70.))*.6+n3(p*vec3(190.,90.,190.))*.4;   // 樹皮
  if(m<2.5) return n3(p*150.)*.55+n3(p*330.)*.45;                             // 苔
  if(m<3.5) return n3(p*240.)*.3+.5;                                          // 焼き締め
  if(m<4.5) return n3(p*vec3(9.,160.,160.))*.35+.4;                           // 卓の木目
  if(m<5.5) return n3(p*vec3(130.,16.,130.))*.55+.35;                         // さらされた木地
  return .5; }
void main(){
  vec3 V=normalize(uEye-vP), N=normalize(vN), base=vC.rgb; float m=vC.a*25.5, leafy=step(.8,vC.a), lit=sunlight(vS,.0018,.0014);
  if(m<5.7){
    float e=.0016, r=relief(vP,m); vec3 g=vec3(relief(vP+vec3(e,0,0),m),relief(vP+vec3(0,e,0),m),relief(vP+vec3(0,0,e),m))-r;
    float k=m<1.5?1.5:m<2.5?1.7:m<4.5?.18:.7;
    N=normalize(N-k*(g-N*dot(g,N))); base*=mix(1.,.42+1.16*r, m<2.5?1.:m<4.5?.55:.7);
  }
  if(leafy<.5 && dot(N,V)<0.) N=-N;
  float d=dot(N,uLight), soft=mix(max(d,0.),max((d+.38)/1.38,0.),leafy);      // 葉棚は、面ではなくかたまりとして光を受ける
  vec3 sky=mix(vec3(.36,.34,.30),vec3(.80,.87,.95),N.y*.5+.5)*mix(1.,.94,leafy);
  vec3 col=base*(sky*mix(.72,1.,lit)+vec3(1.75,1.62,1.4)*soft*lit);
  col+=base*vec3(1.1,1.15,.6)*pow(max(dot(-V,uLight)*.5+.5,0.),3.)*leafy*lit*.55;   // 逆光のとき、葉が透ける
  vec3 h=normalize(uLight+V); float nh=max(dot(N,h),0.), rim=pow(1.-max(dot(N,V),0.),4.);
  if(m>5.5 && m<6.5) col+=vec3(1.,.98,.95)*pow(nh,140.)*.9*lit+vec3(.75,.84,.9)*(rim*.45+.05);          // 釉薬
  else if(m>3.5 && m<4.5) col+=vec3(1.,.95,.88)*(pow(nh,40.)*.22*lit+rim*.12);
  else if(m>7.5 && m<8.5) col+=vec3(1.)*pow(nh,60.)*.35*lit;
  else col+=vec3(1.,.97,.9)*pow(nh,24.)*.07*lit;
  col=col*(1.+col*.1)/(1.+col*.40)*1.1;
  o=vec4(pow(col,vec3(1./2.2)),1.);
}`;

const SHADOW_VS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 uSun; void main(){ gl_Position=uSun*vec4(p,1.); }`;
const SHADOW_FS = `#version 300 es
precision mediump float; void main(){}`;

const FLOOR_VS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 uView,uSun; uniform float uY,uR; out vec4 vS; out vec2 q;
void main(){ vec3 w=vec3(p.x*uR,uY,p.z*uR); q=p.xz; vS=uSun*vec4(w,1.); gl_Position=uView*vec4(w,1.); }`;
const FLOOR_FS = `#version 300 es
precision highp float; in vec4 vS; in vec2 q; out vec4 o; ${SHADE}
void main(){ float r=length(q), dark=(1.-sunlight(vS,.006,.002))*.36;
  o=vec4(vec3(.13),dark*smoothstep(1.,.45,r)); }`;

// 選んだ葉。花や葉の陰にあっても、透かして見せる
const MARK_FS = `#version 300 es
precision mediump float; uniform float uA; out vec4 o; void main(){ o=vec4(vec3(.08),uA); }`;

const BACK_VS = `#version 300 es
out vec2 q; void main(){ q=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); gl_Position=vec4(q,.9999,1.); }`;
const BACK_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o;
void main(){ float v=q.y*.5+.5; vec3 c=mix(vec3(.785),vec3(.93),smoothstep(0.,.85,v));
  c*=1.-.10*dot(q*vec2(.75,.6),q*vec2(.75,.6)); o=vec4(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.,1.); }`;

export class Stage {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas;
    this.gl = gl;
    this.programs = {
      lit: link(gl, LIT_VS, LIT_FS), shadow: link(gl, SHADOW_VS, SHADOW_FS),
      floor: link(gl, FLOOR_VS, FLOOR_FS), mark: link(gl, SHADOW_VS, MARK_FS), back: link(gl, BACK_VS, BACK_FS),
    };
    this.empty = gl.createVertexArray();
    this.floor = this.upload({ position: new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), normal: new Float32Array(12), color: new Uint8Array(16), index: new Uint32Array([0, 2, 1, 1, 2, 3]) });

    this.depth = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['COMPARE_MODE', 'COMPARE_REF_TO_TEXTURE'], ['COMPARE_FUNC', 'LEQUAL']]) {
      gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    }
    this.target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
  }

  upload(mesh, handle = null) {
    const gl = this.gl;
    handle ??= { vao: gl.createVertexArray(), buffers: [0, 1, 2, 3, 4].map(() => gl.createBuffer()) };
    gl.bindVertexArray(handle.vao);
    [[mesh.position, 3, gl.FLOAT, false], [mesh.normal, 3, gl.FLOAT, false], [mesh.color, 4, gl.UNSIGNED_BYTE, true], [mesh.brush ?? new Uint8Array(mesh.color.length), 4, gl.UNSIGNED_BYTE, true]].forEach(([data, size, type, norm], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, handle.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, norm, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, handle.buffers[4]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    handle.count = mesh.index.length;
    handle.marked = mesh.marked;
    return handle;
  }
  release(handle) {
    handle.buffers.forEach((b) => this.gl.deleteBuffer(b));
    this.gl.deleteVertexArray(handle.vao);
  }

  /**
   * @param view  { yaw, pitch, zoom, bounds, look, soak, ratio }  bounds は画面に収める範囲。look は描きかた(brush.js の LOOKS)。ratio は紙の目の細かさ(省けば画面に合わせる)
   * @param area  [x, y, 幅, 高さ](画素)。省くと全体
   */
  draw(handle, view, area = [0, 0, this.canvas.width, this.canvas.height]) {
    const gl = this.gl, { lo, hi } = view.bounds;
    const floorY = lo[1], center = scale(add(lo, hi), 0.5), half = scale(sub(hi, lo), 0.5);
    const radius = Math.hypot(...half);

    // 影: 日の側から見た奥行き
    const sun = multiply(ortho(radius * 1.08), look(add(center, LIGHT, radius * 2), center));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.programs.shadow.id);
    gl.uniformMatrix4fv(this.programs.shadow.uSun, false, sun);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.triangles(handle);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // 目の位置: 横にも縦にも収まる距離
    const aspect = area[2] / area[3], wide = Math.hypot(half[0], half[2]);
    const away = Math.max(half[1] * 1.1 + wide * 0.16, (wide * 1.08) / aspect) / Math.tan(FOV / 2) / view.zoom + wide * 0.35;
    const eye = add(center, [sin(view.yaw) * cos(view.pitch), sin(view.pitch), cos(view.yaw) * cos(view.pitch)], away);
    const matrix = multiply(perspective(aspect, Math.max(0.02, away - radius * 3), away + radius * 8), look(eye, center));
    this.camera = { matrix, eye, area };
    const painted = view.look && view.look !== 'solid';
    if (painted) {
      this.brush ??= new Brush(gl);
      const ratio = view.ratio ?? this.canvas.width / (this.canvas.clientWidth || this.canvas.width);
      this.brush.draw({ look: view.look, soak: view.soak, area, matrix, sun, eye, light: LIGHT, floorY, radius, away, shadow: this.depth, ratio }, () => this.triangles(handle), () => this.triangles(this.floor));
    } else this.solid({ handle, area, matrix, sun, eye, floorY, radius });
    if (handle.marked) this.mark(handle, matrix, area, painted);
  }

  solid({ handle, area, matrix, sun, eye, floorY, radius }) {
    const gl = this.gl;

    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(...area);
    gl.scissor(...area);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.programs.back.id);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.depth);
    const floor = this.programs.floor;
    gl.useProgram(floor.id);
    gl.uniformMatrix4fv(floor.uView, false, matrix);
    gl.uniformMatrix4fv(floor.uSun, false, sun);
    gl.uniform1f(floor.uY, floorY);
    gl.uniform1f(floor.uR, radius * 2.4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.triangles(this.floor);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    const lit = this.programs.lit;
    gl.useProgram(lit.id);
    gl.uniformMatrix4fv(lit.uView, false, matrix);
    gl.uniformMatrix4fv(lit.uSun, false, sun);
    gl.uniform3fv(lit.uEye, eye);
    gl.uniform3fv(lit.uLight, LIGHT);
    this.triangles(handle);
    gl.disable(gl.SCISSOR_TEST);
  }

  /** 選んだ葉。立体では陰にあるところを淡く、絵では上から重ねる */
  mark(handle, matrix, area, flat) {
    const gl = this.gl, { mark } = this.programs, [first, count] = handle.marked;
    gl.viewport(...area);
    gl.useProgram(mark.id);
    gl.uniformMatrix4fv(mark.uSun, false, matrix);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(handle.vao);
    for (const [when, alpha] of flat ? [[gl.ALWAYS, 0.62]] : [[gl.GREATER, 0.62], [gl.LEQUAL, 0.45]]) {
      gl.depthFunc(when);
      gl.uniform1f(mark.uA, alpha);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
    }
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
  }

  triangles(handle) {
    this.gl.bindVertexArray(handle.vao);
    this.gl.drawElements(this.gl.TRIANGLES, handle.count, this.gl.UNSIGNED_INT, 0);
  }

  /** 空間の点が、画面のどこに見えるか [x, y, 奥行き](CSS の画素) */
  project(point) {
    const { matrix: m, area } = this.camera, [x, y, z] = point;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const ratio = this.canvas.width / this.canvas.clientWidth;
    return [
      (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * area[2] / ratio,
      (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * area[3] / ratio, w,
    ];
  }

  /** 画面の動き(画素)を、その点を通る画面に平行な面の上の動きに直す */
  slide(point, dx, dy) {
    const { matrix: m, area } = this.camera, w = this.project(point)[2];
    const ratio = this.canvas.width / this.canvas.clientWidth, focus = 1 / Math.tan(FOV / 2);
    const right = unit([m[0], m[4], m[8]]), up = unit([m[1], m[5], m[9]]);
    const k = (2 * ratio * w) / area[3] / focus;
    return add(add(point, right, dx * k), up, -dy * k);
  }
}

// 行列は列ごとに並べる
function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
}
function look(eye, center) {
  const f = unit(sub(center, eye)), s = unit(cross(f, [0, 1, 0])), u = cross(s, f);
  return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1];
}
function perspective(aspect, near, far) {
  const f = 1 / Math.tan(FOV / 2);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
const ortho = (r) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / (r * 2), 0, 0, 0, -1, 1];
