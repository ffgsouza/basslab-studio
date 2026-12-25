import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PluckStep } from '../../music/handPlan';
import { BassTuning } from '../../music/types';
import { fretX, pressX, STRING_Z, stringY } from './bassGeometry';
import { BassModel, createBass } from './bassModel';
import {
  BASS_POSITION,
  BASS_ROTATION,
  ELBOW_HINT,
  FrettingCue,
  frettingGoal,
  HandGoal,
  pluckingGoal,
  StrokeOffset,
  strokeOffset,
} from './handPlacement';
import { createStrap } from './strap';
import { ArmSolution, Digit, DIGITS, HandRig, RestPose, Side } from './handRig';

export interface BassistCue {
  fretting: FrettingCue | null;
  /** Próxima nota: o dedo já se arma sobre a corda */
  upcoming: FrettingCue | null;
  pressing: boolean;
  pluck: PluckStep | null;
  nextPluck: PluckStep | null;
  /** Muda a cada ataque; null = mão armada, sem tocar */
  tick: number | null;
}

export type Shot = 'wide' | 'fretting' | 'plucking';
export interface Pane {
  shot: Shot;
  /** Frações do canvas, com origem no canto superior esquerdo */
  x: number;
  y: number;
  width: number;
  height: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const deg = THREE.MathUtils.degToRad;

const STROKE_MS = 260;
const FRETTING_TAU = 0.03;
const PLUCKING_TAU = 0.028;
const FINGERS = [1, 2, 3, 4] as const;
const toDigit = (finger: number) => (finger + 1) as Digit;

/** Posições que deslizam até o alvo com constante de tempo própria. */
class Glide {
  private values = new Map<string, THREE.Vector3>();
  constructor(private readonly tau: number) {}
  to(key: string, goal: THREE.Vector3, dt: number): THREE.Vector3 {
    const current = this.values.get(key);
    if (!current) {
      const start = goal.clone();
      this.values.set(key, start);
      return start.clone();
    }
    current.lerp(goal, 1 - Math.exp(-dt / this.tau));
    return current.clone();
  }
}

export class BassistScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly player = new THREE.Group();
  private readonly bassGroup = new THREE.Group();
  private bass: BassModel | null = null;
  private bones = new Map<string, THREE.Object3D>();
  private left: HandRig | null = null;
  private right: HandRig | null = null;
  private tuning: BassTuning | null = null;
  private cue: BassistCue | null = null;
  private strokeStart = -Infinity;
  /** Relógio do balanço do corpo: só anda enquanto há quadros */
  private bodyTime = 0;
  private readonly leftGlide = new Glide(FRETTING_TAU);
  private readonly rightGlide = new Glide(PLUCKING_TAU);
  private readonly shotGlide = new Glide(0.35);
  private readonly cameras: Record<Shot, THREE.PerspectiveCamera>;
  private readonly badges: { sprite: THREE.Sprite; digit: Digit; side: Side; active: THREE.Texture; idle: THREE.Texture }[] = [];
  private accent = new THREE.Color('#ff9142');
  private readonly contact: THREE.Mesh;
  private environment: THREE.Texture | null = null;
  private strap: THREE.Mesh | null = null;
  playerView = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setScissorTest(true);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.38;

    const key = new THREE.DirectionalLight('#fff0dc', 2.6);
    key.position.set(-0.7, 1.9, 1.9);
    key.target.position.set(0.1, 0.25, 0.15);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.0025;
    key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { left: -0.75, right: 0.85, top: 0.75, bottom: -0.6, near: 0.5, far: 4.5 });
    const rim = new THREE.DirectionalLight('#8fb7ff', 1.8);
    rim.position.set(1.4, 1.2, -1.3);
    const fill = new THREE.DirectionalLight('#ffb07a', 0.5);
    fill.position.set(1.6, 0.1, 1.4);
    this.scene.add(key, key.target, rim, fill, this.player);
    this.player.add(this.bassGroup);
    this.bassGroup.position.copy(BASS_POSITION);
    this.bassGroup.rotation.copy(BASS_ROTATION);
    this.bassGroup.updateMatrix();

    this.contact = new THREE.Mesh(
      new THREE.RingGeometry(0.0085, 0.0112, 32),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false })
    );
    this.contact.renderOrder = 9;
    this.contact.visible = false;
    this.bassGroup.add(this.contact);

    const camera = (fov: number) => new THREE.PerspectiveCamera(fov, 1, 0.05, 10);
    this.cameras = { wide: camera(26), fretting: camera(24), plucking: camera(24) };
  }

  async load(url: string): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(url);
    const rest: RestPose = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      if ((node as THREE.Bone).isBone) {
        this.bones.set(node.name, node);
        const head = node.getWorldPosition(new THREE.Vector3());
        rest[node.name] = { head, tail: head.clone().add(new THREE.Vector3().fromArray(node.userData.tail)) };
      }
      const mesh = node as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) {
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.name !== 'mesh_brows';
        mesh.receiveShadow = true;
        this.dressMaterial(mesh);
      }
    });
    this.left = new HandRig(rest, 'L');
    this.right = new HandRig(rest, 'R');
    this.player.add(gltf.scene);
    this.buildBadges();
  }

  private dressMaterial(mesh: THREE.SkinnedMesh) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (material.name === 'skin' || material.name === 'hands') {
      material.roughness = 0.52;
      material.color.set('#f3d3bd');
    } else if (material.name === 'nails') {
      material.roughness = 0.28;
    } else if (material.name === 'hair') {
      material.roughness = 0.6;
      material.color.set('#5a4638');
    } else if (material.name === 'eyes') {
      material.roughness = 0.15;
    }
  }

  setTuning(tuning: BassTuning) {
    if (this.tuning?.id === tuning.id) return;
    this.tuning = tuning;
    if (this.bass) {
      this.bassGroup.remove(this.bass.group);
      disposeTree(this.bass.group);
    }
    this.bass = createBass(tuning);
    this.bassGroup.add(this.bass.group);
  }

  setAccent(color: string) {
    this.accent.set(color);
    (this.contact.material as THREE.MeshBasicMaterial).color.copy(this.accent);
    if (this.badges.length > 0) this.buildBadges();
  }

  setCue(cue: BassistCue) {
    if (cue.tick !== null && cue.tick !== this.cue?.tick) this.strokeStart = performance.now();
    if (cue.tick === null) this.strokeStart = -Infinity;
    this.cue = cue;
  }

  /** Etiquetas dos dedos: 1 a 4 na mão da escala; p, i, m na do ataque. */
  private buildBadges() {
    for (const b of this.badges.splice(0)) {
      this.scene.remove(b.sprite);
      b.active.dispose();
      b.idle.dispose();
      b.sprite.material.dispose();
    }
    const label = (text: string, fill: string, ink: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const ctx = canvas.getContext('2d')!;
      ctx.beginPath();
      ctx.arc(48, 48, 42, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = '800 56px "Figtree Variable", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 48, 51);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    };
    const accent = `#${this.accent.getHexString()}`;
    const make = (side: Side, digit: Digit, text: string) => {
      const active = label(text, accent, '#1a1009');
      const idle = label(text, 'rgba(20,21,26,0.82)', '#ffffff');
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: idle, depthTest: false, transparent: true, toneMapped: false })
      );
      sprite.renderOrder = 10;
      this.scene.add(sprite);
      this.badges.push({ sprite, digit, side, active, idle });
    };
    FINGERS.forEach((f) => make('L', toDigit(f), String(f)));
    make('R', 1, 'p');
    make('R', 2, 'i');
    make('R', 3, 'm');
  }

  private point(local: THREE.Vector3): THREE.Vector3 {
    return local.applyMatrix4(this.bassGroup.matrix);
  }
  private direction(local: THREE.Vector3): THREE.Vector3 {
    return local.applyQuaternion(this.bassGroup.quaternion).normalize();
  }

  private poseLeft(dt: number) {
    const cue = this.cue?.fretting ?? null;
    const goal = frettingGoal(this.tuning!.stringCount, cue, this.cue?.upcoming ?? null, this.cue?.pressing ?? false);
    const arm = this.poseHand(this.left!, this.leftGlide, goal, dt, 0);
    this.apply(arm);

    const active = cue !== null && cue.step.finger > 0 && this.cue!.pressing;
    this.contact.visible = active;
    if (active) {
      const x = pressX(cue.fret);
      this.contact.position.set(x, stringY(cue.stringIndex, x, this.tuning!.stringCount), STRING_Z + 0.002);
    }
    return active ? toDigit(cue.step.finger) : null;
  }

  private poseRight(dt: number, now: number) {
    const pluck = this.cue?.pluck ?? null;
    const struck = this.cue?.tick != null;
    const progress = Math.min(1, (now - this.strokeStart) / STROKE_MS);
    const goal = pluckingGoal(this.tuning!.stringCount, pluck, this.cue?.nextPluck ?? null, struck);
    // O golpe soma por cima do deslize: precisa ser seco, sem o atraso do amortecimento
    const stroke = struck ? strokeOffset(pluck, progress) : null;
    const arm = this.poseHand(this.right!, this.rightGlide, goal, dt, 1, stroke);
    this.apply(arm);
    this.shakeStrings(struck && pluck ? pluck.stringIndex : null, now - this.strokeStart);
    if (!struck || !pluck?.finger) return null;
    return ({ p: 1, i: 2, m: 3 } as const)[pluck.finger];
  }

  private poseHand(
    rig: HandRig, glide: Glide, goal: HandGoal, dt: number, side: 0 | 1, stroke: StrokeOffset | null = null
  ): ArmSolution {
    const knuckles = glide.to('knuckles', goal.knuckles, dt);
    if (stroke) knuckles.add(stroke.hand);
    const tips: Partial<Record<Digit, THREE.Vector3>> = {};
    for (const digit of DIGITS) {
      const target = goal.digits[digit];
      if (!target) continue;
      const tip = glide.to(`d${digit}`, target, dt);
      const offset = stroke?.digits[digit];
      if (offset) tip.add(offset);
      tips[digit] = this.point(tip);
    }
    const arm = rig.solveReach(
      {
        knuckles: this.point(knuckles),
        direction: this.direction(glide.to('direction', goal.direction, dt)),
        palm: this.direction(glide.to('palm', goal.palm, dt)),
      },
      ELBOW_HINT[side],
      goal.lead,
      goal.lead === null ? undefined : tips[goal.lead]
    );
    const relax = 1 - Math.exp(-dt / 0.06);
    for (const digit of DIGITS) {
      const tip = tips[digit];
      if (tip) rig.solveDigit(digit, tip, arm);
      else rig.relaxDigit(digit, goal.curl[digit] ?? [0, 0.6, 0.8], arm, relax);
    }
    return arm;
  }

  /** A corda atacada brilha e treme por um instante. */
  private shakeStrings(active: number | null, sinceStroke: number) {
    // Sem ataque ainda o tempo é infinito, e sin(infinito) tiraria a corda da cena
    const elapsed = Math.min(sinceStroke, 1e5);
    this.bass?.strings.forEach((s, i) => {
      const energy = i === active ? Math.exp(-elapsed / 320) : 0;
      s.material.emissiveIntensity = 0.18 + energy * 1.6;
      s.mesh.position.y = Math.sin(elapsed * 0.19) * 0.0011 * energy;
    });
  }

  private apply(arm: ArmSolution) {
    // Rotações chegam no espaço do tronco; cada osso guarda a relativa ao pai
    for (const [name, rotation] of arm.rotations) {
      const bone = this.bones.get(name)!;
      const parent = arm.rotations.get(bone.parent!.name);
      bone.quaternion.copy(parent ? parent.clone().invert().multiply(rotation) : rotation);
    }
  }

  private poseBody(now: number, dt: number) {
    this.bodyTime += dt;
    const t = this.bodyTime;
    const nod = this.cue?.tick != null ? Math.exp(-Math.max(0, now - this.strokeStart) / 220) * 0.02 : 0;
    const neck = this.bones.get('neck01');
    const head = this.bones.get('head');
    neck?.rotation.set(deg(13), deg(14), 0);
    head?.rotation.set(deg(13) + nod, deg(17), deg(-3));
    this.player.position.y = Math.sin(t * 1.3) * 0.0012;
    this.player.rotation.y = Math.sin(t * 0.55) * 0.008;
  }

  /** Com os braços já na pose, para a correia assentar na camiseta deformada. */
  private fitStrap() {
    const clothes = this.scene.getObjectByName('mesh_clothes') as THREE.SkinnedMesh;
    clothes.skeleton.update();
    this.strap = createStrap(clothes, this.point(v(0.35, 0.12, -0.03)));
    this.player.add(this.strap);
  }

  private placeBadges(activeLeft: Digit | null, activeRight: Digit | null) {
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    for (const b of this.badges) {
      const bone = this.bones.get(`finger${b.digit}-3_${b.side}`)!;
      const middle = this.bones.get(`finger${b.digit}-2_${b.side}`)!;
      bone.getWorldPosition(from);
      middle.getWorldPosition(to);
      b.sprite.position.lerpVectors(from, to, 0.35);
      const active = (b.side === 'L' ? activeLeft : activeRight) === b.digit;
      b.sprite.material.map = active ? b.active : b.idle;
      b.sprite.material.opacity = active ? 1 : 0.85;
      b.sprite.userData.active = active;
    }
  }

  private frameShot(shot: Shot, aspect: number, dt: number) {
    const camera = this.cameras[shot];
    camera.aspect = aspect;
    let target: THREE.Vector3;
    let width: number;
    let height: number;
    let from: THREE.Vector3;
    if (shot === 'wide') {
      target = v(0.155, 0.31, 0.15);
      width = 1.32;
      height = 0.7;
      from = v(-0.06, 0.12, 1);
    } else if (shot === 'fretting') {
      const cue = this.cue?.fretting;
      const position = cue?.step.position ?? 3;
      const x = (fretX(position - 1) + fretX(position + 3)) / 2;
      target = this.point(this.shotGlide.to('fretting', v(x, -0.012, 0.01), dt));
      width = 0.3;
      height = 0.17;
      from = v(-0.12, 0.3, 1);
    } else {
      target = this.point(v(0.13, 0.02, 0.02));
      width = 0.34;
      height = 0.2;
      from = v(0.12, 0.05, 1);
    }
    if (this.playerView && shot === 'wide') {
      // Olhos de quem toca, um pouco à frente do rosto para a cabeça não tapar
      camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(deg(39)) / Math.max(1, aspect / 1.35)));
      camera.position.set(0.06, 0.78, 0.44);
      camera.up.set(0, 0, 1);
      target.set(0.17, 0.24, 0.25);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      return { camera, scale: camera.position.distanceTo(target) * Math.tan(deg(camera.fov) / 2) };
    }
    camera.fov = shot === 'wide' ? 26 : 24;
    // De cima do braço: corda grave perto de quem olha, pestana à esquerda
    if (this.playerView) from = this.direction(shot === 'fretting' ? v(-0.1, 0.72, 0.7) : v(0.1, 0.75, 0.66));
    const tan = Math.tan(deg(camera.fov) / 2);
    const distance = Math.max(height / 2 / tan, width / 2 / (tan * aspect));
    camera.position.copy(target).addScaledVector(from.normalize(), distance);
    // Os closes acompanham a inclinação do braço, para as cordas ficarem na horizontal
    camera.up.copy(shot === 'wide' ? v(0, 1, 0) : this.direction(this.playerView ? v(0, 0, 1) : v(0, 1, 0)));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    return { camera, scale: distance * tan };
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
  }

  render(now: number, dt: number, panes: Pane[], width: number, height: number) {
    if (!this.left || !this.right || !this.tuning) return;
    this.poseBody(now, dt);
    const activeLeft = this.poseLeft(dt);
    const activeRight = this.poseRight(dt, now);
    this.scene.updateMatrixWorld(true);
    if (!this.strap) this.fitStrap();
    this.placeBadges(activeLeft, activeRight);

    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    for (const pane of panes) {
      const w = pane.width * width;
      const h = pane.height * height;
      const x = pane.x * width;
      const y = height - pane.y * height - h;
      const { camera, scale } = this.frameShot(pane.shot, w / h, dt);
      for (const b of this.badges) {
        b.sprite.visible = pane.shot === 'wide' ? b.sprite.userData.active : (pane.shot === 'fretting') === (b.side === 'L');
        const px = b.sprite.userData.active ? 24 : 18;
        b.sprite.scale.setScalar((px / h) * 2 * scale);
      }
      this.renderer.setViewport(x, y, w, h);
      this.renderer.setScissor(x, y, w, h);
      this.renderer.render(this.scene, camera);
    }
  }

  dispose() {
    disposeTree(this.scene);
    this.environment?.dispose();
    this.renderer.dispose();
    // Libera o contexto já: o navegador limita quantos podem ficar abertos
    this.renderer.forceContextLoss();
  }
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = mesh.material ? [mesh.material].flat() : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
