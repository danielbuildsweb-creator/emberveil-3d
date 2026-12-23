import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  computeDerivedStats,
  HERO_CLASSES,
  QUESTS,
} from '../game/catalog';
import { HeroDocument, QuestDef } from '../game/types';

export interface FloatingDamage3D {
  id: string;
  text: string;
  x: number; // viewport %
  y: number; // viewport %
  tone: 'dmg' | 'crit' | 'heal' | 'enemy' | 'xp' | 'shield';
}

export interface EnemyHud3D {
  id: string;
  name: string;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  visible: boolean;
}

export interface WorldSnapshot {
  heroHp: number;
  heroMaxHp: number;
  heroMana: number;
  heroMaxMana: number;
  guardActive: boolean;
  inSanctum: boolean;
  activeTargetName: string | null;
  activeTargetHp: number;
  activeTargetMaxHp: number;
  activeTargetBoss: boolean;
  skill1Cooldown: number;
  skill2Cooldown: number;
  dodgeCooldown: number;
  floats: FloatingDamage3D[];
  enemyBars: EnemyHud3D[];
  minimapEntities: { x: number; z: number; kind: 'hero' | 'enemy' | 'boss' | 'shrine' | 'cleared' }[];
  heroYaw: number;
}

export interface WorldCallbacks {
  onEnemyDefeated: (quest: QuestDef, heroHp: number, heroMana: number) => void;
  onHeroDefeated: () => void;
  onHeroVitalsSync: (hp: number, mana: number) => void;
  onSnapshot: (snap: WorldSnapshot) => void;
  onStatusToast: (msg: string) => void;
}

interface CampSpawn {
  questId: string;
  x: number;
  z: number;
  model: string;
  scale: number;
  aggroRadius: number;
  leashRadius: number;
  isQuadruped?: boolean;
  isDrake?: boolean;
  isWraith?: boolean;
}

const CAMP_SPAWNS: CampSpawn[] = [
  { questId: 'q_woods_1', x: -13, z: 9, model: '/models/enemy_goblin.glb', scale: 1.08, aggroRadius: 9.5, leashRadius: 17 },
  { questId: 'q_woods_2', x: -20, z: -8, model: '/models/enemy_stalker.glb', scale: 1.15, aggroRadius: 10.5, leashRadius: 18, isQuadruped: true },
  { questId: 'q_vault_1', x: -4, z: -21, model: '/models/enemy_wraith.glb', scale: 1.18, aggroRadius: 11, leashRadius: 19, isWraith: true },
  { questId: 'q_vault_2', x: 11, z: -20, model: '/models/enemy_sentinel.glb', scale: 1.28, aggroRadius: 12, leashRadius: 20 },
  { questId: 'q_citadel_1', x: 19, z: -5, model: '/models/enemy_wraith.glb', scale: 1.24, aggroRadius: 11.5, leashRadius: 19, isWraith: true },
  { questId: 'q_citadel_2', x: 21, z: 12, model: '/models/enemy_drake.glb', scale: 1.22, aggroRadius: 14, leashRadius: 24, isDrake: true },
];

interface RigParts {
  root: THREE.Object3D;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  legFL?: THREE.Object3D;
  legFR?: THREE.Object3D;
  legBL?: THREE.Object3D;
  legBR?: THREE.Object3D;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  tail?: THREE.Object3D;
  cape?: THREE.Object3D;
}

interface EnemyEntity {
  id: string;
  quest: QuestDef;
  spawn: CampSpawn;
  group: THREE.Group;
  rig: RigParts;
  hp: number;
  maxHp: number;
  pos: THREE.Vector3;
  yaw: number;
  state: 'idle' | 'chase' | 'windup' | 'recover' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  burnTimer: number;
  burnTick: number;
  respawnTimer: number;
  hitFlash: number;
  telegraphRing: THREE.Mesh;
  telegraphRadius: number;
  patrolPhase: number;
}

interface Projectile3D {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  target: EnemyEntity | null;
  damage: number;
  isBurn: boolean;
  life: number;
}

interface SlashVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  grow: number;
  spin: number;
}

interface ParticleSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ActiveFloat {
  id: string;
  text: string;
  worldPos: THREE.Vector3;
  tone: FloatingDamage3D['tone'];
  life: number;
  maxLife: number;
}

function extractRig(root: THREE.Object3D): RigParts {
  const find = (n: string) => root.getObjectByName(n) ?? undefined;
  return {
    root,
    torso: find('torso'),
    head: find('head'),
    armL: find('arm_l'),
    armR: find('arm_r'),
    legL: find('leg_l'),
    legR: find('leg_r'),
    legFL: find('leg_fl'),
    legFR: find('leg_fr'),
    legBL: find('leg_bl'),
    legBR: find('leg_br'),
    wingL: find('wing_l'),
    wingR: find('wing_r'),
    tail: find('tail'),
    cape: find('cape'),
  };
}

function tintShadows(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function clampWorld(v: THREE.Vector3) {
  const r = Math.hypot(v.x, v.z);
  const maxR = 30.5;
  if (r > maxR) {
    v.x = (v.x / r) * maxR;
    v.z = (v.z / r) * maxR;
  }
}

export class WorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private loader = new GLTFLoader();
  private callbacks: WorldCallbacks;

  private hero: HeroDocument;
  private heroGroup = new THREE.Group();
  private heroRig: RigParts | null = null;
  private heroClassLoaded: string | null = null;
  private heroPos = new THREE.Vector3(0, 0, 4.5);
  private heroYaw = Math.PI;
  private heroHp = 100;
  private heroMana = 50;
  private guardTimer = 0;
  private guardRing: THREE.Mesh;
  private compassArrow: THREE.Mesh;

  private moveVec = new THREE.Vector2(0, 0);
  private keys = new Set<string>();
  private cameraOrbit = 0;
  private cameraPitch = 0.62;
  private cameraShake = 0;

  private animTime = 0;
  private runCycle = 0;
  private attackTimer = 0;
  private attackCombo = 0;
  private comboResetTimer = 0;
  private dodgeTimer = 0;
  private dodgeDir = new THREE.Vector3(0, 0, 1);
  private invulnTimer = 0;
  private hitstopTimer = 0;

  private skill1Cd = 0;
  private skill2Cd = 0;
  private dodgeCd = 0;
  private regenAccum = 0;
  private lastSyncTime = 0;
  private lastSnapTime = 0;
  private disposed = false;
  private rafId = 0;
  private lastFrame = 0;

  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile3D[] = [];
  private vfxs: SlashVfx[] = [];
  private sparks: ParticleSpark[] = [];
  private floats: ActiveFloat[] = [];
  private ambientEmbers!: THREE.Points;
  private torchLights: THREE.PointLight[] = [];

  private tmpVec = new THREE.Vector3();
  private lastTargetId: string | null = null;
  private resizeObs: ResizeObserver;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;

  private worldRadius = 31;

  constructor(container: HTMLElement, initialHero: HeroDocument, callbacks: WorldCallbacks) {
    this.container = container;
    this.hero = initialHero;
    this.callbacks = callbacks;

    const derived = computeDerivedStats(initialHero);
    this.heroHp = Math.max(1, Math.min(derived.maxHp, initialHero.hp));
    this.heroMana = Math.max(0, Math.min(derived.maxMana, initialHero.mana));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x110e0b);
    this.scene.fog = new THREE.FogExp2(0x14100c, 0.021);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(400, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.3, 140);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Guard barrier ring
    this.guardRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.06, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xe6bf65, transparent: true, opacity: 0.85 })
    );
    this.guardRing.rotation.x = Math.PI / 2;
    this.guardRing.position.y = 0.28;
    this.guardRing.visible = false;
    this.heroGroup.add(this.guardRing);

    // Compass chevron at hero feet pointing to next objective
    const arrowGeo = new THREE.ConeGeometry(0.24, 0.56, 3);
    arrowGeo.rotateX(Math.PI / 2);
    this.compassArrow = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ color: 0xffcf6a, transparent: true, opacity: 0.9 })
    );
    this.compassArrow.position.y = 0.14;
    this.scene.add(this.compassArrow);

    this.scene.add(this.heroGroup);

    this.setupLighting();
    this.buildWorldMap();
    this.buildAmbientEmbers();
    this.loadHeroModel(initialHero.heroClass);
    this.loadAllEnemies();
    this.loadBlenderProps();

    this.resizeObs = new ResizeObserver(() => this.handleResize());
    this.resizeObs.observe(container);

    this.keyDownHandler = (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ' || k === 'j') {
        e.preventDefault();
        this.triggerBasicAttack();
      } else if (k === 'k' || k === '1') {
        this.triggerSkill(0);
      } else if (k === 'l' || k === '2') {
        this.triggerSkill(1);
      } else if (k === 'shift') {
        this.triggerDodge();
      }
    };
    this.keyUpHandler = (e) => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);

    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
  }

  public updateHeroData(nextHero: HeroDocument) {
    const prevMaxHp = computeDerivedStats(this.hero).maxHp;
    const prevMaxMp = computeDerivedStats(this.hero).maxMana;
    this.hero = nextHero;
    const derived = computeDerivedStats(nextHero);
    // Reflect external heals/level-ups cleanly
    if (nextHero.hp > this.heroHp && nextHero.hp >= prevMaxHp) {
      this.heroHp = derived.maxHp;
    } else {
      this.heroHp = Math.min(derived.maxHp, this.heroHp);
    }
    if (nextHero.mana > this.heroMana && nextHero.mana >= prevMaxMp) {
      this.heroMana = derived.maxMana;
    } else {
      this.heroMana = Math.min(derived.maxMana, this.heroMana);
    }
    if (this.heroClassLoaded !== nextHero.heroClass) {
      this.loadHeroModel(nextHero.heroClass);
    }
  }

  public applyPotion(healHp: number, restoreMana: number) {
    const derived = computeDerivedStats(this.hero);
    if (healHp > 0) {
      this.heroHp = Math.min(derived.maxHp, this.heroHp + healHp);
      this.spawnFloat(`+${healHp}`, this.heroPos, 'heal');
      this.spawnBurst(this.heroPos, 0x62d682, 14, 4.2);
    }
    if (restoreMana > 0) {
      this.heroMana = Math.min(derived.maxMana, this.heroMana + restoreMana);
      this.spawnFloat(`+${restoreMana} MP`, this.heroPos, 'shield');
      this.spawnBurst(this.heroPos, 0x5cc5e3, 12, 3.8);
    }
    this.callbacks.onHeroVitalsSync(Math.round(this.heroHp), Math.round(this.heroMana));
  }

  public setJoystick(x: number, y: number) {
    this.moveVec.set(x, y);
  }

  public rotateCamera(deltaYaw: number) {
    this.cameraOrbit -= deltaYaw * 0.0065;
  }

  public teleportToSanctum() {
    this.heroPos.set(0, 0, 4.5);
    const derived = computeDerivedStats(this.hero);
    this.heroHp = derived.maxHp;
    this.heroMana = derived.maxMana;
    this.spawnBurst(this.heroPos, 0xffca66, 18, 4.5);
  }

  public teleportNearQuest(questId: string) {
    const enemy = this.enemies.find((e) => e.quest.id === questId);
    if (!enemy) return;
    if (enemy.state === 'dead') {
      enemy.respawnTimer = 0.05;
    }
    const offset = new THREE.Vector3(0, 0, 6.2);
    const targetPos = enemy.spawn.x < 0 ? new THREE.Vector3(enemy.spawn.x + 4.5, 0, enemy.spawn.z + 4.5) : new THREE.Vector3(enemy.spawn.x - 4.5, 0, enemy.spawn.z + offset.z * 0.7);
    this.heroPos.copy(targetPos);
    clampWorld(this.heroPos);
    this.heroYaw = Math.atan2(enemy.pos.x - this.heroPos.x, enemy.pos.z - this.heroPos.z);
    this.lastTargetId = enemy.id;
    this.spawnBurst(this.heroPos, 0xe8bd5d, 16, 4.5);
  }

  public triggerBasicAttack() {
    if (this.attackTimer > 0.05 || this.dodgeTimer > 0) return;
    const derived = computeDerivedStats(this.hero);
    this.heroMana = Math.min(derived.maxMana, this.heroMana + 6);

    const target = this.findClosestEnemy(6.5);
    if (target) {
      this.heroYaw = Math.atan2(target.pos.x - this.heroPos.x, target.pos.z - this.heroPos.z);
    }

    this.attackCombo = (this.attackCombo % 3) + 1;
    this.comboResetTimer = 1.2;
    this.attackTimer = 0.34;

    // Slight forward lunge for punchy feel
    const fwd = new THREE.Vector3(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw));
    this.heroPos.addScaledVector(fwd, 0.55);
    clampWorld(this.heroPos);

    if (this.hero.heroClass === 'arcanist') {
      // Ranged lantern ember bolt!
      const bolt = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffa842 })
      );
      bolt.position.set(this.heroPos.x, 1.35, this.heroPos.z).addScaledVector(fwd, 1.1);
      this.scene.add(bolt);
      const dmgMult = this.attackCombo === 3 ? 1.35 : 0.95;
      this.projectiles.push({
        mesh: bolt,
        vel: fwd.clone().multiplyScalar(19),
        target: this.findClosestEnemy(15),
        damage: derived.atk * dmgMult,
        isBurn: false,
        life: 1.1,
      });
      this.spawnSlashArc(this.heroPos, this.heroYaw, 0xffa947, 1.5, 0.25);
    } else {
      const mult = this.attackCombo === 3 ? 1.45 : 1.0;
      const color = this.hero.heroClass === 'warden' ? 0xf5cb6c : 0xdbe6f2;
      this.spawnSlashArc(this.heroPos, this.heroYaw, color, this.attackCombo === 3 ? 2.8 : 2.2, (this.attackCombo - 2) * 0.45);
      this.dealAreaDamage(this.heroPos.clone().addScaledVector(fwd, 1.6), 3.6, derived.atk * mult, 0, false);
    }
  }

  public triggerSkill(index: number) {
    const cls = HERO_CLASSES[this.hero.heroClass];
    const skill = cls.skills[index];
    if (!skill) return;
    if (index === 0 && this.skill1Cd > 0) return;
    if (index === 1 && this.skill2Cd > 0) return;
    if (this.heroMana < skill.manaCost) {
      this.callbacks.onStatusToast('Not enough Mana — strike enemies to restore MP!');
      return;
    }

    const derived = computeDerivedStats(this.hero);
    this.heroMana -= skill.manaCost;
    if (index === 0) this.skill1Cd = 3.2;
    else this.skill2Cd = 6.0;

    const target = this.findClosestEnemy(14);
    if (target) {
      this.heroYaw = Math.atan2(target.pos.x - this.heroPos.x, target.pos.z - this.heroPos.z);
    }
    const fwd = new THREE.Vector3(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw));
    this.attackTimer = 0.42;

    if (skill.kind === 'heal') {
      const amt = Math.round(derived.maxHp * (skill.healPct ?? 0.38));
      this.heroHp = Math.min(derived.maxHp, this.heroHp + amt);
      this.spawnFloat(`+${amt}`, this.heroPos, 'heal');
      this.spawnBurst(this.heroPos, 0x76e094, 24, 5.2);
      this.spawnGroundRing(this.heroPos, 0x76e094, 2.8, 0.55);
    } else if (skill.kind === 'guard') {
      this.guardTimer = 4.2;
      this.spawnFloat('AEGIS', this.heroPos, 'shield');
      this.spawnGroundRing(this.heroPos, 0x62cbe6, 3.0, 0.5);
      if (skill.healPct) {
        const amt = Math.round(derived.maxHp * skill.healPct);
        this.heroHp = Math.min(derived.maxHp, this.heroHp + amt);
        this.spawnFloat(`+${amt}`, this.heroPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 'heal');
      }
      if (skill.powerMult > 0) {
        this.heroPos.addScaledVector(fwd, 2.4);
        clampWorld(this.heroPos);
        this.spawnSlashArc(this.heroPos, this.heroYaw, 0x7bd8f0, 2.9, 0);
        this.dealAreaDamage(this.heroPos, 4.0, derived.atk * skill.powerMult, 0.1, false);
      }
    } else if (skill.kind === 'burn') {
      // Cinder Lance mega fireball
      const bolt = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xff6b29 })
      );
      bolt.position.set(this.heroPos.x, 1.4, this.heroPos.z).addScaledVector(fwd, 1.2);
      this.scene.add(bolt);
      this.projectiles.push({
        mesh: bolt,
        vel: fwd.clone().multiplyScalar(17),
        target,
        damage: derived.atk * skill.powerMult,
        isBurn: true,
        life: 1.4,
      });
      this.cameraShake = 0.22;
      this.spawnBurst(bolt.position, 0xff8a30, 14, 4.0);
    } else if (skill.kind === 'crit') {
      // Twin Fang dash strike
      this.heroPos.addScaledVector(fwd, 3.0);
      clampWorld(this.heroPos);
      this.invulnTimer = 0.3;
      this.spawnSlashArc(this.heroPos, this.heroYaw, 0xff7b54, 3.0, 0.55);
      this.spawnSlashArc(this.heroPos, this.heroYaw, 0xffcf6a, 3.0, -0.55);
      this.dealAreaDamage(this.heroPos.clone().addScaledVector(fwd, 1.0), 4.2, derived.atk * skill.powerMult, 35, false);
      this.cameraShake = 0.25;
    } else {
      // Sunder Cleave heavy shockwave
      this.spawnSlashArc(this.heroPos, this.heroYaw, 0xffcb5c, 3.6, 0.15);
      this.spawnGroundRing(this.heroPos.clone().addScaledVector(fwd, 1.2), 0xf0a843, 4.6, 0.45);
      this.dealAreaDamage(this.heroPos.clone().addScaledVector(fwd, 1.4), 4.8, derived.atk * skill.powerMult, 12, false);
      this.cameraShake = 0.35;
    }
  }

  public triggerDodge() {
    if (this.dodgeCd > 0 || this.dodgeTimer > 0) return;
    this.dodgeCd = 1.45;
    this.dodgeTimer = 0.26;
    this.invulnTimer = 0.36;

    const dir = this.getDesiredMoveDir();
    if (dir.lengthSq() > 0.01) {
      this.dodgeDir.copy(dir).normalize();
      this.heroYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    } else {
      this.dodgeDir.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw));
    }
    this.spawnBurst(this.heroPos, 0xcabca0, 10, 3.4);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObs.disconnect();
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    this.renderer.dispose();
  }

  // --- SCENE SETUP ---

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xa3b3c9, 0x3b2a1c, 0.72);
    this.scene.add(hemi);

    const moon = new THREE.DirectionalLight(0xffdfb0, 1.65);
    moon.position.set(18, 34, 22);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.near = 4;
    moon.shadow.camera.far = 90;
    const d = 34;
    moon.shadow.camera.left = -d;
    moon.shadow.camera.right = d;
    moon.shadow.camera.top = d;
    moon.shadow.camera.bottom = -d;
    moon.shadow.bias = -0.0005;
    this.scene.add(moon);

    const rim = new THREE.DirectionalLight(0xc96c38, 0.55);
    rim.position.set(-22, 12, -24);
    this.scene.add(rim);
  }

  private buildWorldMap() {
    // Rich dark terrain base
    const groundGeo = new THREE.CircleGeometry(this.worldRadius + 4, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x26211a,
      roughness: 0.94,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle zone discs (Woods moss, Vault flooded water, Citadel obsidian basalt)
    const addZone = (x: number, z: number, r: number, color: number, rough = 0.9, metal = 0.05, y = 0.02) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
      );
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };

    // Sanctum plaza
    addZone(0, 0, 8.2, 0x3b352c, 0.85, 0.08, 0.03);
    const sanctumRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.1, 8, 40).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xd4a24c, transparent: true, opacity: 0.45 })
    );
    sanctumRing.position.set(0, 0.08, 0);
    this.scene.add(sanctumRing);

    // Ashen Woods zone
    addZone(-16, 1, 13.5, 0x23291e, 0.95, 0.02, 0.02);

    // Sunken Vault shallow flooded water
    addZone(3, -20.5, 13, 0x162b30, 0.16, 0.55, 0.035);

    // Ember Citadel basalt arena
    addZone(20, 4, 12.2, 0x1a1412, 0.78, 0.15, 0.03);
    const lavaCrack = new THREE.Mesh(
      new THREE.RingGeometry(8.8, 9.25, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xd95f27, transparent: true, opacity: 0.5 })
    );
    lavaCrack.position.set(21, 0.05, 12);
    this.scene.add(lavaCrack);

    // Cobblestone paths radiating from Sanctum
    const makePath = (x1: number, z1: number, x2: number, z2: number, w = 2.6) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.05, len),
        new THREE.MeshStandardMaterial({ color: 0x3b342b, roughness: 0.9 })
      );
      mesh.position.set((x1 + x2) / 2, 0.025, (z1 + z2) / 2);
      mesh.rotation.y = Math.atan2(x2 - x1, z2 - z1);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    makePath(0, 0, -13, 9, 2.8);
    makePath(-13, 9, -20, -8, 2.4);
    makePath(0, 0, -4, -21, 2.8);
    makePath(-4, -21, 11, -20, 2.8);
    makePath(0, 0, 19, -5, 2.8);
    makePath(19, -5, 21, 12, 3.0);

    // Lantern braziers with flickering warm lights
    const brazierSpots: [number, number, number][] = [
      [0, 0, 0xffaa44],
      [-7.5, 5.2, 0xff9d3b],
      [-15, 0.5, 0xff9238],
      [-3, -12, 0xffb354],
      [11, -13, 0xffb354],
      [12, 3, 0xff752b],
      [15, 11, 0xff6224],
      [25, 10, 0xff6224],
    ];
    brazierSpots.forEach(([bx, bz, col], i) => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.42, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: 0x2d2823, roughness: 0.85, metalness: 0.35 })
      );
      pillar.position.set(bx, 0.67, bz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 1),
        new THREE.MeshBasicMaterial({ color: col })
      );
      flame.position.set(bx, 1.56, bz);
      this.scene.add(flame);

      // Keep active point lights reasonable for mobile GPUs
      if (i < 6) {
        const pt = new THREE.PointLight(col, 14, 16, 1.6);
        pt.position.set(bx, 2.1, bz);
        this.scene.add(pt);
        this.torchLights.push(pt);
      }
    });

    // Rim cliff rocks ringing the island perimeter
    const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x1e1a16, roughness: 0.96, metalness: 0.06 });
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2;
      const dist = this.worldRadius + 2.4 + (i % 3) * 1.1;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const sy = 1.2 + (i % 4) * 0.65;
      rock.scale.set(1.3 + (i % 2) * 0.5, sy, 1.2);
      rock.position.set(Math.cos(ang) * dist, sy * 0.6, Math.sin(ang) * dist);
      rock.rotation.set(i * 0.4, ang, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }

  private buildAmbientEmbers() {
    const count = 130;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 14 + 0.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffb347,
      size: 0.19,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientEmbers = new THREE.Points(geo, mat);
    this.scene.add(this.ambientEmbers);
  }

  private loadBlenderProps() {
    // Central Sanctum Wayshrine
    this.loader.load('/models/prop_shrine.glb', (gltf) => {
      const m = gltf.scene;
      m.scale.setScalar(1.35);
      m.position.set(0, 0, -2.2);
      tintShadows(m);
      this.scene.add(m);
    });

    // Ruined Archways framing Vault & Citadel entrances
    this.loader.load('/models/prop_arch.glb', (gltf) => {
      const spots: [number, number, number, number][] = [
        [-1.8, -11.5, 0.25, 1.2],
        [12.5, -10.5, -0.75, 1.15],
        [13.5, 6.2, -1.2, 1.35],
        [-10.0, 12.2, 0.9, 1.1],
      ];
      spots.forEach(([x, z, rot, sc]) => {
        const clone = gltf.scene.clone(true);
        clone.position.set(x, 0, z);
        clone.rotation.y = rot;
        clone.scale.setScalar(sc);
        tintShadows(clone);
        this.scene.add(clone);
      });
    });

    // Stylized Pine Trees across Ashen Woods & perimeter
    this.loader.load('/models/prop_pine.glb', (gltf) => {
      const treeSpots: [number, number, number][] = [
        [-22, 13, 1.1], [-17, 17, 1.3], [-26, 4, 1.25], [-25, -4, 1.0],
        [-24, -15, 1.4], [-14, -15, 1.15], [-10, 17, 1.0], [-14, 1, 0.9],
        [-11, -6, 1.12], [-2, 19, 1.25], [8, 20, 1.3], [14, -26, 1.1],
        [-13, -24, 1.35], [27, -14, 1.2],
      ];
      treeSpots.forEach(([x, z, sc], i) => {
        const clone = gltf.scene.clone(true);
        clone.position.set(x, 0, z);
        clone.rotation.y = i * 1.17;
        clone.scale.setScalar(sc);
        tintShadows(clone);
        this.scene.add(clone);
      });
    });
  }

  private loadHeroModel(heroClass: string) {
    this.heroClassLoaded = heroClass;
    const url = `/models/hero_${heroClass}.glb`;
    this.loader.load(url, (gltf) => {
      if (this.disposed) return;
      if (this.heroRig) {
        this.heroGroup.remove(this.heroRig.root);
      }
      const root = gltf.scene;
      root.scale.setScalar(1.08);
      tintShadows(root);
      this.heroGroup.add(root);
      this.heroRig = extractRig(root);
    });
  }

  private loadAllEnemies() {
    CAMP_SPAWNS.forEach((spawn) => {
      const quest = QUESTS.find((q) => q.id === spawn.questId);
      if (!quest) return;

      this.loader.load(spawn.model, (gltf) => {
        if (this.disposed) return;
        const group = new THREE.Group();
        const root = gltf.scene;
        root.scale.setScalar(spawn.scale);
        tintShadows(root);
        group.add(root);
        group.position.set(spawn.x, 0, spawn.z);

        // Telegraph danger ring on ground during enemy windup
        const teleRadius = quest.enemy.isBoss ? 4.4 : 2.9;
        const teleRing = new THREE.Mesh(
          new THREE.RingGeometry(0.4, teleRadius, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: 0xe6482b,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
          })
        );
        teleRing.position.y = 0.08;
        group.add(teleRing);

        this.scene.add(group);
        this.enemies.push({
          id: quest.id,
          quest,
          spawn,
          group,
          rig: extractRig(root),
          hp: quest.enemy.maxHp,
          maxHp: quest.enemy.maxHp,
          pos: new THREE.Vector3(spawn.x, 0, spawn.z),
          yaw: Math.random() * Math.PI * 2,
          state: 'idle',
          stateTimer: 0,
          attackCooldown: 0.8,
          burnTimer: 0,
          burnTick: 0,
          respawnTimer: 0,
          hitFlash: 0,
          telegraphRing: teleRing,
          telegraphRadius: teleRadius,
          patrolPhase: Math.random() * 10,
        });
      });
    });
  }

  // --- COMBAT HELPERS ---

  private findClosestEnemy(maxDist: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = e.pos.distanceTo(this.heroPos);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private dealAreaDamage(
    center: THREE.Vector3,
    radius: number,
    rawAtk: number,
    extraCritPct: number,
    isBurn: boolean
  ) {
    const derived = computeDerivedStats(this.hero);
    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.pos.x - center.x, e.pos.z - center.z);
      if (d <= radius) {
        hitAny = true;
        this.applyDamageToEnemy(e, rawAtk, derived.critChance + extraCritPct, isBurn);
      }
    }
    if (hitAny && !isBurn) {
      this.hitstopTimer = 0.04;
    }
  }

  private applyDamageToEnemy(e: EnemyEntity, rawAtk: number, critChancePct: number, isBurn: boolean) {
    if (e.state === 'dead') return;
    const isCrit = !isBurn && Math.random() * 100 < critChancePct;
    const variance = 0.9 + Math.random() * 0.22;
    const base = Math.max(4, Math.round(rawAtk * variance - e.quest.enemy.def * 0.4));
    const dmg = isCrit ? Math.round(base * 1.55) : base;

    e.hp = Math.max(0, e.hp - dmg);
    e.hitFlash = 0.14;
    this.lastTargetId = e.id;

    // Knockback
    if (!isBurn) {
      const push = new THREE.Vector3().subVectors(e.pos, this.heroPos).setY(0);
      if (push.lengthSq() > 0.001) {
        push.normalize().multiplyScalar(e.quest.enemy.isBoss ? 0.35 : 0.95);
        e.pos.add(push);
        clampWorld(e.pos);
      }
      this.cameraShake = Math.max(this.cameraShake, isCrit ? 0.28 : 0.12);
    }

    this.spawnFloat(
      isCrit ? `CRIT -${dmg}` : `-${dmg}`,
      e.pos.clone().add(new THREE.Vector3(0, e.quest.enemy.isBoss ? 2.6 : 1.7, 0)),
      isCrit ? 'crit' : 'dmg'
    );
    this.spawnBurst(
      e.pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
      isCrit ? 0xffd15c : 0xff7742,
      isCrit ? 16 : 9,
      isCrit ? 5.2 : 3.8
    );

    if (e.hp <= 0) {
      e.state = 'dead';
      e.respawnTimer = 22;
      (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
      this.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffcb5c, 28, 6.2);
      this.spawnFloat(`+${e.quest.xpReward} XP`, e.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'xp');
      this.callbacks.onEnemyDefeated(e.quest, Math.round(this.heroHp), Math.round(this.heroMana));
    }
  }

  private spawnSlashArc(pos: THREE.Vector3, yaw: number, color: number, radius: number, tilt: number) {
    const geo = new THREE.RingGeometry(radius * 0.58, radius, 20, 1, -1.1, 2.2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 1.15, pos.z);
    mesh.rotation.y = yaw - Math.PI / 2;
    mesh.rotation.z = tilt;
    this.scene.add(mesh);
    this.vfxs.push({ mesh, life: 0.24, maxLife: 0.24, grow: 1.8, spin: 4.5 });
  }

  private spawnGroundRing(pos: THREE.Vector3, color: number, maxR: number, duration: number) {
    const geo = new THREE.RingGeometry(maxR * 0.28, maxR * 0.42, 30);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.14, pos.z);
    this.scene.add(mesh);
    this.vfxs.push({ mesh, life: duration, maxLife: duration, grow: 2.6, spin: 0 });
  }

  private spawnBurst(pos: THREE.Vector3, color: number, count: number, speed: number) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 4.2, Math.sin(ang) * spd),
        life: 0.45 + Math.random() * 0.28,
        maxLife: 0.65,
      });
    }
  }

  private spawnFloat(text: string, worldPos: THREE.Vector3, tone: FloatingDamage3D['tone']) {
    this.floats.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      worldPos: worldPos.clone(),
      tone,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.floats.length > 14) this.floats.shift();
  }

  private getDesiredMoveDir(): THREE.Vector3 {
    let ix = this.moveVec.x;
    let iy = this.moveVec.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len < 0.05) return new THREE.Vector3(0, 0, 0);
    ix /= Math.max(1, len);
    iy /= Math.max(1, len);

    const sin = Math.sin(this.cameraOrbit);
    const cos = Math.cos(this.cameraOrbit);
    // Relative to camera orbit yaw
    return new THREE.Vector3(ix * cos + iy * sin, 0, -ix * sin + iy * cos);
  }

  private handleResize() {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(360, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // --- MAIN LOOP ---

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.animTime += dt;
    this.updateHero(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateVfx(dt);
    this.updateAmbient(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastSnapTime > 75) {
      this.lastSnapTime = now;
      this.emitSnapshot();
    }
    if (now - this.lastSyncTime > 9000) {
      this.lastSyncTime = now;
      this.callbacks.onHeroVitalsSync(Math.round(this.heroHp), Math.round(this.heroMana));
    }
  };

  private updateHero(dt: number) {
    const derived = computeDerivedStats(this.hero);
    this.skill1Cd = Math.max(0, this.skill1Cd - dt);
    this.skill2Cd = Math.max(0, this.skill2Cd - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer === 0) this.attackCombo = 0;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.guardTimer = Math.max(0, this.guardTimer - dt);
    this.guardRing.visible = this.guardTimer > 0;
    this.guardRing.rotation.z += dt * 2.4;

    // Gentle passive mana regen + Sanctum campfire healing
    const inSanctum = this.heroPos.length() < 6.8;
    this.regenAccum += dt;
    if (this.regenAccum >= 0.5) {
      this.regenAccum = 0;
      this.heroMana = Math.min(derived.maxMana, this.heroMana + (inSanctum ? 4.5 : 1.1));
      if (inSanctum && this.heroHp < derived.maxHp) {
        this.heroHp = Math.min(derived.maxHp, this.heroHp + derived.maxHp * 0.06);
      }
    }

    let moving = false;
    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.heroPos.addScaledVector(this.dodgeDir, 18.5 * dt);
      moving = true;
    } else {
      const dir = this.getDesiredMoveDir();
      if (dir.lengthSq() > 0.01) {
        moving = true;
        const speed = this.hero.heroClass === 'nightblade' ? 9.6 : this.hero.heroClass === 'arcanist' ? 8.4 : 8.1;
        this.heroPos.addScaledVector(dir, speed * dt);
        const targetYaw = Math.atan2(dir.x, dir.z);
        let diff = targetYaw - this.heroYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heroYaw += diff * Math.min(1, dt * 12);
      }
    }
    clampWorld(this.heroPos);

    this.heroGroup.position.copy(this.heroPos);
    this.heroGroup.rotation.y = this.heroYaw;

    // Procedural animation on Blender rig parts
    if (this.heroRig) {
      const r = this.heroRig;
      if (moving) this.runCycle += dt * 11.5;
      const swing = moving ? Math.sin(this.runCycle) : 0;
      const breathe = Math.sin(this.animTime * 2.8) * 0.03;

      if (r.torso) {
        r.torso.position.y = 0.98 + (moving ? Math.abs(Math.cos(this.runCycle)) * 0.09 : breathe);
        r.torso.rotation.x = moving ? 0.14 : 0.0;
        r.torso.rotation.y = this.attackTimer > 0 ? Math.sin(this.attackTimer * 18) * 0.5 : 0;
      }
      if (r.legL) r.legL.rotation.x = swing * 0.65;
      if (r.legR) r.legR.rotation.x = -swing * 0.65;
      if (r.armL) r.armL.rotation.x = -swing * 0.45;
      if (r.armR) {
        if (this.attackTimer > 0) {
          const p = 1 - this.attackTimer / 0.34;
          r.armR.rotation.x = -1.6 + p * 2.35;
          r.armR.rotation.z = (this.attackCombo === 2 ? -0.5 : 0.4) * Math.sin(p * Math.PI);
        } else {
          r.armR.rotation.x = swing * 0.45 - 0.12;
          r.armR.rotation.z = 0;
        }
      }
      if (r.cape) {
        r.cape.rotation.x = (moving ? 0.48 : 0.14) + Math.sin(this.animTime * 5) * 0.07;
      }
    }

    // Update guiding compass arrow toward next undefeated quest enemy
    const nextGoal =
      this.enemies.find((e) => e.state !== 'dead' && !this.hero.completedQuests.includes(e.quest.id)) ??
      this.findClosestEnemy(99);
    if (nextGoal && nextGoal.pos.distanceTo(this.heroPos) > 4.5) {
      this.compassArrow.visible = true;
      const dx = nextGoal.pos.x - this.heroPos.x;
      const dz = nextGoal.pos.z - this.heroPos.z;
      const ang = Math.atan2(dx, dz);
      this.compassArrow.position.set(
        this.heroPos.x + Math.sin(ang) * 1.9,
        0.16,
        this.heroPos.z + Math.cos(ang) * 1.9
      );
      this.compassArrow.rotation.y = ang;
    } else {
      this.compassArrow.visible = false;
    }
  }

  private updateEnemies(dt: number) {
    const derived = computeDerivedStats(this.hero);
    for (const e of this.enemies) {
      if (e.state === 'dead') {
        e.group.visible = false;
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.hp = e.maxHp;
          e.pos.set(e.spawn.x, 0, e.spawn.z);
          e.state = 'idle';
          e.group.visible = true;
        }
        continue;
      }

      e.group.visible = true;
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Burn DoT ticks
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.85;
          this.applyDamageToEnemy(e, derived.atk * 0.32, 0, true);
          if (e.hp <= 0) continue;
        }
      }

      const toHero = new THREE.Vector3().subVectors(this.heroPos, e.pos).setY(0);
      const dist = toHero.length();
      const homeDist = Math.hypot(e.pos.x - e.spawn.x, e.pos.z - e.spawn.z);
      const teleMat = e.telegraphRing.material as THREE.MeshBasicMaterial;

      if (e.state === 'idle') {
        teleMat.opacity = 0;
        e.patrolPhase += dt * 0.7;
        const px = e.spawn.x + Math.cos(e.patrolPhase) * 1.8;
        const pz = e.spawn.z + Math.sin(e.patrolPhase) * 1.8;
        const pDir = new THREE.Vector3(px - e.pos.x, 0, pz - e.pos.z);
        if (pDir.length() > 0.1) {
          pDir.normalize();
          e.pos.addScaledVector(pDir, 1.3 * dt);
          e.yaw = Math.atan2(pDir.x, pDir.z);
        }
        if (dist < e.spawn.aggroRadius) {
          e.state = 'chase';
          this.lastTargetId = e.id;
        }
      } else if (e.state === 'chase') {
        teleMat.opacity = 0;
        if (homeDist > e.spawn.leashRadius || dist > e.spawn.aggroRadius + 7) {
          e.state = 'idle';
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.08);
        } else {
          const desiredRange = e.quest.enemy.isBoss ? 3.5 : 2.5;
          if (dist > desiredRange) {
            toHero.normalize();
            const spd = e.spawn.isQuadruped ? 5.6 : e.quest.enemy.isBoss ? 3.4 : 4.2;
            e.pos.addScaledVector(toHero, spd * dt);
            e.yaw = Math.atan2(toHero.x, toHero.z);
          } else if (e.attackCooldown <= 0) {
            e.state = 'windup';
            e.stateTimer = e.quest.enemy.isBoss ? 1.05 : 0.78;
            e.yaw = Math.atan2(toHero.x, toHero.z);
          }
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        const pct = 1 - Math.max(0, e.stateTimer / (e.quest.enemy.isBoss ? 1.05 : 0.78));
        teleMat.opacity = 0.25 + pct * 0.55;
        e.telegraphRing.scale.setScalar(0.4 + pct * 0.65);

        if (e.stateTimer <= 0) {
          // Execute enemy attack!
          teleMat.opacity = 0;
          this.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xe84f2c, e.quest.enemy.isBoss ? 22 : 10, 4.5);
          if (dist <= e.telegraphRadius + 0.55 && this.invulnTimer <= 0) {
            const raw = e.quest.enemy.atk * (e.quest.enemy.isBoss ? 1.15 : 1.0);
            const mit = Math.max(3, Math.round(raw - derived.def * 0.58));
            const dmg = this.guardTimer > 0 ? Math.max(2, Math.round(mit * 0.45)) : mit;
            this.heroHp = Math.max(0, this.heroHp - dmg);
            this.cameraShake = 0.3;
            this.spawnFloat(`-${dmg}`, this.heroPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 'enemy');
            if (this.heroHp <= 0) {
              this.callbacks.onHeroDefeated();
              this.teleportToSanctum();
              this.callbacks.onStatusToast('You fell in battle and awoke at the Sanctum Hearth.');
            }
          } else if (dist <= e.telegraphRadius + 0.55 && this.invulnTimer > 0) {
            this.spawnFloat('DODGED', this.heroPos.clone().add(new THREE.Vector3(0, 1.9, 0)), 'shield');
          }
          e.state = 'recover';
          e.stateTimer = 0.55;
          e.attackCooldown = e.quest.enemy.isBoss ? 1.85 : 1.45;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }

      e.group.position.copy(e.pos);
      e.group.rotation.y = e.yaw;

      // Procedural enemy rig animations
      const r = e.rig;
      const t = this.animTime + e.patrolPhase;
      const scalePulse = e.hitFlash > 0 ? 1.09 : 1.0;
      r.root.scale.setScalar(e.spawn.scale * scalePulse);

      if (e.spawn.isDrake) {
        if (r.wingL) r.wingL.rotation.z = Math.sin(t * 2.5) * 0.38 + 0.12;
        if (r.wingR) r.wingR.rotation.z = -(Math.sin(t * 2.5) * 0.38 + 0.12);
        if (r.tail) r.tail.rotation.y = Math.sin(t * 2.0) * 0.25;
        if (r.torso) r.torso.position.y = 1.68 + Math.sin(t * 2.5) * 0.14;
      } else if (e.spawn.isQuadruped) {
        const g = e.state === 'chase' ? Math.sin(t * 10) * 0.55 : Math.sin(t * 2.2) * 0.12;
        if (r.legFL) r.legFL.rotation.x = g;
        if (r.legBR) r.legBR.rotation.x = g;
        if (r.legFR) r.legFR.rotation.x = -g;
        if (r.legBL) r.legBL.rotation.x = -g;
        if (r.tail) r.tail.rotation.y = Math.sin(t * 5) * 0.35;
      } else if (e.spawn.isWraith) {
        if (r.torso) r.torso.position.y = 1.2 + Math.sin(t * 3.0) * 0.18;
        if (r.armR) r.armR.rotation.x = e.state === 'windup' ? -1.4 : Math.sin(t * 2.2) * 0.2;
      } else {
        const walk = e.state === 'chase' ? Math.sin(t * 8.5) * 0.55 : Math.sin(t * 2.0) * 0.08;
        if (r.legL) r.legL.rotation.x = walk;
        if (r.legR) r.legR.rotation.x = -walk;
        if (r.armR) r.armR.rotation.x = e.state === 'windup' ? -1.65 : walk * 0.4;
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.target && p.target.state !== 'dead') {
        const dir = new THREE.Vector3()
          .subVectors(p.target.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), p.mesh.position)
          .normalize();
        p.vel.lerp(dir.multiplyScalar(20), dt * 6);
      }
      p.mesh.position.addScaledVector(p.vel, dt);

      let hit = false;
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        if (e.pos.distanceTo(p.mesh.position) < (e.quest.enemy.isBoss ? 2.6 : 1.75)) {
          this.applyDamageToEnemy(e, p.damage, computeDerivedStats(this.hero).critChance, false);
          if (p.isBurn) {
            e.burnTimer = 4.0;
            e.burnTick = 0.85;
            this.spawnGroundRing(e.pos, 0xff6224, 3.2, 0.45);
          }
          hit = true;
          break;
        }
      }

      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.geometry as THREE.BufferGeometry).dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateVfx(dt: number) {
    for (let i = this.vfxs.length - 1; i >= 0; i--) {
      const v = this.vfxs[i];
      v.life -= dt;
      const t = 1 - Math.max(0, v.life / v.maxLife);
      v.mesh.scale.setScalar(1 + t * v.grow);
      v.mesh.rotation.y += v.spin * dt;
      (v.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (v.life <= 0) {
        this.scene.remove(v.mesh);
        (v.mesh.geometry as THREE.BufferGeometry).dispose();
        (v.mesh.material as THREE.Material).dispose();
        this.vfxs.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 11 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.01, s.life / s.maxLife));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.worldPos.y += 1.65 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
  }

  private updateAmbient(dt: number) {
    const pos = this.ambientEmbers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.85;
      if (y > 14) y = 0.4;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;

    for (let i = 0; i < this.torchLights.length; i++) {
      this.torchLights[i].intensity = 13 + Math.sin(this.animTime * 6.5 + i * 2.1) * 2.4;
    }
  }

  private updateCamera(dt: number) {
    const dist = 12.2;
    const desired = new THREE.Vector3(
      this.heroPos.x + Math.sin(this.cameraOrbit) * Math.cos(this.cameraPitch) * dist,
      this.heroPos.y + Math.sin(this.cameraPitch) * dist + 1.8,
      this.heroPos.z + Math.cos(this.cameraOrbit) * Math.cos(this.cameraPitch) * dist
    );

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      desired.x += (Math.random() - 0.5) * this.cameraShake * 1.5;
      desired.y += (Math.random() - 0.5) * this.cameraShake * 1.2;
    }

    this.camera.position.lerp(desired, Math.min(1, dt * 8.5));
    this.camera.lookAt(this.heroPos.x, this.heroPos.y + 1.35, this.heroPos.z);
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    this.tmpVec.copy(worldPos).project(this.camera);
    const visible = this.tmpVec.z >= -1 && this.tmpVec.z <= 1;
    return {
      x: (this.tmpVec.x * 0.5 + 0.5) * 100,
      y: (-this.tmpVec.y * 0.5 + 0.5) * 100,
      visible,
    };
  }

  private emitSnapshot() {
    const derived = computeDerivedStats(this.hero);
    const floats: FloatingDamage3D[] = this.floats
      .map((f) => {
        const p = this.projectToScreen(f.worldPos);
        if (!p.visible) return null;
        return { id: f.id, text: f.text, x: p.x, y: p.y, tone: f.tone };
      })
      .filter((x): x is FloatingDamage3D => x !== null);

    const enemyBars: EnemyHud3D[] = this.enemies
      .filter((e) => e.state !== 'dead' && e.pos.distanceTo(this.heroPos) < 21)
      .map((e) => {
        const p = this.projectToScreen(
          e.pos.clone().add(new THREE.Vector3(0, e.quest.enemy.isBoss ? 3.5 : 2.35, 0))
        );
        return {
          id: e.id,
          name: e.quest.enemy.name,
          isBoss: Boolean(e.quest.enemy.isBoss),
          hp: Math.round(e.hp),
          maxHp: e.maxHp,
          x: p.x,
          y: p.y,
          visible: p.visible && p.x > 4 && p.x < 96 && p.y > 6 && p.y < 90,
        };
      });

    const active =
      this.enemies.find((e) => e.id === this.lastTargetId && e.state !== 'dead' && e.pos.distanceTo(this.heroPos) < 16) ??
      this.findClosestEnemy(11);

    this.callbacks.onSnapshot({
      heroHp: Math.round(this.heroHp),
      heroMaxHp: derived.maxHp,
      heroMana: Math.round(this.heroMana),
      heroMaxMana: derived.maxMana,
      guardActive: this.guardTimer > 0,
      inSanctum: this.heroPos.length() < 6.8,
      activeTargetName: active?.quest.enemy.name ?? null,
      activeTargetHp: active ? Math.round(active.hp) : 0,
      activeTargetMaxHp: active?.maxHp ?? 1,
      activeTargetBoss: Boolean(active?.quest.enemy.isBoss),
      skill1Cooldown: this.skill1Cd,
      skill2Cooldown: this.skill2Cd,
      dodgeCooldown: this.dodgeCd,
      floats,
      enemyBars,
      minimapEntities: [
        { x: 0, z: -2.2, kind: 'shrine' },
        ...this.enemies.map((e) => ({
          x: e.pos.x,
          z: e.pos.z,
          kind: e.state === 'dead'
            ? ('cleared' as const)
            : e.quest.enemy.isBoss
            ? ('boss' as const)
            : ('enemy' as const),
        })),
        { x: this.heroPos.x, z: this.heroPos.z, kind: 'hero' as const },
      ],
      heroYaw: this.heroYaw,
    });
  }
}
