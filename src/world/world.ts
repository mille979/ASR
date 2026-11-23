import * as THREE from 'three';
import { ARENA, WAVES, Wave } from '../core/config';
import { clamp, lerp, rand } from '../core/util';
import { GROUND, backWallTexture, frontWallTexture, groundTexture, lightPool, sideWallTexture, spotCone } from '../gfx/environment';
import { art } from '../gfx/sprites';

THREE.ColorManagement.enabled = false;

const PPU = 16; // pixel per unità (casella)

const DITHER_GLSL = `
float bayer4(vec2 p){
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  for (int k = 0; k < 16; k++) { if (k == i) return (m[k] + 0.5) / 16.0; }
  return 0.5;
}
float waveShape(int w, float ph){
  float f = fract(ph);
  if (w == 0) return sin(ph * 6.2831853);
  if (w == 1) return f < 0.5 ? 1.0 : -1.0;
  if (w == 2) return 1.0 - 2.0 * f;
  return f < 0.5 ? -1.0 + 4.0 * f : 3.0 - 4.0 * f;
}
`;

export class WSprite {
  world: World;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  shadow: THREE.Mesh | null = null;
  x = 0;
  y = 0;
  z = 0;
  sortBias = 0;
  private cur: HTMLCanvasElement | null = null;
  scaleMul = 1;

  constructor(world: World, frame: HTMLCanvasElement, shadowSize = 0) {
    this.world = world;
    this.mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.5, depthTest: false, depthWrite: false });
    this.sprite = new THREE.Sprite(this.mat);
    world.scene.add(this.sprite);
    this.setFrame(frame);
    if (shadowSize > 0) {
      this.shadow = new THREE.Mesh(world.unitPlane, world.shadowMat);
      this.shadow.scale.set(shadowSize, shadowSize * 0.5, 1);
      this.shadow.rotation.x = -Math.PI / 2;
      this.shadow.renderOrder = 8;
      world.scene.add(this.shadow);
    }
  }

  setFrame(cv: HTMLCanvasElement) {
    if (cv === this.cur) return;
    this.cur = cv;
    this.mat.map = this.world.tex(cv);
    this.mat.needsUpdate = true;
    this.sprite.scale.set((cv.width / PPU) * this.scaleMul, (cv.height / PPU) * this.scaleMul, 1);
    this.sprite.center.set(0.5, 1 / cv.height);
  }
  setScale(s: number) {
    this.scaleMul = s;
    if (this.cur) this.sprite.scale.set((this.cur.width / PPU) * s, (this.cur.height / PPU) * s, 1);
  }
  get frameH() {
    return this.cur ? this.cur.height / PPU : 1;
  }

  setPos(x: number, z: number, y = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.sprite.position.set(x, y, z);
    this.sprite.renderOrder = 1000 + Math.round((z + this.sortBias) * 24);
    if (this.shadow) this.shadow.position.set(x, 0.01, z + 0.02);
  }
  set visible(v: boolean) {
    this.sprite.visible = v;
    if (this.shadow) this.shadow.visible = v;
  }
  get visible() {
    return this.sprite.visible;
  }
  dispose() {
    this.world.scene.remove(this.sprite);
    this.mat.dispose();
    if (this.shadow) this.world.scene.remove(this.shadow);
  }
}

interface RingMesh {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  busy: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  r: number;
  g: number;
  b: number;
  size: number;
  grav: number;
}

const MAX_PARTICLES = 1800;

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  pixelScale = 4;
  iw = 320;
  ih = 180;
  zoom = 0.42;
  zoomTarget = 0.42;
  target = new THREE.Vector3();
  shakeAmt = 0;
  unitPlane = new THREE.PlaneGeometry(1, 1);
  shadowMat: THREE.MeshBasicMaterial;
  private texCache = new WeakMap<HTMLCanvasElement, THREE.Texture>();
  aura: THREE.Mesh;
  auraMat: THREE.ShaderMaterial;
  rings: RingMesh[] = [];
  private particles: Particle[] = [];
  private pGeo: THREE.BufferGeometry;
  private pPos: Float32Array;
  private pCol: Float32Array;
  private pSize: Float32Array;
  private spots: { mesh: THREE.Mesh; phase: number; speed: number; rad: number }[] = [];
  private pools: { mesh: THREE.Mesh; base: number }[] = [];
  time = 0;
  beatPulse = 0;
  /** carrellata cinematografica: parte dal piatto della console e torna all'inquadratura di gioco */
  cine: { t: number; dur: number; baseX: number; baseZ: number; dx: number; dy: number; fromDist: number; fromPitch: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x07060b, 1);
    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 300);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.tex(art().shadow), transparent: true, depthWrite: false, depthTest: false });

    this.buildEnvironment();

    // aura
    this.auraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#3df0ff') },
        uColor2: { value: new THREE.Color('#ff3dd8') },
        uLevel: { value: 0 },
        uTime: { value: 0 },
        uWave: { value: 0 },
        uWave2: { value: 1 },
        uMix2: { value: 0 },
        uReso: { value: 0 },
        uPunch: { value: 0 },
        uPull: { value: 0 },
        uConeDir: { value: 0 },
        uConeHalf: { value: 4 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform vec3 uColor; uniform vec3 uColor2;
        uniform float uLevel, uTime, uMix2, uReso, uPunch, uPull, uConeDir, uConeHalf;
        uniform int uWave, uWave2;
        ${DITHER_GLSL}
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(p);
          float ang = atan(p.y, p.x) / 6.2831853;
          float e1 = 0.93 + 0.035 * waveShape(uWave, ang * 12.0 + uTime * 0.6);
          float e2 = 0.93 + 0.035 * waveShape(uWave2, ang * 12.0 - uTime * 0.5);
          float edge = e1;
          if (d > 1.0) discard;
          float a = 0.0;
          vec3 col = uColor;
          float rim = 1.0 - smoothstep(0.0, 0.045, abs(d - e1));
          a += rim * (0.45 + 0.55 * uLevel);
          if (uMix2 > 0.0) {
            float rim2 = 1.0 - smoothstep(0.0, 0.035, abs(d - e2 * 0.9));
            if (rim2 > a) { col = uColor2; }
            a = max(a, rim2 * (0.35 + 0.5 * uLevel) * uMix2);
          }
          if (d < edge) {
            float rip = 0.5 + 0.5 * sin(d * 26.0 - uTime * (uPull > 0.0 ? -7.0 : 7.0));
            a += uLevel * (0.08 + 0.1 * rip);
            a += uPunch * (1.0 - smoothstep(0.0, 0.12, abs(d - (1.0 - uPunch) * edge))) * 0.9;
            a += uReso * uLevel * (1.0 - smoothstep(0.0, 0.1, edge - d)) * 0.6;
          }
          if (uConeHalf < 3.1) {
            // fascio rotante (LFO su PAN): fuori dal cono resta solo un'ombra
            float da = abs(mod(atan(p.y, p.x) - uConeDir + 3.14159265, 6.2831853) - 3.14159265);
            float inside = 1.0 - smoothstep(uConeHalf - 0.08, uConeHalf + 0.04, da);
            float edgeGlow = (1.0 - smoothstep(0.0, 0.1, abs(da - uConeHalf))) * step(d, edge);
            a = a * mix(0.12, 1.3, inside) + edgeGlow * 0.5 * uLevel;
          }
          if (a < bayer4(gl_FragCoord.xy)) discard;
          gl_FragColor = vec4(col * min(1.0, 0.55 + a * 0.6), 1.0);
        }`,
    });
    this.aura = new THREE.Mesh(this.unitPlane, this.auraMat);
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.set(0, 0.02, 0);
    this.aura.renderOrder = 20;
    this.scene.add(this.aura);

    // particelle
    this.pGeo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_PARTICLES * 3);
    this.pCol = new Float32Array(MAX_PARTICLES * 3);
    this.pSize = new Float32Array(MAX_PARTICLES);
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pGeo.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1));
    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexColors: true,
      vertexShader: `attribute float size; varying vec3 vCol; void main(){ vCol = color; gl_PointSize = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol, 1.0); }`,
    });
    const points = new THREE.Points(this.pGeo, pMat);
    points.frustumCulled = false;
    points.renderOrder = 5000;
    this.scene.add(points);

    this.resize();
  }

  tex(cv: HTMLCanvasElement): THREE.Texture {
    let t = this.texCache.get(cv);
    if (!t) {
      t = new THREE.CanvasTexture(cv);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      this.texCache.set(cv, t);
    }
    return t;
  }

  private buildEnvironment() {
    const gt = this.tex(groundTexture());
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(GROUND.halfW * 2, GROUND.halfH * 2),
      new THREE.MeshBasicMaterial({ map: gt }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.renderOrder = 0;
    this.scene.add(ground);

    const wallH = 4;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.halfW * 2, wallH), new THREE.MeshBasicMaterial({ map: this.tex(backWallTexture()), side: THREE.DoubleSide }));
    back.position.set(0, wallH / 2, -ARENA.halfH);
    this.scene.add(back);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.halfH * 2, wallH), new THREE.MeshBasicMaterial({ map: this.tex(sideWallTexture(s < 0 ? 0 : 1)), side: THREE.DoubleSide }));
      side.position.set(s * ARENA.halfW, wallH / 2, 0);
      side.rotation.y = (s * -Math.PI) / 2;
      this.scene.add(side);
    }
    const front = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.halfW * 2, 1), new THREE.MeshBasicMaterial({ map: this.tex(frontWallTexture()), side: THREE.DoubleSide }));
    front.position.set(0, 0.5, ARENA.halfH);
    this.scene.add(front);

    // pozze di luce dei neon sul pavimento
    const poolDefs: [string, number, number, number][] = [
      ['#ff2e88', 1.5, -ARENA.halfH + 2.2, 9],
      ['#3df0ff', -17, -ARENA.halfH + 2.2, 7],
      ['#a6ff3d', 18, -ARENA.halfH + 2.5, 5],
      ['#ff2e88', -ARENA.halfW + 2, 0, 7],
      ['#a24dff', ARENA.halfW - 2, 0, 7],
      ['#ff2e88', 0, 0, 7],
    ];
    for (const [col, x, z, size] of poolDefs) {
      const m = new THREE.Mesh(
        this.unitPlane,
        new THREE.MeshBasicMaterial({ map: this.tex(lightPool(col)), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.scale.set(size, size, 1);
      m.position.set(x, 0.015, z);
      m.renderOrder = 4;
      this.scene.add(m);
      this.pools.push({ mesh: m, base: 0.22 });
    }
    // fari mobili
    const spotCols = ['#ff2e88', '#3df0ff', '#ffe23d'];
    spotCols.forEach((c, i) => {
      const m = new THREE.Mesh(
        this.unitPlane,
        new THREE.MeshBasicMaterial({ map: this.tex(spotCone(c)), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.scale.set(4, 4, 1);
      m.renderOrder = 6;
      this.scene.add(m);
      this.spots.push({ mesh: m, phase: (i / 3) * Math.PI * 2, speed: 0.17 + i * 0.05, rad: 9 + i * 3 });
    });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.pixelScale = Math.max(2, Math.round(h / 290));
    this.iw = Math.ceil(w / this.pixelScale);
    this.ih = Math.ceil(h / this.pixelScale);
    this.renderer.setSize(this.iw, this.ih, false);
    this.camera.aspect = this.iw / this.ih;
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ anelli
  ring(x: number, z: number, color: string): RingMesh {
    let r = this.rings.find((q) => !q.busy);
    if (!r) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color() }, uThick: { value: 0.1 }, uAlpha: { value: 1 }, uWave: { value: -1 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv; uniform vec3 uColor; uniform float uThick, uAlpha; uniform int uWave;
          ${DITHER_GLSL}
          void main(){
            vec2 p = vUv * 2.0 - 1.0; float d = length(p);
            if (d > 1.0 || d < 1.0 - uThick) discard;
            float t = (d - (1.0 - uThick)) / uThick;
            float a = uAlpha * (0.35 + 0.65 * t);
            if (a < bayer4(gl_FragCoord.xy)) discard;
            gl_FragColor = vec4(uColor * (0.6 + 0.4 * t), 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(this.unitPlane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 30;
      this.scene.add(mesh);
      r = { mesh, mat, busy: true };
      this.rings.push(r);
    }
    r.busy = true;
    r.mesh.visible = true;
    r.mesh.position.set(x, 0.03, z);
    (r.mat.uniforms.uColor.value as THREE.Color).setStyle(color);
    return r;
  }
  updateRing(r: RingMesh, radius: number, thick: number, alpha: number) {
    const R = Math.max(0.05, radius);
    r.mesh.scale.set(R * 2, R * 2, 1);
    r.mat.uniforms.uThick.value = Math.min(1, thick / R);
    r.mat.uniforms.uAlpha.value = alpha;
  }
  releaseRing(r: RingMesh) {
    r.busy = false;
    r.mesh.visible = false;
  }

  // ------------------------------------------------------------ particelle
  burst(x: number, y: number, z: number, color: string, n: number, speed = 3, size = 2, life = 0.5, grav = 6) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const a = rand(0, Math.PI * 2);
      const s = rand(0.3, 1) * speed;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * s,
        vy: rand(0.5, 1.5) * speed * 0.6,
        vz: Math.sin(a) * s,
        life: rand(0.6, 1) * life,
        max: life,
        r: c.r,
        g: c.g,
        b: c.b,
        size: Math.max(1, Math.round(size * rand(0.7, 1.3))),
        grav,
      });
    }
  }
  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string, life = 0.4, size = 2, grav = 0) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    const c = new THREE.Color(color);
    this.particles.push({ x, y, z, vx, vy, vz, life, max: life, r: c.r, g: c.g, b: c.b, size, grav });
  }

  private updateParticles(dt: number) {
    const ps = this.particles;
    let n = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy *= -0.3;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      ps[n++] = p;
    }
    ps.length = n;
    const zoomScale = clamp(1.4 - this.zoom * 0.2, 0.8, 1.6);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (i < n) {
        const p = ps[i];
        this.pPos[i * 3] = p.x;
        this.pPos[i * 3 + 1] = p.y;
        this.pPos[i * 3 + 2] = p.z;
        const f = Math.min(1, (p.life / p.max) * 2);
        this.pCol[i * 3] = p.r * f;
        this.pCol[i * 3 + 1] = p.g * f;
        this.pCol[i * 3 + 2] = p.b * f;
        this.pSize[i] = Math.max(1, Math.round(p.size * (1 + this.zoom) * 0.75 * zoomScale));
      } else {
        this.pSize[i] = 0;
        this.pPos[i * 3 + 1] = -100;
      }
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;
    this.pGeo.attributes.size.needsUpdate = true;
    this.pGeo.setDrawRange(0, Math.max(1, n));
  }

  // ------------------------------------------------------------ aura
  /** cono del fascio rotante: dir in radianti nel piano del mondo (atan2(z, x)), half >= PI = aura piena */
  setAuraCone(dir: number, half: number) {
    this.auraMat.uniforms.uConeDir.value = -dir;
    this.auraMat.uniforms.uConeHalf.value = half;
  }

  setAura(radius: number, level: number, wave: Wave, wave2: Wave | null, reso: number, punch: number, pull: number, colors: Record<Wave, string>) {
    const R = Math.max(0.1, radius);
    this.aura.scale.set(R * 2, R * 2, 1);
    const u = this.auraMat.uniforms;
    u.uLevel.value = level;
    u.uWave.value = WAVES.indexOf(wave);
    (u.uColor.value as THREE.Color).setStyle(colors[wave]);
    if (wave2) {
      u.uWave2.value = WAVES.indexOf(wave2);
      (u.uColor2.value as THREE.Color).setStyle(colors[wave2]);
      u.uMix2.value = 1;
    } else u.uMix2.value = 0;
    u.uReso.value = reso;
    u.uPunch.value = punch;
    u.uPull.value = pull;
  }

  shake(a: number) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  /** Aggiorna camera ed effetti. focusX/Z = punto da seguire */
  update(dt: number, focusX: number, focusZ: number, beat01: number) {
    this.time += dt;
    this.zoom = lerp(this.zoom, this.zoomTarget, 1 - Math.pow(0.0001, dt));
    const z = this.zoom;
    let dist = lerp(50, 13, z);
    // l'inclinazione parte subito: bastano pochi scatti di rotella per la prospettiva
    let pitchDeg = lerp(87, 48, Math.pow(z, 0.55));
    const k = 1 - Math.pow(0.002, dt);
    // non far uscire troppo la camera dall'arena
    const fx = clamp(focusX, -ARENA.halfW + 6, ARENA.halfW - 6);
    const fz = clamp(focusZ, -ARENA.halfH + 4, ARENA.halfH - 3);
    this.target.x = lerp(this.target.x, fx, k);
    this.target.z = lerp(this.target.z, fz, k);
    let sx = 0;
    let sz = 0;
    if (this.shakeAmt > 0.001) {
      sx = rand(-1, 1) * this.shakeAmt;
      sz = rand(-1, 1) * this.shakeAmt;
      this.shakeAmt *= Math.pow(0.004, dt);
    }
    let tx = this.target.x + sx;
    let tz = this.target.z + sz;
    let ty = 0;
    if (this.cine) {
      const c = this.cine;
      c.t += dt;
      const u = clamp(c.t / c.dur, 0, 1);
      // parte lenta, accelera, atterra morbida
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      pitchDeg = lerp(c.fromPitch, pitchDeg, Math.pow(e, 1.4));
      const pr = THREE.MathUtils.degToRad(pitchDeg);
      // il piatto sta su uno sprite billboard: si sposta lungo l'asse "su" della camera
      const jx = c.baseX + c.dx;
      const jy = c.dy * Math.cos(pr);
      const jz = c.baseZ - c.dy * Math.sin(pr);
      dist = Math.exp(lerp(Math.log(c.fromDist), Math.log(dist), e));
      tx = lerp(jx, tx, e);
      tz = lerp(jz, tz, e);
      ty = lerp(jy, 0, e);
      this.target.x = fx;
      this.target.z = fz;
      if (u >= 1) this.cine = null;
    }
    const pitch = THREE.MathUtils.degToRad(pitchDeg);
    this.camera.position.set(tx, ty + Math.sin(pitch) * dist, tz + Math.cos(pitch) * dist);
    this.camera.lookAt(tx, ty, tz);
    this.auraMat.uniforms.uTime.value = this.time;
    this.beatPulse = beat01;
    for (const s of this.spots) {
      const t = this.time * s.speed + s.phase;
      s.mesh.position.set(Math.cos(t) * s.rad, 0.016, Math.sin(t * 1.3) * s.rad * 0.6);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.12 * beat01;
    }
    for (const p of this.pools) (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.base * (0.75 + 0.5 * beat01);
    this.updateParticles(dt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  startCine(baseX: number, baseZ: number, dx: number, dy: number, fromDist: number, fromPitch: number, dur: number) {
    this.cine = { t: 0, dur, baseX, baseZ, dx, dy, fromDist, fromPitch };
  }
  /** 0..1 avanzamento della carrellata (1 = finita o assente) */
  get cineProgress() {
    return this.cine ? clamp(this.cine.t / this.cine.dur, 0, 1) : 1;
  }

  private v = new THREE.Vector3();
  private up = new THREE.Vector3();
  /** mondo -> pixel CSS dello schermo. y = altezza lungo l'asse "su" della camera (come gli sprite billboard) */
  toScreen(x: number, y: number, z: number): [number, number, boolean] {
    this.up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.v.set(x + this.up.x * y, this.up.y * y, z + this.up.z * y).project(this.camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    return [((this.v.x + 1) / 2) * w, ((1 - this.v.y) / 2) * h, this.v.z < 1];
  }
  /** pixel CSS dello schermo -> punto sul pavimento */
  toGround(sx: number, sy: number): [number, number] {
    const ndc = new THREE.Vector3((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const t = -this.camera.position.y / dir.y;
    return [this.camera.position.x + dir.x * t, this.camera.position.z + dir.z * t];
  }
}
