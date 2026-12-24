// Plays Setu's 3D file in a canvas. Needs: npm i three
//   const setu = new SetuPlayer(canvas); await setu.load('/mascot/setu.glb'); setu.play('listening');
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ONCE = new Set(['wave']); // plays once, then returns to idle

export class SetuPlayer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.NoToneMapping; // keeps the brand colours true
    r.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
    this.camera.position.set(0, 2.4, 11.3);
    this.camera.lookAt(0, 1.6, 0);
    this.scene.add(new THREE.HemisphereLight('#fff6ee', '#ffd9b8', 2.5));
    const key = new THREE.DirectionalLight('#fff0dc', 1.9);
    key.position.set(-3.5, 7, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 1, far: 20 });
    this.scene.add(key);
    this.clock = new THREE.Clock();
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.tick = this.tick.bind(this);
  }
  async load(src) {
    const gltf = await (src instanceof ArrayBuffer ? new GLTFLoader().parseAsync(src, '') : new GLTFLoader().loadAsync(src));
    this.model = gltf.scene;
    this.model.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !/^(eye|face|fx|lid)/.test(o.material.name); } });
    this.pivot.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = Object.fromEntries(gltf.animations.map((a) => [a.name, a]));
    this.mixer.addEventListener('finished', () => this.play('idle'));
    this.play('idle');
    this.clock.getDelta();
    this.tick();
    return Object.keys(this.clips);
  }
  /** name: a motion ('idle', 'wave', ...) or a held face ('face_happy', ...) */
  play(name, fade = 0.18) {
    const clip = this.clips?.[name];
    if (!clip) return console.warn('Setu has no clip called', name);
    const next = this.mixer.clipAction(clip);
    if (this.action === next && next.isRunning()) return;
    next.reset().setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    if (this.action && this.action !== next) next.crossFadeFrom(this.action, fade, false);
    next.play();
    this.action = next;
    this.current = name;
  }
  tick() {
    this.raf = requestAnimationFrame(this.tick);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const px = this.renderer.getPixelRatio();
    if (w && h && (this.canvas.width !== Math.floor(w * px) || this.canvas.height !== Math.floor(h * px))) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.mixer.update(Math.min(this.clock.getDelta(), 0.1));
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.model?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
    this.renderer.dispose();
  }
}
