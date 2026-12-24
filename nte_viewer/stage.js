import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// A full-screen studio sweep, also rendered into opaque PNG exports.
function background() {
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { base: { value: new T.Color() }, center: { value: new T.Vector2() }, ratio: { value: 1 } },
    vertexShader: `
      varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 base;
      uniform vec2 center;
      uniform float ratio;
      void main(){
        vec2 p=(v-center)*vec2(ratio,1.);
        float falloff=exp(-3.8*dot(p,p));
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 color=base*(.91+.11*v.y+.085*falloff)+.023*falloff;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(noise-.5)/255.;
      }`,
  });
  const bg = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  bg.frustumCulled = false;
  bg.renderOrder = -100;
  return bg;
}

function floor() {
  const platform = new T.Group();
  const paint = (opacity) =>
    new T.MeshBasicMaterial({
      color: 0x689e95,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
    });
  for (const [radius, width, opacity] of [
    [1.48, 0.009, 0.45],
    [1.58, 0.005, 0.34],
    [1.16, 0.006, 0.23],
  ]) {
    const line = new T.Mesh(new T.RingGeometry(radius, radius + width, 192), paint(opacity));
    line.rotation.x = -Math.PI / 2;
    platform.add(line);
  }
  const ticks = new T.InstancedMesh(new T.BoxGeometry(0.012, 0.004, 0.044), paint(0.54), 120);
  const tmp = new T.Object3D();
  for (let j = 0; j < 120; j++) {
    const a = (j * Math.PI) / 60;
    tmp.position.set(1.53 * Math.sin(a), 0, 1.53 * Math.cos(a));
    tmp.rotation.y = a;
    tmp.scale.set(j % 10 === 0 ? 2 : 1, 1, j % 10 === 0 ? 2 : 0.6);
    tmp.updateMatrix();
    ticks.setMatrixAt(j, tmp.matrix);
  }
  platform.add(ticks);
  return platform;
}

const palette = {
  Day: [0xfff6e9, 0xcafcff, 0xf4fcff, 0xcbd1d5],
  Dusk: [0xffbd8a, 0xf9bedc, 0xffddcb, 0x9273ae],
  Night: [0x92c8ff, 0x95ffed, 0x8392d3, 0x6e7299],
};
export class Stage {
  constructor(canvas) {
    const renderer = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = (this.scene = new T.Scene());
    this.camera = new T.PerspectiveCamera(30, 1, 0.015, 120);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.minDistance = 0.22;
    this.orbit.maxDistance = 32;
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.16;
    this.orbit.panSpeed = 0.8;
    this.orbit.rotateSpeed = 0.75;
    this.orbit.addEventListener('change', () => {
      this.dirty = true;
    });

    this.bg = background();
    this.rings = floor();
    this.plane = new T.Mesh(
      new T.PlaneGeometry(50, 50),
      new T.ShadowMaterial({ opacity: 0.16, color: 0x14292c }),
    );
    this.plane.rotation.x = -Math.PI / 2;
    this.plane.position.y = -0.009;
    this.plane.receiveShadow = true;
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const ctx = shadowCanvas.getContext('2d');
    const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, '#10202360');
    fade.addColorStop(1, '#10202300');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
    this.contact = new T.Mesh(
      new T.PlaneGeometry(2.15, 1.34),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(shadowCanvas),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.position.y = 0.002;

    const key = (this.key = new T.DirectionalLight());
    key.castShadow = true;
    Object.assign(key.shadow.camera, {
      left: -3.7,
      right: 3.7,
      top: 3.7,
      bottom: -3.7,
      near: 0.1,
      far: 22,
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.setScalar(1024);
    key.shadow.normalBias = 0.016;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 3;
    this.rim = new T.DirectionalLight();
    this.rim.position.set(2, 3, -4);
    this.fill = new T.HemisphereLight();
    scene.add(this.bg, this.rings, this.plane, this.contact, key, this.rim, this.fill);
    const room = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, 0.03, 0.1, 100, { size: 64 }).texture;
    room.dispose();
    pmrem.dispose();
    scene.environmentIntensity = 0.26;
    this.light = { rig: 'Day', angle: 38, key: 1.65, fill: 1.22, rim: 1.45 };
    this.illuminate();
    this.setBackground('#e6eceb');
    this.group = new T.Group();
    scene.add(this.group);
  }
  illuminate() {
    const { rig, angle, key, fill, rim } = this.light;
    const colors = palette[rig],
      a = (angle * Math.PI) / 180;
    this.key.color.set(colors[0]);
    this.key.position.set(5 * Math.sin(a), 7, 5 * Math.cos(a));
    this.rim.color.set(colors[1]);
    this.fill.color.set(colors[2]);
    this.fill.groundColor.set(colors[3]);
    this.key.intensity = key;
    this.rim.intensity = rim;
    this.fill.intensity = fill;
    this.dirty = true;
  }
  setBackground(hex) {
    this.bg.material.uniforms.base.value.set(hex);
    this.dirty = true;
  }
  setShadow(enabled) {
    this.contact.visible = this.plane.visible = this.key.castShadow = enabled;
    this.dirty = true;
  }
  measure(subject) {
    subject.root.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(subject.root, true);
    const size = bounds.getSize(new T.Vector3());
    if (!Number.isFinite(size.length()) || size.y <= 0) throw Error('No visible 3D model found.');
    subject.scale = 3 / size.y;
    subject.width = size.x * subject.scale;
    subject.center = bounds.getCenter(new T.Vector3()).multiplyScalar(-subject.scale);
    subject.center.y = -bounds.min.y * subject.scale;
  }
  mount(subject) {
    this.subject = subject;
    this.group.position.copy(subject.center);
    this.group.scale.setScalar(subject.scale);
    this.group.add(subject.root);
    this.group.updateMatrixWorld(true);
    this.skeleton = new T.SkeletonHelper(subject.root);
    this.skeleton.visible = false;
    this.skeleton.material.depthTest = false;
    this.skeleton.renderOrder = 10;
    this.scene.add(this.skeleton);
    this.materials = new Map();
    subject.root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      if (obj.isSkinnedMesh) obj.frustumCulled = false;
      this.materials.set(obj, obj.material);
    });
    this.alternates = [];
    this.frame('full');
  }
  shade(mode) {
    this.alternates.forEach((m) => m.dispose());
    this.alternates = [];
    const replace = (mat) => {
      if (mode === 'Original') return mat;
      const opts = {
        side: mat.side,
        transparent: mat.transparent,
        opacity: mat.opacity,
        alphaTest: mat.alphaTest,
      };
      let fresh;
      if (mode === 'Toon')
        fresh = new T.MeshToonMaterial({ ...opts, map: mat.map || null, color: mat.color || 0xffffff });
      if (mode === 'Clay') fresh = new T.MeshStandardMaterial({ ...opts, color: 0xddd9d2, roughness: 0.9 });
      if (mode === 'Wireframe')
        fresh = new T.MeshBasicMaterial({ ...opts, wireframe: true, color: 0x108777 });
      this.alternates.push(fresh);
      return fresh;
    };
    for (const [obj, mat] of this.materials)
      obj.material = Array.isArray(mat) ? mat.map(replace) : replace(mat);
    this.dirty = true;
  }
  unmount() {
    this.shade('Original');
    this.skeleton.removeFromParent();
    this.skeleton.dispose();
    this.group.clear();
    this.materials.clear();
  }
  resize(panel, hidden) {
    const w = innerWidth,
      h = innerHeight;
    const short = h <= 560;
    const mobile = w <= 900 && !short;
    const left = !mobile && panel ? panel.right + 12 : 0;
    const top = hidden ? 0 : short ? 34 : w <= 760 ? 94 : 54;
    const bottom = hidden
      ? 0
      : mobile && panel
        ? h - panel.top + 4
        : h - document.querySelector('footer').getBoundingClientRect().top + 8;
    const area = Math.max(70, h - top - bottom);
    const usableWidth = Math.max(100, w - left - (mobile ? 20 : 60));
    const scale = Math.min(area, usableWidth / Math.max(0.75, this.subject.width / 3));
    const ratio = scale / h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3500000 / (w * h))));
    this.renderer.setSize(w, h, false);
    this.camera.setViewOffset(w, h, -left / 2, (bottom - top) / 2, w, h);
    const uniforms = this.bg.material.uniforms;
    uniforms.center.value.set(0.5 + left / (2 * w), 0.5 + (bottom - top) / (2 * h));
    uniforms.ratio.value = w / h;
    if (this.ratio) {
      const delta = this.camera.position.clone().sub(this.orbit.target);
      this.camera.position.copy(this.orbit.target).addScaledVector(delta, this.ratio / ratio);
    }
    this.ratio = ratio;
    this.dirty = true;
  }
  frame(mode) {
    const close = mode === 'face',
      bot = this.subject.preview;
    const height = close ? (bot ? 1.87 : 1.06) : 3.44;
    const distance = height / (2 * Math.tan(T.MathUtils.degToRad(this.camera.fov / 2)) * (this.ratio || 1));
    this.orbit.enableDamping = false;
    this.orbit.update();
    this.orbit.enableDamping = true;
    this.orbit.target.set(0, close ? (bot ? 1.99 : 2.58) : 1.48, 0);
    const angle = bot ? -0.29 : 0;
    this.camera.position
      .set(Math.sin(angle), close ? 0.025 : bot ? 0.12 : 0.064, Math.cos(angle))
      .normalize()
      .multiplyScalar(distance)
      .add(this.orbit.target);
    this.orbit.update();
    this.dirty = true;
  }
  render() {
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }
  screenshot(transparent, character) {
    const filename = this.subject.preview ? 'studio-preview.png' : character + '.png';
    const { bg, contact, plane, rings } = this;
    const items = [bg, contact, plane, rings],
      visible = items.map((o) => o.visible);
    if (transparent) items.forEach((o) => (o.visible = false));
    this.render();
    this.renderer.domElement.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.download = filename;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    });
    items.forEach((o, i) => (o.visible = visible[i]));
    this.dirty = true;
  }
}
