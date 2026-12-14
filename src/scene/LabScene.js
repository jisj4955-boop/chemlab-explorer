import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ELEMENTS } from '../data/molecules.js';

const TAU = Math.PI * 2;

function seededRandom(seed = 12345) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export class LabScene {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.camera.position.set(0, 2.7, 8);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xf5faf9, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.domElement.setAttribute('aria-label', '可拖拽旋转的三维化学实验模型');
    this.renderer.domElement.setAttribute('role', 'img');
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 16;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.target.set(0, 0.2, 0);

    this.scene.add(new THREE.AmbientLight(0xd8e8e4, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4, 7, 5);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x87a7ff, 14, 30);
    rim.position.set(-5, 2, -4);
    this.scene.add(rim);
    const warm = new THREE.PointLight(0xffb18f, 9, 24);
    warm.position.set(4, -1, 3);
    this.scene.add(warm);

    this.modelRoot = new THREE.Group();
    this.scene.add(this.modelRoot);
    this.animated = [];
    this.playing = true;
    this.elapsed = 0;
    this.lastTime = performance.now();
    this.createBackdrop();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.animate = this.animate.bind(this);
    this.renderer.setAnimationLoop(this.animate);
  }

  createBackdrop() {
    const random = seededRandom(42);
    const positions = [];
    for (let i = 0; i < 340; i += 1) {
      positions.push((random() - 0.5) * 24, (random() - 0.5) * 15, -3 - random() * 8);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.dust = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0x78c8c0, size: 0.02, transparent: true, opacity: 0.4 }),
    );
    this.scene.add(this.dust);

    this.grid = new THREE.PolarGridHelper(8, 16, 8, 96, 0xb9cfcc, 0xd8e4e2);
    this.grid.position.y = -2.15;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.18;
    this.scene.add(this.grid);
  }

  material(color, options = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: options.roughness ?? 0.32,
      metalness: options.metalness ?? 0.15,
      emissive: options.emissive ?? color,
      emissiveIntensity: options.emissiveIntensity ?? 0.08,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      side: options.side ?? THREE.FrontSide,
      depthWrite: options.depthWrite ?? true,
    });
  }

  sphere(radius, color, position = [0, 0, 0], options = {}) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 36, 24),
      this.material(color, options),
    );
    mesh.position.set(...position);
    return mesh;
  }

  cylinderBetween(start, end, radius, color, options = {}) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, direction.length(), 12),
      this.material(color, options),
    );
    mesh.position.copy(a.add(b).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return mesh;
  }

  tube(points, radius, color, options = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 48, radius, 10, false),
      this.material(color, options),
    );
    return { mesh, curve };
  }

  label(text, position, color = '#21423e', scale = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, 512, 128);
    context.fillStyle = 'rgba(255, 255, 255, 0.92)';
    context.beginPath();
    context.roundRect(42, 18, 428, 88, 28);
    context.fill();
    context.strokeStyle = `${color}55`;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#173c38';
    context.font = '500 42px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 256, 64, 390);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.position.set(...position);
    sprite.scale.set(2.5 * scale, 0.625 * scale, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  pedestal(radius = 2.2) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.06, 0.16, 80),
      this.material('#123038', { roughness: 0.52, metalness: 0.5, emissive: '#0b1c21', emissiveIntensity: 0.12 }),
    );
    base.position.y = -1.95;
    group.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.9, 0.012, 6, 96),
      new THREE.MeshBasicMaterial({ color: 0x72dfcc, transparent: true, opacity: 0.46 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.85;
    group.add(ring);
    return group;
  }

  clearModel() {
    this.scene.remove(this.modelRoot);
    this.modelRoot.traverse((object) => {
      object.geometry?.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          material.map?.dispose();
          material.dispose();
        }
      }
    });
    this.modelRoot = new THREE.Group();
    this.scene.add(this.modelRoot);
    this.animated = [];
  }

  setExperiment(lesson, result, state = {}) {
    this.lesson = lesson;
    this.result = result;
    this.playing = state.playing ?? true;
    this.controls.autoRotate = this.playing;
    this.clearModel();
    const structural = ['atom', 'molecule', 'crystal'].includes(lesson.scene);
    this.grid.visible = !structural;
    if (!structural) this.modelRoot.add(this.pedestal(lesson.scene === 'redox' ? 3.9 : 2.2));

    switch (lesson.scene) {
      case 'atom': this.buildAtom(result.visual); break;
      case 'molecule': this.buildMolecule(result.visual); break;
      case 'crystal': this.buildCrystal(result.visual); break;
      case 'redox': this.buildRedox(result.visual); break;
      case 'energy': this.buildEnergy(result.visual); break;
      case 'titration': this.buildTitration(result.visual); break;
      case 'precipitation': this.buildPrecipitation(result.visual); break;
      case 'coordination': this.buildCoordination(result.visual); break;
      case 'coupled': this.buildCoupled(result.visual); break;
      case 'catalysis': this.buildBeakerScene({ color: '#e5b56b', kind: 'catalysis', ...result.visual }); break;
      case 'kinetics': this.buildBeakerScene({ color: '#d6b967', kind: 'kinetics', ...result.visual }); break;
      case 'dynamic':
      case 'equilibrium': this.buildBeakerScene({ color: '#75cfc4', kind: 'equilibrium', ...result.visual }); break;
      case 'acid': this.buildBeakerScene({ color: '#7c9be8', kind: 'acid', ...result.visual }); break;
      case 'buffer': this.buildBeakerScene({ color: '#66cdbc', kind: 'buffer', ...result.visual }); break;
      default: this.buildBeakerScene({ color: '#6ba7c9', kind: 'solution', ...result.visual });
    }

    const wide = lesson.scene === 'redox';
    this.camera.position.set(0, wide ? 3.8 : 2.8, wide ? 11 : 8);
    this.controls.target.set(0, 0.15, 0);
    this.controls.update();
  }

  buildAtom({ atomicNumber, electrons, charge, symbol }) {
    const random = seededRandom(atomicNumber * 17);
    const nucleus = new THREE.Group();
    const nucleons = Math.min(atomicNumber, 18);
    for (let i = 0; i < nucleons; i += 1) {
      const angle = random() * TAU;
      const radius = random() * 0.48;
      const particle = this.sphere(0.22, i % 2 ? '#e97b60' : '#35b6a5', [
        Math.cos(angle) * radius,
        (random() - 0.5) * 0.65,
        Math.sin(angle) * radius,
      ], { emissiveIntensity: 0.08 });
      nucleus.add(particle);
    }
    this.modelRoot.add(nucleus);
    this.animated.push({ type: 'spin', object: nucleus, speed: 0.16 });

    let remaining = electrons;
    const capacities = [2, 8, 8];
    capacities.forEach((capacity, shell) => {
      const count = Math.min(capacity, Math.max(0, remaining));
      remaining -= count;
      const radius = 1.35 + shell * 0.67;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.012, 6, 100),
        new THREE.MeshBasicMaterial({ color: shell === 1 ? 0xd47443 : 0x278f84, transparent: true, opacity: 0.56 }),
      );
      ring.rotation.set(0.35 + shell * 0.36, shell * 0.6, 0.25 + shell * 0.4);
      this.modelRoot.add(ring);
      const orbit = new THREE.Group();
      orbit.rotation.copy(ring.rotation);
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * TAU;
        orbit.add(this.sphere(0.125, '#168b7d', [Math.cos(angle) * radius, Math.sin(angle) * radius, 0], {
          emissive: '#35b6a5', emissiveIntensity: 0.3, roughness: 0.38,
        }));
      }
      this.modelRoot.add(orbit);
      this.animated.push({ type: 'orbit', object: orbit, speed: 0.18 + shell * 0.08 });
    });
    const chargeText = charge === 0 ? '中性原子' : `净电荷 ${charge > 0 ? '+' : '−'}${Math.abs(charge)}`;
    this.modelRoot.add(this.label(`${symbol} · ${chargeText}`, [0, -1.65, 0], charge === 0 ? '#dceceb' : '#ffad86', 0.85));
  }

  buildMolecule({ molecule, showBonds }) {
    const group = new THREE.Group();
    if (showBonds) {
      for (const [from, to] of molecule.bonds) {
        group.add(this.cylinderBetween(
          molecule.atoms[from].position,
          molecule.atoms[to].position,
          0.095,
          '#8ca5aa',
          { roughness: 0.45, emissive: '#3b6066', emissiveIntensity: 0.15 },
        ));
      }
    }
    molecule.atoms.forEach((atom) => {
      const element = ELEMENTS[atom.element];
      const sphere = this.sphere(element.radius, element.color, atom.position, {
        roughness: 0.25, metalness: 0.08, emissiveIntensity: 0.13,
      });
      group.add(sphere);
      group.add(this.label(atom.element, [atom.position[0], atom.position[1] + element.radius + 0.38, atom.position[2]], element.color, 0.42));
    });
    this.modelRoot.add(group);
    this.modelRoot.add(this.label(`${molecule.formula} · ${molecule.geometry}`, [0, -1.7, 0], '#dceceb', 0.8));
    this.animated.push({ type: 'breathe', object: group, speed: 0.8 });
  }

  buildCrystal({ layers, separation, packing }) {
    if (packing) {
      this.buildUnitCell(packing);
      return;
    }
    const group = new THREE.Group();
    const n = layers + 1;
    const spacing = 0.92;
    const linePoints = [];
    const getPosition = (x, y, z) => [
      (x - (n - 1) / 2) * spacing,
      (y - (n - 1) / 2) * spacing * (1 + separation),
      (z - (n - 1) / 2) * spacing,
    ];
    for (let x = 0; x < n; x += 1) {
      for (let y = 0; y < n; y += 1) {
        for (let z = 0; z < n; z += 1) {
          const sodium = (x + y + z) % 2 === 0;
          const position = getPosition(x, y, z);
          group.add(this.sphere(sodium ? 0.24 : 0.31, sodium ? '#a48cff' : '#76dda0', position, {
            emissiveIntensity: 0.24,
          }));
          if (x < n - 1) linePoints.push(...position, ...getPosition(x + 1, y, z));
          if (y < n - 1) linePoints.push(...position, ...getPosition(x, y + 1, z));
          if (z < n - 1) linePoints.push(...position, ...getPosition(x, y, z + 1));
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(linePoints, 3));
    group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x66888b, transparent: true, opacity: 0.28 })));
    this.modelRoot.add(group);
    this.modelRoot.add(this.label('Na⁺', [-1.2, -1.75, 0], '#b3a3ff', 0.48));
    this.modelRoot.add(this.label('Cl⁻', [1.2, -1.75, 0], '#88e6ad', 0.48));
    this.animated.push({ type: 'breathe', object: group, speed: 0.45 });
  }

  buildUnitCell(packing) {
    const group = new THREE.Group();
    const edge = 2.5;
    const half = edge / 2;
    const corners = [];
    for (const x of [-half, half]) {
      for (const y of [-half, half]) {
        for (const z of [-half, half]) corners.push([x, y, z]);
      }
    }
    const faceCenters = [
      [-half, 0, 0], [half, 0, 0], [0, -half, 0], [0, half, 0], [0, 0, -half], [0, 0, half],
    ];
    const edgeCenters = [];
    for (const fixed of [-half, half]) {
      for (const other of [-half, half]) {
        edgeCenters.push([0, fixed, other], [fixed, 0, other], [fixed, other, 0]);
      }
    }
    const addSphere = (position, color, radius = 0.23) => {
      group.add(this.sphere(radius, color, position, { emissiveIntensity: 0.2, roughness: 0.4 }));
    };
    const mono = packing === 'bcc' ? '#e5a06f' : packing === 'fcc' ? '#68bdae' : '#8aa5df';
    let label = '简单立方 · Z=1 · CN=6';
    if (packing === 'nacl') {
      corners.forEach((position) => addSphere(position, '#76dda0', 0.3));
      faceCenters.forEach((position) => addSphere(position, '#76dda0', 0.3));
      edgeCenters.forEach((position) => addSphere(position, '#a48cff', 0.22));
      addSphere([0, 0, 0], '#a48cff', 0.22);
      label = 'NaCl 型 · 4 NaCl · CN=6';
    } else if (packing === 'cscl') {
      corners.forEach((position) => addSphere(position, '#76dda0', 0.28));
      addSphere([0, 0, 0], '#a48cff', 0.32);
      label = 'CsCl 型 · 1 CsCl · CN=8';
    } else {
      corners.forEach((position) => addSphere(position, mono));
      if (packing === 'bcc') {
        addSphere([0, 0, 0], mono, 0.27);
        label = '体心立方 · Z=2 · CN=8';
      }
      if (packing === 'fcc') {
        faceCenters.forEach((position) => addSphere(position, mono, 0.27));
        label = '面心立方 · Z=4 · CN=12';
      }
    }
    const box = new THREE.BoxGeometry(edge, edge, edge);
    const edges = new THREE.EdgesGeometry(box);
    group.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x4f7779, transparent: true, opacity: 0.5 })));
    this.modelRoot.add(group);
    this.modelRoot.add(this.label(label, [0, -1.85, 0], '#dceceb', 0.72));
    if (packing === 'nacl' || packing === 'cscl') {
      this.modelRoot.add(this.label('绿球：Cl⁻　紫球：Na⁺ / Cs⁺（半径为示意）', [0, 1.85, 0], '#dceceb', 0.48));
    }
    this.animated.push({ type: 'breathe', object: group, speed: 0.25 });
  }

  createBeaker(liquidColor = '#5bb4bd', scale = 1) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.25, 2.65, 64, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xaad8dc, transparent: true, opacity: 0.16, roughness: 0.08,
        metalness: 0.05, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    glass.position.y = -0.25;
    group.add(glass);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.035, 10, 64),
      this.material('#a8d7d8', { transparent: true, opacity: 0.55, emissiveIntensity: 0.15 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.075;
    group.add(rim);
    const base = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 64),
      new THREE.MeshPhysicalMaterial({ color: 0x8fc5ca, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = -1.575;
    group.add(base);
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(1.31, 1.18, 1.35, 64),
      new THREE.MeshPhysicalMaterial({
        color: liquidColor, transparent: true, opacity: 0.42, roughness: 0.15,
        metalness: 0.05, emissive: liquidColor, emissiveIntensity: 0.13, depthWrite: false,
      }),
    );
    liquid.position.y = -0.85;
    group.add(liquid);
    const surface = new THREE.Mesh(
      new THREE.CircleGeometry(1.31, 64),
      new THREE.MeshBasicMaterial({ color: liquidColor, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = -0.17;
    group.add(surface);
    this.animated.push({ type: 'surface', object: surface, speed: 0.6 });
    for (let i = 0; i < 5; i += 1) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(i % 2 ? 0.18 : 0.3, 0.015, 0.015),
        new THREE.MeshBasicMaterial({ color: 0xc2e1e1, transparent: true, opacity: 0.45 }),
      );
      tick.position.set(0.86, -1.15 + i * 0.4, 1.12);
      group.add(tick);
    }
    return group;
  }

  addParticles(group, { kind = 'solution', ratio = 0.5, rate = 1, temperature = 298 }) {
    const random = seededRandom(100 + Math.round(ratio * 100));
    const count = kind === 'equilibrium' ? 38 : 30;
    for (let i = 0; i < count; i += 1) {
      const isProduct = i / count < ratio;
      let color = isProduct ? '#ff9f82' : '#78e6d0';
      if (kind === 'buffer') color = isProduct ? '#a8a2ff' : '#78e6d0';
      if (kind === 'solution') color = i % 2 ? '#a48cff' : '#76dda0';
      if (kind === 'catalysis') color = isProduct ? '#ffe095' : '#eaa66d';
      const radius = random() * 0.88;
      const angle = random() * TAU;
      const base = [Math.cos(angle) * radius, -1.35 + random() * 1.1, Math.sin(angle) * radius];
      const particle = this.sphere(kind === 'equilibrium' ? 0.09 : 0.075, color, base, {
        emissiveIntensity: 0.75, roughness: 0.4,
      });
      group.add(particle);
      this.animated.push({
        type: 'particle', object: particle, base, phase: random() * TAU,
        speed: (0.35 + random() * 0.45) * Math.min(4, Math.sqrt(Math.max(rate, 0.02))) * Math.sqrt(temperature / 298),
      });
    }
  }

  buildBeakerScene(visual) {
    const group = this.createBeaker(visual.color);
    this.modelRoot.add(group);
    const ratio = visual.ratio ?? visual.ionization ?? (visual.kind === 'solution' ? 0.5 : 0.35);
    this.addParticles(group, {
      kind: visual.kind,
      ratio: Math.min(0.95, Math.max(0.05, ratio || 0.05)),
      rate: visual.rate ?? 1,
      temperature: visual.temperature ?? 298,
    });
    if (visual.kind === 'catalysis' && visual.catalyst) {
      for (let i = 0; i < 7; i += 1) {
        const angle = (i / 7) * TAU;
        group.add(this.sphere(0.12, '#fff2b0', [Math.cos(angle) * 0.65, -1.25, Math.sin(angle) * 0.65], {
          emissive: '#f4cf70', emissiveIntensity: 1.2,
        }));
      }
    }
    const text = visual.kind === 'buffer' ? 'HA / A⁻' : visual.kind === 'acid' ? 'HA / H₃O⁺ / A⁻' : visual.kind === 'equilibrium' ? 'A ⇌ B' : visual.kind === 'solution' ? '溶质粒子 + H₂O' : '反应粒子（示意）';
    this.modelRoot.add(this.label(text, [0, -1.82, 0], '#dceceb', 0.65));
  }

  buildEnergy({ energy, temperature }) {
    const leftY = 0;
    const rightY = Math.max(-1.1, Math.min(1.1, energy / 70));
    const left = this.sphere(0.5, '#78e6d0', [-1.55, leftY, 0], { emissiveIntensity: 0.35 });
    const right = this.sphere(0.5, energy < 0 ? '#ffad86' : '#91aaff', [1.55, rightY, 0], { emissiveIntensity: 0.35 });
    this.modelRoot.add(left, right);
    this.modelRoot.add(this.cylinderBetween([-1.55, -1.65, 0], [-1.55, leftY, 0], 0.025, '#42656b'));
    this.modelRoot.add(this.cylinderBetween([1.55, -1.65, 0], [1.55, rightY, 0], 0.025, '#42656b'));
    const { mesh } = this.tube([
      [-1.1, leftY, 0], [-0.4, leftY + 0.4, 0], [0.4, rightY + 0.4, 0], [1.1, rightY, 0],
    ], 0.035, '#d4e5df', { emissiveIntensity: 0.35 });
    this.modelRoot.add(mesh);
    this.modelRoot.add(this.label('反应物', [-1.55, -0.8, 0], '#78e6d0', 0.5));
    this.modelRoot.add(this.label('产物', [1.55, rightY - 0.8, 0], energy < 0 ? '#ffad86' : '#91aaff', 0.5));
    this.modelRoot.add(this.label(`${temperature} K · 温度不是速率读数`, [0, -1.7, 0], '#dceceb', 0.62));
    this.animated.push({ type: 'breathe', object: left, speed: 1 });
    this.animated.push({ type: 'breathe', object: right, speed: 1.2 });
  }

  buildTitration({ pH, added }) {
    const color = pH < 7 ? '#6ca8c7' : pH < 8.5 ? '#8f83cf' : '#d87591';
    const beaker = this.createBeaker(color);
    this.modelRoot.add(beaker);
    this.addParticles(beaker, { kind: 'acid', ratio: added, rate: 0.5 });
    const burette = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.6, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xb8dadd, transparent: true, opacity: 0.3, roughness: 0.1 }),
    );
    burette.position.set(0, 2.25, 0);
    this.modelRoot.add(burette);
    this.modelRoot.add(this.cylinderBetween([0, 0.95, 0], [0, 0.55, 0], 0.055, '#b8dadd'));
    const drop = this.sphere(0.075, '#c6edf2', [0, 0.48, 0], { emissive: '#78e6d0', emissiveIntensity: 0.8 });
    this.modelRoot.add(drop);
    this.animated.push({ type: 'drop', object: drop, speed: 0.9 + added * 2 });
    this.modelRoot.add(this.label('NaOH', [0.8, 2.5, 0], '#dceceb', 0.55));
    this.modelRoot.add(this.label(`pH ${pH.toFixed(2)}`, [0, -1.82, 0], pH < 7 ? '#78e6d0' : '#ff9cab', 0.72));
  }

  buildPrecipitation({ precipitate, color }) {
    const beaker = this.createBeaker('#8bb9c0');
    this.modelRoot.add(beaker);
    this.addParticles(beaker, { kind: 'solution', ratio: 0.5, rate: 0.3 });
    const random = seededRandom(78);
    const count = Math.min(90, Math.round(precipitate * 1800));
    for (let i = 0; i < count; i += 1) {
      const angle = random() * TAU;
      const radius = Math.sqrt(random()) * 0.85;
      beaker.add(this.sphere(0.075 + random() * 0.045, color, [
        Math.cos(angle) * radius, -1.45 + random() * Math.min(0.45, precipitate * 20), Math.sin(angle) * radius,
      ], { roughness: 0.8, emissiveIntensity: 0.02 }));
    }
    this.modelRoot.add(this.label(count ? '生成沉淀' : '无新沉淀', [0, -1.82, 0], count ? '#f0eee5' : '#78e6d0', 0.68));
  }

  buildCoordination({ fraction }) {
    const beaker = this.createBeaker(fraction > 0.5 ? '#a84555' : '#866b6d');
    this.modelRoot.add(beaker);
    this.addParticles(beaker, { kind: 'equilibrium', ratio: fraction, rate: 0.5 });
    const complex = new THREE.Group();
    complex.position.set(0, 1.55, 0);
    complex.add(this.sphere(0.34, '#e2a279', [-0.48, 0, 0], { emissiveIntensity: 0.3 }));
    complex.add(this.sphere(0.28, '#d9d5f2', [0.48, 0, 0], { emissiveIntensity: 0.25 }));
    complex.add(this.cylinderBetween([-0.2, 0, 0], [0.2, 0, 0], 0.045, '#c7d5d6'));
    this.modelRoot.add(complex);
    this.modelRoot.add(this.label('M + L ⇌ ML（1:1 简化模型）', [0, -1.82, 0], '#ffb0ae', 0.68));
    this.animated.push({ type: 'breathe', object: complex, speed: 1 });
  }

  buildRedox({ voltage, flow }) {
    const left = this.createBeaker('#739eb6', 0.68);
    left.position.x = -1.75;
    const right = this.createBeaker('#6789b8', 0.68);
    right.position.x = 1.75;
    this.modelRoot.add(left, right);
    const zinc = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.15, 0.65), this.material('#a9bbc5', { metalness: 0.75, roughness: 0.25 }));
    zinc.position.set(-1.75, 0.5, 0);
    const copper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.15, 0.65), this.material('#d99163', { metalness: 0.75, roughness: 0.25 }));
    copper.position.set(1.75, 0.5, 0);
    this.modelRoot.add(zinc, copper);
    const wire = this.tube([
      [-1.75, 1.55, 0], [-1.2, 2.45, 0], [0, 2.7, 0], [1.2, 2.45, 0], [1.75, 1.55, 0],
    ], 0.045, '#6e858a', { metalness: 0.7 });
    this.modelRoot.add(wire.mesh);
    for (let i = 0; i < 7; i += 1) {
      const electron = this.sphere(0.075, '#e9fff9', [0, 0, 0], { emissive: '#78e6d0', emissiveIntensity: 2 });
      this.modelRoot.add(electron);
      this.animated.push({ type: 'electron', object: electron, curve: wire.curve, offset: i / 7, speed: 0.12 * flow });
    }
    const bridge = this.tube([
      [-1.4, 0.25, -0.2], [-0.8, 1.15, -0.2], [0.8, 1.15, -0.2], [1.4, 0.25, -0.2],
    ], 0.12, '#c5d7d5', { transparent: true, opacity: 0.42 });
    this.modelRoot.add(bridge.mesh);
    this.modelRoot.add(this.label('Zn · 氧化', [-1.75, -1.65, 0], '#b9ccd5', 0.55));
    this.modelRoot.add(this.label('Cu · 还原', [1.75, -1.65, 0], '#efa77d', 0.55));
    this.modelRoot.add(this.label(`${voltage.toFixed(3)} V`, [0, 3.1, 0], '#78e6d0', 0.7));
  }

  buildCoupled({ dissolution, freeAmmonia }) {
    const beaker = this.createBeaker('#7d9cbc');
    this.modelRoot.add(beaker);
    this.addParticles(beaker, { kind: 'buffer', ratio: Math.min(0.9, freeAmmonia), rate: 0.5 });
    const random = seededRandom(93);
    const remaining = Math.max(8, 45 - Math.round(Math.log10(1 + dissolution * 1000) * 18));
    for (let i = 0; i < remaining; i += 1) {
      const angle = random() * TAU;
      const radius = Math.sqrt(random()) * 0.85;
      beaker.add(this.sphere(0.09, '#e5e8e2', [Math.cos(angle) * radius, -1.45 + random() * 0.16, Math.sin(angle) * radius], { roughness: 0.8 }));
    }
    this.modelRoot.add(this.label('AgCl(s) ⇌ Ag⁺ + Cl⁻', [0, -1.82, 0], '#dceceb', 0.63));
    this.modelRoot.add(this.label('Ag⁺ + 2NH₃ ⇌ [Ag(NH₃)₂]⁺', [0, 1.65, 0], '#aaa4ff', 0.65));
  }

  resetView() {
    const wide = this.lesson?.scene === 'redox';
    this.camera.position.set(0, wide ? 3.8 : 2.8, wide ? 11 : 8);
    this.controls.target.set(0, 0.15, 0);
    this.controls.update();
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  animate(now) {
    const delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.playing) {
      this.elapsed += delta;
      for (const item of this.animated) {
        if (item.type === 'spin') item.object.rotation.y += delta * item.speed;
        if (item.type === 'orbit') item.object.rotation.z += delta * item.speed;
        if (item.type === 'breathe') {
          const scale = 1 + Math.sin(this.elapsed * item.speed) * 0.015;
          item.object.scale.setScalar(scale);
        }
        if (item.type === 'surface') item.object.rotation.z += delta * 0.08;
        if (item.type === 'particle') {
          item.object.position.x = item.base[0] + Math.sin(this.elapsed * item.speed + item.phase) * 0.12;
          item.object.position.y = item.base[1] + Math.sin(this.elapsed * item.speed * 1.3 + item.phase) * 0.16;
          item.object.position.z = item.base[2] + Math.cos(this.elapsed * item.speed + item.phase) * 0.12;
        }
        if (item.type === 'drop') {
          const progress = (this.elapsed * item.speed) % 1;
          item.object.position.y = 0.48 - progress * 0.62;
          item.object.scale.setScalar(0.7 + progress * 0.35);
        }
        if (item.type === 'electron') {
          const t = ((this.elapsed * item.speed + item.offset) % 1 + 1) % 1;
          item.object.position.copy(item.curve.getPoint(t));
        }
      }
      this.dust.rotation.y += delta * 0.004;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearModel();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
