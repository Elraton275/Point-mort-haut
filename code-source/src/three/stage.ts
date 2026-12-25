import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { applyGrain, DECORS, loadDecor, type Decor, type Env } from './env'
import { MAT, v3, clamp, lerp, smooth, type Assembly, type Part } from './util'

export type ViewMode = 'ext' | 'int' | 'meca' | 'xray' | 'coupe' | 'eclate' | 'dessous'
const ACC = new THREE.Color('#e8d44d'), FLOWC = { huile: '#e39a2d', eau: '#38a3d8', air: '#9fd4f0', gaz: '#c9705a' }
const CAB = new Set(['siege', 'volant', 'tableau-de-bord'])
const SHARED = new Set<THREE.Material>(Object.values(MAT))
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Scène unique, partagée par toutes les pages. React la pilote par méthodes, elle ne connaît rien de l'interface. */
export class Stage {
  r!: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, .03, 220); ctl!: OrbitControls
  asm: Assembly | null = null; failed = false
  sel: Part | null = null; hov: Part | null = null; isolated: Part | null = null
  hidden = new Set<Part>(); open: Record<string, number> = {}; openT: Record<string, number> = {}
  explode = 0; explodeT = 0; step = 0; stepT = 0; ghost = false; skinOff = false; cut: number | null = null; cutAxis: 'x' | 'y' | 'z' = 'z'
  playing = !calm; rpm = 26; theta = .6; params: Record<string, number> = {}; flowsOn: Record<string, boolean> = {}
  autoRotate = false; pick = true; shift = 0
  decor: Decor = (() => { try { const d = localStorage.getItem('pmh.decor') as Decor; return d && DECORS[d] ? d : 'atelier' } catch { return 'atelier' } })()
  onDecor: (busy: boolean) => void = () => {}
  private envs = new Map<Decor, Env>(); private studioT!: THREE.Texture; private sun!: THREE.DirectionalLight; private fill!: THREE.Group; private catcher!: THREE.Mesh; private env: Env | null = null; private envJob = 0
  onSelect: (p: Part | null) => void = () => {}; onHover: (p: Part | null, x: number, y: number) => void = () => {}; onFrame: (() => void) | null = null
  private host: HTMLElement | null = null; private ro!: ResizeObserver; private awake = 60; private last = 0; private cache = new Map<string, THREE.Material>(); private edges = new Map<THREE.Mesh, THREE.LineSegments>()
  private plane = new THREE.Plane(v3(0, 0, -1), 0); private tw: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; k: number; d: number } | null = null
  private floor!: THREE.Group; private dial!: THREE.LineSegments; private shadow!: THREE.Mesh; private fl: { im: THREE.InstancedMesh; f: Assembly['flows'][0]; tab: THREE.Vector3[]; n: number }[] = []
  private ray = new THREE.Raycaster(); private t = 0

  constructor() {
    try { this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }) } catch { this.failed = true; return }
    const r = this.r; r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.75 : 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'; r.domElement.setAttribute('role', 'img')
    this.ctl = new OrbitControls(this.cam, r.domElement); Object.assign(this.ctl, { enableDamping: true, dampingFactor: .08, rotateSpeed: .75, zoomSpeed: .9, panSpeed: .8, maxPolarAngle: Math.PI * .98 }); this.ctl.addEventListener('change', () => this.wake(8)); this.ctl.addEventListener('start', () => { this.tw = null; this.autoRotate = false })
    this.studioT = this.scene.environment = this.studio(); this.scene.environmentIntensity = 1
    const k = this.sun = new THREE.DirectionalLight('#fff4e2', 1.4); k.castShadow = true; k.shadow.mapSize.setScalar(innerWidth < 800 ? 1024 : 2048); k.shadow.bias = -.0004; k.shadow.normalBias = .012; k.shadow.radius = 6
    const b = new THREE.DirectionalLight('#a9c4d6', .5), u = new THREE.DirectionalLight('#c4d0cc', 1.1), q = this.fill = new THREE.Group(); b.position.set(-5, 3, -4); u.position.set(1, -5, 1.5); q.add(b, u); this.scene.add(k, k.target, q)
    this.buildFloor(); this.bind(r.domElement); this.ro = new ResizeObserver(() => this.resize()); requestAnimationFrame(this.loop)
  }
  private studio() {
    const s = new THREE.Scene(), add = (w: number, h: number, c: string, i: number, p: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m) }
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float y=normalize(p).y;vec3 c=mix(vec3(.05,.055,.055),vec3(.17,.19,.19),smoothstep(-.1,.5,y));gl_FragColor=vec4(mix(vec3(.035,.03,.026),c,smoothstep(-.25,.02,y)),1.);}' })))
    add(9, 1.1, '#fffaf0', 9, [0, 7, 2.6]); add(9, .8, '#f4faff', 7, [0, 7, -2.6]); add(1.4, 6, '#ffffff', 4, [9, 3, 0]); add(1.2, 5, '#dcecff', 4, [-9, 3, 2]); add(7, .5, '#fff', 4.5, [0, 2.6, 9]); add(7, .5, '#fff', 4.5, [0, 2.6, -9])
    const g = new THREE.PMREMGenerator(this.r), t = g.fromScene(s, .015).texture; g.dispose(); return t
  }
  private buildFloor() {
    const g = this.floor = new THREE.Group(), cv = (f: (c: CanvasRenderingContext2D, n: number) => void) => { const c = document.createElement('canvas'), n = c.width = c.height = 512; f(c.getContext('2d')!, n); return new THREE.CanvasTexture(c) }
    const disc = cv((c, n) => { const q = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); q.addColorStop(0, 'rgba(150,163,158,.34)'); q.addColorStop(.45, 'rgba(120,134,130,.16)'); q.addColorStop(1, 'rgba(80,90,88,0)'); c.fillStyle = q; c.fillRect(0, 0, n, n) })
    const sh = cv((c, n) => { c.filter = 'blur(26px)'; c.fillStyle = 'rgba(0,0,0,.92)'; c.beginPath(); c.roundRect(n * .16, n * .16, n * .68, n * .68, 90); c.fill() })
    const D = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: disc, transparent: true, depthWrite: false })); D.renderOrder = -3
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false })); this.shadow.position.y = .001; this.shadow.renderOrder = -2
    const p: number[] = [], c: number[] = []; for (let i = 0; i < 180; i++) { const a = i / 180 * Math.PI * 2, m = i % 45 === 0, n = i % 5 === 0, r1 = 1 + (m ? .09 : n ? .05 : .022); p.push(Math.cos(a), 0, Math.sin(a), Math.cos(a) * r1, 0, Math.sin(a) * r1); const q = i === 0 ? ACC : new THREE.Color(m ? '#aeb8b2' : '#55605c'); c.push(q.r, q.g, q.b, q.r, q.g, q.b) }
    for (let k = 1; k < 5; k++) { p.push(1 + k * .02, 0, -.006 * k, 1.09, 0, -.0); c.push(ACC.r, ACC.g, ACC.b, ACC.r, ACC.g, ACC.b) }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.dial = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .75 })); this.dial.position.y = .002
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .5, transparent: true, depthWrite: false })); this.catcher.receiveShadow = true; this.catcher.position.y = .0015; this.catcher.renderOrder = -1
    g.add(D, this.shadow, this.catcher, this.dial); this.scene.add(g)
  }
  /** change le décor photographié ; le studio neutre sert d'attente et de secours */
  async setDecor(id: Decor) {
    this.decor = id; try { localStorage.setItem('pmh.decor', id) } catch { /* stockage indisponible */ }
    const j = ++this.envJob; if (this.failed) return; if (id === 'studio') { this.env = null; this.light(); this.onDecor(false); return }
    let e = this.envs.get(id); if (!e) { this.onDecor(true); try { e = await loadDecor(this.r, id, innerWidth > 1000 && (this.r.capabilities.maxTextureSize ?? 0) >= 8192) } catch (x) { console.warn('Décor indisponible', x); if (j === this.envJob) { this.env = null; this.light(); this.onDecor(false) } return } for (const [k, o] of this.envs) if (this.envs.size > 1) { o.env.dispose(); o.fond?.dispose(); this.envs.delete(k) } this.envs.set(id, e) }
    if (j !== this.envJob) return; this.env = e; this.light(); this.onDecor(false)
  }
  private plein = false
  /** plein décor pour une voiture assemblée, fond flou et sombre pour les vues techniques et les organes */
  private light() {
    const e = this.env, d = DECORS[e?.id ?? 'studio'], a = this.asm, car = !!a?.key.startsWith('car'), plein = !!e && car && !this.tech(); this.plein = plein; const s = this.scene
    this.envs.forEach(o => o.sol && s.remove(o.sol)); if (plein && e!.sol) s.add(e!.sol); s.environment = e?.env ?? this.studioT; s.environmentIntensity = !e ? 1 : plein ? .92 : .68; s.background = e && !plein ? e.fond : null; s.backgroundBlurriness = .42; s.backgroundIntensity = .2; this.r.toneMappingExposure = d.exp
    this.sun.color.set(d.c); this.sun.intensity = d.i; this.fill.visible = !plein; const R = a?.radius ?? 2, c = a?.center ?? v3(), S = this.sun.shadow.camera, w = R * 1.35; this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(v3(...d.soleil).normalize(), R * 4); S.left = S.bottom = -w; S.right = S.top = w; S.near = R * .5; S.far = R * 8; S.updateProjectionMatrix(); this.sun.shadow.normalBias = R * .006
    this.catcher.scale.set(R * 7, 1, R * 7); this.shadow.position.x = this.catcher.position.x = this.floor.children[0].position.x = car ? 0 : c.x; this.shadow.position.z = this.catcher.position.z = this.floor.children[0].position.z = car ? 0 : c.z; (this.catcher.material as THREE.ShadowMaterial).opacity = d.ombre; this.floor.children[0].visible = !plein; this.dial.visible = !e; (this.shadow.material as THREE.MeshBasicMaterial).opacity = plein ? .8 : .9
    this.ctl.maxPolarAngle = plein ? Math.PI * .5 - .01 : Math.PI * .98; this.wake(20)
  }
  attach(h: HTMLElement) { if (this.failed) return; if (this.host) this.ro.unobserve(this.host); this.host = h; h.appendChild(this.r.domElement); this.ro.observe(h); this.resize(); this.wake(60) }
  detach(h: HTMLElement) { if (this.host === h && !this.failed) { this.ro.unobserve(h); this.r.domElement.remove(); this.host = null } }
  resize() { if (!this.host) return; const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; const pa = this.cam.aspect; this.r.setSize(w, h, false); this.cam.aspect = w / h; if (this.shift && w > 900) this.cam.setViewOffset(w, h, -w * this.shift, 0, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); if (Math.abs(pa - this.cam.aspect) > .15 && this.asm && !this.tw && !this.sel) this.view(this.lastView, true); this.wake(4) }
  wake(n = 40) { this.awake = Math.max(this.awake, n) }

  load(a: Assembly, o: { keep?: boolean; view?: string } = {}) {
    if (this.failed) return
    const prev = this.asm; this.clearHi(); if (prev) { this.scene.remove(prev.root); prev.root.traverse(m => { const g = (m as THREE.Mesh).geometry; g?.dispose(); const b = m.userData.base ?? (m as THREE.Mesh).material; if (b?.isMaterial && !SHARED.has(b)) b.dispose() }) }
    this.cache.forEach(m => m.dispose()); this.cache.clear(); this.edges.clear(); this.fl.forEach(f => { f.im.geometry.dispose(); f.im.dispose() }); this.fl = []
    this.asm = a; this.sel = this.hov = this.isolated = null; this.hidden.clear()
    if (!o.keep) { this.explode = this.explodeT = this.step = this.stepT = 0; this.open = {}; this.openT = {}; this.ghost = this.skinOff = false; this.cut = null; this.flowsOn = {}; this.params = {} }
    this.scene.add(a.root); this.floor.position.y = a.floor
    const car = a.key.startsWith('car'); this.floor.scale.setScalar(1); const R = a.radius; this.floor.children[0].scale.set(R * 3.4, 1, R * 3.4); this.shadow.scale.set(car ? R * 2.55 : R * 2, 1, car ? R * 1.25 : R * 1.3); this.dial.scale.setScalar(car ? R * 1.28 : R * 1.35)
    a.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.name !== 'gaz') { const t = (m.material as THREE.Material).transparent; m.castShadow = !t; m.receiveShadow = !t } }); if (!this.env && this.decor !== 'studio') this.setDecor(this.decor); this.buildFlows(); this.applyAll(); this.place(); this.light(); if (!o.keep) this.view(o.view ?? 'hero', true); this.wake(60)
  }
  private buildFlows() {
    const a = this.asm!, kinds = ['huile', 'eau', 'air', 'gaz'] as const, g = new THREE.SphereGeometry(a.flowSize, 7, 5)
    kinds.forEach(k => { const m = new THREE.MeshBasicMaterial({ color: FLOWC[k], transparent: true, opacity: .92 }); a.flows.filter(f => f.kind === k).forEach(f => { const n = f.n ?? 20, im = new THREE.InstancedMesh(g, m, n), N = 160; im.frustumCulled = false; im.visible = false; im.raycast = () => {}; const tab = f.c.getSpacedPoints(N); a.root.add(im); this.fl.push({ im, f, tab, n }) }) })
  }
  /* ---- apparence ---- */
  private mat(b: THREE.Material, g: boolean, c: boolean, h: number) {
    if (!g && !c && !h) return b
    const k = b.uuid + +g + +c + h; let m = this.cache.get(k); if (m) return m
    m = b.clone(); m.userData = { ...b.userData }; const s = m as THREE.MeshPhysicalMaterial
    if (g) { s.transparent = true; s.opacity = b.name.startsWith('glass') ? .06 : .11; s.depthWrite = false; s.metalness = .1; s.roughness = .35; if (s.color) s.color.lerp(new THREE.Color('#cfdad4'), .55); s.clearcoat = 0 }
    if (c) { s.clippingPlanes = [this.plane]; s.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif(!gl_FrontFacing)gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.42,.075,.05),.8);') }; s.customProgramCacheKey = () => 'cut' }
    applyGrain(m)
    if (h && s.emissive) { s.emissive = ACC.clone(); s.emissiveIntensity = h === 2 ? .13 : .07; if (g) s.opacity = .4 }
    this.cache.set(k, m); return m
  }
  /** vue technique : on montre la mécanique paramétrique plutôt que l'habillage du modèle */
  private tech() { return this.skinOff || this.ghost || this.cut !== null || this.explodeT > .02 || this.explode > .02 || this.stepT > 0 || this.step > 0 || this.lastView === 'dessous' || (!this.asm?.bay && (this.open.capot ?? 0) > .01) }
  private wasTech = false
  private apply(p: Part) {
    const a0 = this.asm!, d = p.userData.part, iso = this.isolated, g = !iso && ((this.ghost && d.shell) || ((this.skinOff || (this.lastView === 'dessous' && a0.key.startsWith('car'))) && d.id === 'coque')), c = this.cut !== null && d.shell && !iso, h = this.sel === p ? 2 : this.hov === p ? 1 : 0
    p.userData.hot = h > 0; p.userData.ghost = g; p.userData.cutOn = c
    p.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || m.name === 'gaz') return; m.userData.base ??= m.material; m.material = this.mat(m.userData.base, g, c, h); m.castShadow = !g && !(m.userData.base as THREE.Material).transparent })
    const st = this.step > 0 ? smooth(this.step - d.step + 1) : 0
    const tech = this.tech(), seen = this.sel === p || !(d.under && !tech) && !(d.own && tech)
    p.visible = iso ? iso === p : seen && !this.hidden.has(p) && !(this.skinOff && (d.skin || CAB.has(d.id))) && st < .995
  }
  applyAll() { if (this.asm && !this.failed && this.env && this.plein !== (this.asm.key.startsWith('car') && !this.tech())) this.light(); this.asm?.parts.forEach(p => this.apply(p)); this.asm?.root.traverse(o => { if (o.name === 'gaz') o.visible = !this.isolated && !(this.step > 11.5 && this.asm!.key.startsWith('moteur')) && !this.asm!.key.startsWith('car') || (o.name === 'gaz' && !this.isolated && this.ghost) }); this.wake() }
  refreshMaterials() { this.cache.forEach(m => m.dispose()); this.cache.clear(); this.applyAll() }
  private clearHi() { this.edges.forEach(l => { l.removeFromParent(); l.geometry.dispose() }); this.edges.clear() }
  private hi() {
    const want = new Set<THREE.Mesh>(); [this.sel, this.hov].forEach(p => p?.traverse(o => { if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && o.name !== 'gaz') want.add(o as THREE.Mesh) }))
    this.edges.forEach((l, m) => { if (!want.has(m)) { l.removeFromParent(); l.geometry.dispose(); this.edges.delete(m) } })
    want.forEach(m => { if (!this.edges.has(m)) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 32), new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: .7 })); l.raycast = () => {}; m.add(l); this.edges.set(m, l) } })
  }
  /* ---- position des pièces ---- */
  place() {
    const a = this.asm; if (!a) return; const q = new THREE.Quaternion(), o = v3()
    a.parts.forEach(p => {
      const d = p.userData.part, iso = this.isolated === p, st = this.step > 0 ? smooth(this.step - d.step + 1) : 0, k = iso ? 0 : this.explode + st * 1.15
      p.position.copy(d.base).addScaledVector(d.explode, k); p.quaternion.copy(d.baseQ)
      if (d.hinge) { const op = smooth(this.open[d.hinge.kind] ?? 0); if (op > 0) { q.setFromAxisAngle(d.hinge.axis, d.hinge.a * op); o.copy(d.hinge.o).applyQuaternion(q); p.position.add(d.hinge.o).sub(o); p.quaternion.premultiply(q) } }
    })
    this.fl.forEach(f => f.im.visible = !!this.flowsOn[f.f.kind] && !this.isolated && this.explode < .05 && this.step < 1)
  }
  private loop = (now: number) => {
    requestAnimationFrame(this.loop); const dt = Math.min(.05, (now - this.last) / 1000 || 0); this.last = now; if (!this.host || document.hidden || !this.asm) return
    this.tick(dt)
  }
  /** avance d'un pas ; appelée par la boucle et par les tests */
  tick(dt: number, force = false) {
    const a = this.asm!, ap = (c: number, t: number, s = 5) => calm ? t : Math.abs(t - c) < .001 ? t : c + (t - c) * Math.min(1, dt * s)
    const e0 = this.explode, s0 = this.step; this.explode = ap(this.explode, this.explodeT, 4); const ds = this.stepT - this.step; this.step = calm ? this.stepT : Math.abs(ds) < .002 ? this.stepT : this.step + clamp(ds, -dt * Math.max(1.1, Math.abs(ds) * 2.2), dt * Math.max(1.1, Math.abs(ds) * 2.2))
    let mv = e0 !== this.explode || s0 !== this.step; for (const k in this.openT) { const o = this.open[k] ?? 0, n = calm ? this.openT[k] : o + clamp(this.openT[k] - o, -dt * 1.1, dt * 1.1); if (n !== o) { this.open[k] = n; mv = true } }
    if (mv) { this.place(); const k = this.tech(); if (s0 !== this.step || k !== this.wasTech) this.applyAll(); this.wasTech = k; this.wake(6) }
    if (this.tw) { const w = this.tw; w.k = Math.min(1, w.k + dt / w.d); const s = smooth(w.k); this.cam.position.lerpVectors(w.p0, w.p1, s); this.ctl.target.lerpVectors(w.t0, w.t1, s); if (w.k >= 1) this.tw = null; this.wake(6) }
    const anim = this.playing && !!a.update; if (anim) { this.theta += dt * this.rpm / 60 * Math.PI * 2; this.t += dt; a.update!({ theta: this.theta, t: this.t, dt, rpm: this.rpm, p: this.params }); this.dial.rotation.y = -this.theta; this.wake(2) }
    if (this.fl.some(f => f.im.visible)) this.runFlows()
    this.ctl.autoRotate = this.autoRotate && !calm; this.ctl.autoRotateSpeed = .55; if (this.ctl.autoRotate) this.wake(2); this.ctl.update(dt)
    if (this.awake > 0 || force) { this.awake--; this.r.render(this.scene, this.cam); this.onFrame?.() }
  }
  private runFlows() { const M = new THREE.Matrix4(); this.fl.forEach(f => { if (!f.im.visible) return; const N = f.tab.length - 1, sp = f.f.kind === 'gaz' || f.f.kind === 'air' ? 1.5 : 1; for (let i = 0; i < f.n; i++) { const u = ((i / f.n + this.theta * .018 * sp) % 1 + 1) % 1 * N, k = Math.floor(u), p = v3().lerpVectors(f.tab[k], f.tab[Math.min(N, k + 1)], u - k); M.makeTranslation(p.x, p.y, p.z); f.im.setMatrixAt(i, M) } f.im.instanceMatrix.needsUpdate = true }); this.wake(2) }
  poke() { const a = this.asm; a?.update?.({ theta: this.theta, t: this.t, dt: 0, rpm: this.rpm, p: this.params }); this.dial.rotation.y = -this.theta; this.runFlows(); this.wake() }
  /* ---- caméra ---- */
  lastView = 'hero'
  private fit(r: number) { const f = THREE.MathUtils.degToRad(this.cam.fov) / 2, h = Math.atan(Math.tan(f) * this.cam.aspect); return r / Math.sin(Math.min(f, h)) }
  go(p: THREE.Vector3, t: THREE.Vector3, now = false, d = .95) { if (this.failed) return; this.ctl.minDistance = 0; this.ctl.maxDistance = this.asm?.key.startsWith('car') ? 14 : 40; if (now || calm) { this.cam.position.copy(p); this.ctl.target.copy(t); this.tw = null; this.ctl.update() } else this.tw = { p0: this.cam.position.clone(), p1: p, t0: this.ctl.target.clone(), t1: t, k: 0, d }; this.wake(60) }
  view(n: string, now = false) {
    const a = this.asm; if (!a || this.failed) return; const k = this.tech(); this.lastView = n; if (k !== this.tech()) this.applyAll(); const car = a.key.startsWith('car'), c = a.center.clone(), ex = this.explodeT > .5 ? a.exr ?? 1.45 : 1
    const D = this.fit(a.radius * (car ? lerp(.96, .68, clamp((this.cam.aspect - 1) / .75, 0, 1)) * (this.shift ? 1.2 : 1) : .92)) * ex, dir: Record<string, THREE.Vector3> = { hero: car ? v3(.8, .3, .72) : v3(.72, .42, .78), arriere: v3(-.85, .3, .62), profil: v3(0, .08, 1), face: v3(1, .1, .001), dessus: v3(.001, 1, .02), dessous: v3(.35, -.85, .5), gauche: v3(.5, .35, -.85) }
    if (n === 'int') { const s = a as Assembly & { surf?: { v: { shape: { cowl: number; doorF: number } }; H: number; x: (d: number) => number } }; if (s.surf) { const q = s.surf, x = q.x(q.v.shape.doorF + .95); this.go(v3(x - .62, q.H - .2, .03), v3(x + .1, q.H - .42, -.03), now); return } }
    this.go(c.clone().addScaledVector((dir[n] ?? dir.hero).clone().normalize(), D), c, now)
  }
  focus(p: Part, zoom = 1.9) { const b = new THREE.Box3(); p.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) b.expandByObject(m) }); if (b.isEmpty()) return; const c = b.getCenter(v3()), r = Math.max(.03, b.getSize(v3()).length() / 2); let d = this.cam.position.clone().sub(this.ctl.target).normalize(); const cc = this.asm!.center; if (this.asm!.key.startsWith('car')) { const o = c.clone().sub(cc); if (Math.abs(o.z) > .3 && Math.sign(o.z) !== Math.sign(d.z)) d.z *= -1; if (c.y < .45 && !p.userData.part.skin && d.y > .1 && !['roue', 'jante', 'pneu', 'disque', 'etrier'].includes(p.userData.part.id)) d.y = .12; d.normalize() } this.go(c.clone().addScaledVector(d, this.fit(r) * zoom / 1.45), c) }
  /* ---- interaction ---- */
  select(p: Part | null, focus = true) { const o = this.sel; this.sel = p; o && this.apply(o); if (p) { this.apply(p); if (focus) this.focus(p) } this.hi(); this.onSelect(p); this.wake() }
  find(id: string, i = 0) { const l = this.asm?.parts.filter(p => p.userData.part.id === id) ?? []; return l[i] ?? null }
  isolate(p: Part | null) { this.isolated = p; this.applyAll(); this.place(); p ? this.focus(p, 1.7) : this.view(this.lastView) }
  hide(p: Part) { this.hidden.add(p); this.select(null); this.applyAll() }
  restore() { this.hidden.clear(); this.isolated = null; this.explodeT = 0; this.stepT = 0; for (const k in this.openT) this.openT[k] = 0; this.applyAll(); this.place(); this.wake() }
  setCut(v: number | null, axis = this.cutAxis) { const was = this.cut !== null, a = this.asm; this.cut = v; this.cutAxis = axis; if (v !== null && a) { const n = axis === 'z' ? v3(0, 0, -1) : axis === 'x' ? v3(-1, 0, 0) : v3(0, -1, 0), c = axis === 'z' ? a.center.z : axis === 'x' ? a.center.x : a.center.y, w = a.key.startsWith('car') && axis !== 'x' ? a.radius * .42 : a.radius * (axis === 'x' ? 1 : .6); this.plane.normal.copy(n); this.plane.constant = c + v * w } if (was !== (v !== null)) this.applyAll(); this.wake() }
  hit(x: number, y: number): Part | null {
    const a = this.asm; if (!a) return null; const b = this.r.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1), this.cam)
    const l: THREE.Object3D[] = []; a.parts.forEach(p => { if (p.visible && !p.userData.ghost) p.traverse(o => { if ((o as THREE.Mesh).isMesh) l.push(o) }) })
    for (const h of this.ray.intersectObjects(l, false)) { let o: THREE.Object3D | null = h.object; while (o && !o.userData.part) o = o.parent; if (!o) continue; if (o.userData.cutOn && this.plane.distanceToPoint(h.point) < 0) continue; const m = (h.object as THREE.Mesh).material as THREE.Material; if (m.name === 'glassCar' && this.lastView === 'int') continue; return o as Part }
    return null
  }
  private bind(el: HTMLElement) {
    let x = 0, y = 0, t = 0, lm = 0, multi = false
    el.addEventListener('pointerdown', e => { if (!e.isPrimary) { multi = true; return } multi = false; x = e.clientX; y = e.clientY; t = performance.now() })
    el.addEventListener('pointerup', e => { if (!this.pick || multi || !e.isPrimary || Math.hypot(e.clientX - x, e.clientY - y) > 8 || performance.now() - t > 600) return; const p = this.hit(e.clientX, e.clientY); this.select(p) })
    el.addEventListener('pointermove', e => { if (!this.pick || e.pointerType !== 'mouse' || e.buttons) return; const n = performance.now(); if (n - lm < 55) return; lm = n; const p = this.hit(e.clientX, e.clientY); el.style.cursor = p ? 'pointer' : 'grab'; if (p !== this.hov) { const o = this.hov; this.hov = p; o && this.apply(o); p && this.apply(p); this.hi(); this.wake() } this.onHover(p, e.clientX, e.clientY) })
    el.addEventListener('pointerleave', () => { const o = this.hov; this.hov = null; o && this.apply(o); this.hi(); this.onHover(null, 0, 0); this.wake() })
  }
}
let inst: Stage | null = null
export const getStage = () => (inst ??= new Stage())
export { FLOWC, lerp }
