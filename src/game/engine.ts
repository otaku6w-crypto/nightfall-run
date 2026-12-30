import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  buildPlayerCar,
  buildTrafficCar,
  type PlayerCarRig,
  type TrafficArchetype,
  type TrafficCarRig,
} from './carBuilder';
import { createHighwayEnvironment, type HighwayEnvironment } from './environment';
import { HighwayAudio } from './audio';
import {
  CAR_FINISHES,
  HIGHWAY_CONSTANTS,
  type BestRecords,
  type CameraMode,
  type GamePhase,
  type HudSnapshot,
  type RainMode,
} from './types';

const STORAGE_KEY = 'nightfall-run-records-v2';

interface TrafficEntity {
  rig: TrafficCarRig;
  lane: number;
  x: number;
  z: number;
  speed: number;
  nearMissed: boolean;
}

interface SparkParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function loadRecords(): BestRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { distanceKm: 0, topSpeedKmh: 0, nearMisses: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<BestRecords>;
    return {
      distanceKm: typeof parsed.distanceKm === 'number' ? parsed.distanceKm : 0,
      topSpeedKmh: typeof parsed.topSpeedKmh === 'number' ? parsed.topSpeedKmh : 0,
      nearMisses: typeof parsed.nearMisses === 'number' ? parsed.nearMisses : 0,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
    };
  } catch {
    return { distanceKm: 0, topSpeedKmh: 0, nearMisses: 0, bestScore: 0 };
  }
}

function saveRecords(records: BestRecords) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

export class HighwayEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private textures: ProceduralTextureSet;
  private env: HighwayEnvironment;
  private player: PlayerCarRig;
  private audio = new HighwayAudio();
  private isSoftwareGl: boolean;
  private disposed = false;
  private frameId = 0;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private dashEmitAccum = 0;
  private wiperPhase = 0;

  // Sparks burst for crashes & guardrail scrapes
  private sparkGeo: THREE.BufferGeometry;
  private sparkPoints: THREE.Points;
  private sparks: SparkParticle[] = [];
  private readonly sparkCount = 110;

  // Dynamic traffic pool
  private traffic: TrafficEntity[] = [];
  private spawnTimer = 0.6;
  private colorCounter = 0;

  // Mutable simulation state
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private rainMode: RainMode = 'storm';
  private playerX = 0;
  private playerVX = 0;
  private steerAngle = 0;
  private speed = HIGHWAY_CONSTANTS.CRUISE_SPEED;
  private minSpeed = HIGHWAY_CONSTANTS.MIN_SPEED;
  private maxSpeed = HIGHWAY_CONSTANTS.MAX_SPEED;
  private distanceKm = 0;
  private score = 0;
  private topSpeedKmh = 0;
  private nearMisses = 0;
  private combo = 0;
  private comboTimer = 0;
  private boostCharge = 1.0;
  private shakeIntensity = 0;
  private nearMissFlash = 0;
  private lastNearMissBonus = 0;
  private isScraping = false;
  private isNewBest = false;
  private newRecordFlash = 0;
  private recordAnnounced = false;
  private records: BestRecords = loadRecords();
  private attractTime = 0;
  private hitPause = 0;

  // Input flags
  private keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
  };
  private touchSteer = 0; // -1..1

  // Reusable math objects (zero GC in loop)
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _keyLightOffset = new THREE.Vector3(12, 22, 10);
  private keyLight: THREE.DirectionalLight;

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.90;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & deep midnight sky/fog atmosphere
    this.scene = new THREE.Scene();
    const horizonHex = 0x080e1a;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0108);

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.12, 340);
    this.camera.position.set(0, 2.25, 6.2);

    // 3-Point Warm/Cool Midnight Lighting Rig
    const hemi = new THREE.HemisphereLight(0x7fb4f4, 0x1a1e2e, 1.0);
    hemi.position.set(0, 42, 0);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffcb80, 1.45);
    this.keyLight.position.copy(this._keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    const d = 22;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle cool sky rim light positioned overhead-behind so it never reflects glare down the wet road into the camera
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.28);
    rimLight.position.set(-18, 28, 12);
    this.scene.add(rimLight);

    // Subtle warm tail-glow point light following player
    const tailPoint = new THREE.PointLight(0xef4444, 0.65, 5.5, 2);
    tailPoint.position.set(0, 0.85, 3.0);

    // Procedural Textures & Upgraded Highway World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.env = createHighwayEnvironment(this.textures, this.isSoftwareGl);
    this.scene.add(this.env.group);

    // Upgraded GT3 Player Coupe with playable Cockpit Interior
    this.player = buildPlayerCar(
      CAR_FINISHES[0],
      this.textures.contactShadowMap,
      this.textures.headlightConeMap,
      this.textures.carbonMap,
    );
    this.player.root.add(tailPoint);
    this.scene.add(this.player.root);

    // Sparks particle pool
    const spPos = new Float32Array(this.sparkCount * 3);
    for (let i = 0; i < this.sparkCount; i++) {
      spPos[i * 3 + 1] = -20;
      this.sparks.push({ vx: 0, vy: 0, vz: 0, life: 0 });
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.30,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Post-processing bloom composer on hardware GPUs with OutputPass for accurate ACESFilmic tone mapping
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.18,
        0.24,
        0.95,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Seed initial traffic down the road so the title scene immediately looks thrilling
    this.seedInitialTraffic();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextRestored();
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.emitHud();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private seedInitialTraffic() {
    this.clearTraffic();
    const positions: Array<[number, number, TrafficArchetype?]> = [
      [0, -48, 'bus'],
      [2, -88],
      [1, -132],
      [3, -162, 'truck'],
      [0, -206],
    ];
    for (const [lane, z, forcedArch] of positions) {
      this.spawnTrafficCar(lane, z, forcedArch);
    }
  }

  private clearTraffic() {
    for (const entity of this.traffic) {
      this.scene.remove(entity.rig.root);
      entity.rig.dispose();
    }
    this.traffic = [];
  }

  private spawnTrafficCar(lane: number, zPos: number, forcedArch?: TrafficArchetype) {
    const archetypes: TrafficArchetype[] = ['sedan', 'suv', 'hatch', 'coupe', 'truck', 'bus'];
    // Keep trucks and neon buses mainly in outer lanes for realistic highway flow
    let arch: TrafficArchetype = forcedArch ?? archetypes[Math.floor(Math.random() * archetypes.length)];
    if (!forcedArch && (arch === 'truck' || arch === 'bus') && (lane === 1 || lane === 2)) {
      arch = Math.random() < 0.5 ? 'suv' : 'sedan';
    }
    const rig = buildTrafficCar(
      arch,
      this.textures.contactShadowMap,
      this.textures.headlightConeMap,
      this.colorCounter++,
    );
    const x = HIGHWAY_CONSTANTS.LANE_CENTERS[lane];
    const baseSpeed =
      arch === 'bus'
        ? 15 + Math.random() * 5
        : arch === 'truck'
        ? 16 + Math.random() * 5
        : lane < 2
        ? 23 + Math.random() * 11
        : 18 + Math.random() * 9;
    rig.root.position.set(x, 0, zPos);
    this.scene.add(rig.root);
    this.traffic.push({
      rig,
      lane,
      x,
      z: zPos,
      speed: baseSpeed,
      nearMissed: false,
    });
  }

  private triggerSparks(originX: number, originZ: number, count: number, spreadX = 14) {
    const pos = this.sparkGeo.attributes.position.array as Float32Array;
    let spawned = 0;
    for (let i = 0; i < this.sparkCount && spawned < count; i++) {
      if (this.sparks[i].life > 0.05) continue;
      pos[i * 3] = originX + (Math.random() - 0.5) * 0.8;
      pos[i * 3 + 1] = 0.42 + Math.random() * 0.5;
      pos[i * 3 + 2] = originZ + (Math.random() - 0.5) * 1.2;
      this.sparks[i].vx = (Math.random() - 0.5) * spreadX - Math.sign(originX || 1) * 2.5;
      this.sparks[i].vy = 2.6 + Math.random() * 8;
      this.sparks[i].vz = (Math.random() - 0.5) * 10 + 4;
      this.sparks[i].life = 0.32 + Math.random() * 0.48;
      spawned++;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  public startRun() {
    this.audio.unlock();
    this.audio.resetGear();
    this.phase = 'playing';
    this.playerX = 0;
    this.playerVX = 0;
    this.steerAngle = 0;
    this.speed = 38;
    this.distanceKm = 0;
    this.score = 0;
    this.topSpeedKmh = Math.round(this.speed * 3.6);
    this.nearMisses = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.boostCharge = 1.0;
    this.shakeIntensity = 0.08;
    this.nearMissFlash = 0;
    this.lastNearMissBonus = 0;
    this.isScraping = false;
    this.isNewBest = false;
    this.newRecordFlash = 0;
    this.recordAnnounced = false;
    this.hitPause = 0;
    this.spawnTimer = 0.85;
    this.player.setInteriorVisibility(this.cameraMode === 'cockpit');
    this.seedInitialTraffic();
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public setCarFinish(finishId: string) {
    const finish = CAR_FINISHES.find((f) => f.id === finishId);
    if (!finish) return;
    this.player.paintMaterial.color.setHex(finish.bodyHex);
    this.player.paintMaterial.metalness = finish.metalness;
    this.player.paintMaterial.roughness = Math.max(0.32, finish.roughness);
    this.player.paintMaterial.clearcoat = Math.min(0.45, finish.clearcoat);
    this.player.interiorGlowMat.color.setHex(finish.interiorGlowHex);
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.player.setInteriorVisibility(mode === 'cockpit' && this.phase !== 'title');
  }

  public setRainMode(mode: RainMode) {
    this.rainMode = mode;
  }

  public setMuted(muted: boolean) {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public setTouchSteer(dir: number) {
    this.touchSteer = Math.max(-1, Math.min(1, dir));
  }

  public setTouchGas(active: boolean) {
    this.keys.up = active;
  }

  public setTouchBoost(active: boolean) {
    this.keys.boost = active;
  }

  public setTouchBrake(active: boolean) {
    this.keys.down = active;
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.keys.boost = true;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
    } else if ((e.code === 'Enter' || e.code === 'KeyR') && (this.phase === 'title' || this.phase === 'crashed')) {
      this.startRun();
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.keys.boost = false;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt || 0.016));

    if (this.phase !== 'paused') {
      this.stepSimulation(dt);
    }
    this.renderFrame();

    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.loop(performance.now());
      });
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private stepSimulation(dt: number) {
    const {
      MAX_PLAYER_X,
      LANE_CENTERS,
      ACCEL_RATE,
      BOOST_ACCEL_RATE,
      BRAKE_RATE,
      COAST_DRAG,
      BOOST_MAX_SPEED,
    } = HIGHWAY_CONSTANTS;

    if (this.hitPause > 0) {
      this.hitPause = Math.max(0, this.hitPause - dt);
      this.updateSparks(dt);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - 1.2 * dt);
      this.updateCamera(dt);
      return;
    }

    const steerInput =
      this.phase === 'playing'
        ? (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0) + this.touchSteer
        : 0;
    const clampedSteer = Math.max(-1, Math.min(1, steerInput));
    const isBoosting =
      this.phase === 'playing' && this.keys.boost && this.boostCharge > 0.05 && !this.keys.down;
    const isBraking = this.phase === 'playing' && this.keys.down;
    this.isScraping = false;

    if (this.phase === 'title') {
      this.attractTime += dt;
      this.speed = THREE.MathUtils.lerp(this.speed, 46, 2 * dt);
      const targetX = Math.sin(this.attractTime * 0.42) * 3.1;
      const dx = targetX - this.playerX;
      this.playerVX = THREE.MathUtils.lerp(this.playerVX, dx * 2.2, 4 * dt);
      this.playerX += this.playerVX * dt;
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, dx * 0.09, 6 * dt);
      this.player.setInteriorVisibility(false);
    } else if (this.phase === 'playing') {
      this.player.setInteriorVisibility(this.cameraMode === 'cockpit');

      if (isBoosting) {
        this.speed = Math.min(BOOST_MAX_SPEED, this.speed + BOOST_ACCEL_RATE * dt);
        this.boostCharge = Math.max(0, this.boostCharge - 0.25 * dt);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.048);
      } else {
        this.boostCharge = Math.min(1, this.boostCharge + 0.12 * dt);
        if (this.keys.up) {
          // Progressive torque curve: punches hard off the line and pulls cleanly past 300 km/h to 331 km/h
          const speedNormAccel = Math.max(0, Math.min(1, (this.speed - this.minSpeed) / (this.maxSpeed - this.minSpeed)));
          const gearTorque = 1.15 - speedNormAccel * 0.42;
          this.speed = Math.min(this.maxSpeed, this.speed + ACCEL_RATE * gearTorque * dt);
        } else if (isBraking) {
          this.speed = Math.max(this.minSpeed, this.speed - BRAKE_RATE * dt);
          if (this.speed > 38) {
            this.audio.playBrakeScreech();
          }
        } else {
          // Exciting default cruising speed while letting top-end speed coast smoothly down
          const targetCruise = HIGHWAY_CONSTANTS.CRUISE_SPEED;
          if (this.speed > targetCruise) {
            this.speed = Math.max(targetCruise, this.speed - COAST_DRAG * dt);
          } else {
            this.speed = Math.min(targetCruise, this.speed + 11.0 * dt);
          }
        }
      }

      // Snappy responsive lateral steering
      const lateralSpeed = 13.0 + (this.speed / this.maxSpeed) * 3.8;
      const targetVX = clampedSteer * lateralSpeed;
      this.playerVX = THREE.MathUtils.lerp(this.playerVX, targetVX, 13.5 * dt);
      this.playerX += this.playerVX * dt;

      // Forgiving outer guardrail scrape with sparks + gentle bounce instead of frustrating death
      if (Math.abs(this.playerX) > MAX_PLAYER_X) {
        this.playerX = Math.sign(this.playerX) * MAX_PLAYER_X;
        this.playerVX *= -0.2;
        this.speed = Math.max(this.minSpeed, this.speed - 14 * dt);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.13);
        this.isScraping = true;
        this.triggerSparks(Math.sign(this.playerX) * (MAX_PLAYER_X + 0.9), 0.2, 5, 8);
        this.audio.playScrape();
      }

      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, -clampedSteer * 0.28, 13 * dt);

      // Distance, score & top speed tracking
      const stepKm = (this.speed * dt) / 1000;
      this.distanceKm += stepKm;
      this.score += stepKm * (isBoosting ? 1800 : 1100);
      const kmh = Math.round(this.speed * 3.6);
      if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

      // Trigger celebratory mid-run NEW RECORD! callout the moment the player beats their saved high score
      if (
        !this.recordAnnounced &&
        this.records.bestScore > 0 &&
        Math.round(this.score) > this.records.bestScore
      ) {
        this.recordAnnounced = true;
        this.isNewBest = true;
        this.newRecordFlash = performance.now();
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
    } else {
      // Crashed slowdown
      this.speed = Math.max(0, this.speed - 28 * dt);
      this.playerVX = THREE.MathUtils.lerp(this.playerVX, 0, 6 * dt);
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, 5 * dt);
    }

    // Update Player GT3 transform, chassis roll, brake lights, F1 rain light, wipers & steering wheel
    this.player.root.position.set(this.playerX, 0, 0);
    const targetRoll = -this.playerVX * 0.012;
    const targetYaw = -this.playerVX * 0.018;
    const targetPitch = isBraking ? 0.025 : isBoosting ? -0.024 : 0;
    this.player.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.player.bodyGroup.rotation.z, targetRoll, 11 * dt);
    this.player.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.player.bodyGroup.rotation.y, targetYaw, 10 * dt);
    this.player.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.player.bodyGroup.rotation.x, targetPitch, 9 * dt);
    this.player.bodyGroup.position.y = Math.sin(performance.now() * 0.026) * 0.008 * (this.speed / 45);

    this.player.tailLightMaterial.emissiveIntensity = isBraking ? 2.1 : 1.25;
    // F1-style flashing rain light on rear diffuser
    const rainBlink = Math.sin(performance.now() * 0.018) > 0;
    this.player.rainLightMaterial.color.setHex(
      isBraking || (this.rainMode === 'storm' && rainBlink) ? 0xff2233 : 0x550008,
    );

    const flameOpacity = isBoosting ? 0.42 + Math.random() * 0.16 : 0;
    for (const flame of this.player.boostFlames) {
      const fm = flame.material as THREE.MeshBasicMaterial;
      fm.opacity = flameOpacity;
      flame.scale.set(1, 1, isBoosting ? 0.72 + Math.random() * 0.32 : 0.05);
    }

    const wheelSpin = (this.speed / 0.365) * dt;
    for (const w of this.player.wheels) {
      w.rotation.x -= wheelSpin;
    }
    for (const p of this.player.frontWheelPivots) {
      p.rotation.y = this.steerAngle;
    }

    // Rotate cockpit steering wheel proportionally
    this.player.steeringWheel.rotation.z = this.steerAngle * 2.8;

    // Sweep windshield wipers smoothly when in Cockpit view
    if (this.cameraMode === 'cockpit' && this.phase === 'playing') {
      const wiperSpeed = this.rainMode === 'storm' ? 4.4 : 2.6;
      this.wiperPhase += dt * wiperSpeed;
      const sweep = -0.35 + Math.sin(this.wiperPhase) * 0.72;
      for (const wp of this.player.wipers) {
        wp.rotation.z = sweep;
      }
    }

    // Key light follows player cleanly
    this.keyLight.position.set(this.playerX + this._keyLightOffset.x, this._keyLightOffset.y, this._keyLightOffset.z);
    this.keyLight.target.position.set(this.playerX, 0, -6);

    // Update scrolling highway, rain streaks, speed lines & tire spray
    this.env.update(dt, this.speed, this.playerX, this.rainMode, isBoosting);

    // Update dynamic traffic & check collisions / near-misses
    this.updateTraffic(dt, LANE_CENTERS);
    this.updateSparks(dt);

    // Speed-Reactive Chase / Cockpit / Hood Camera
    this.updateCamera(dt);

    // Compute progressive 6-speed gear & smooth RPM curve
    const { speedNorm, gear, rpmRatio } = this.computeDrivetrain();

    // Update cockpit digital instrument cluster at ~15Hz
    this.dashEmitAccum += dt;
    if (this.cameraMode === 'cockpit' && this.dashEmitAccum >= 0.065) {
      this.dashEmitAccum = 0;
      this.player.updateDashboard(Math.round(this.speed * 3.6), rpmRatio, gear, isBoosting);
    }

    // Procedural Web Audio update
    this.audio.update(
      speedNorm,
      gear,
      rpmRatio,
      this.phase === 'playing',
      isBoosting,
      this.rainMode === 'storm',
      this.cameraMode === 'cockpit',
    );

    // Emit HUD snapshot smoothly (~30Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.032) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateTraffic(dt: number, laneCenters: readonly number[]) {
    const difficulty = Math.min(1, this.distanceKm / 4.2);
    const maxCars = this.phase === 'title' ? 5 : 5 + Math.floor(difficulty * 4);
    const spawnInterval = this.phase === 'title' ? 1.45 : Math.max(0.55, 1.32 - difficulty * 0.65);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.traffic.length < maxCars) {
      this.spawnTimer = spawnInterval * (0.75 + Math.random() * 0.5);
      const candidates = [0, 1, 2, 3].filter((laneIdx) => {
        return !this.traffic.some((t) => t.lane === laneIdx && t.z < -150);
      });
      const nearFarCount = this.traffic.filter((t) => t.z < -155).length;
      if (candidates.length > 0 && nearFarCount < 3) {
        const chosenLane = candidates[Math.floor(Math.random() * candidates.length)];
        this.spawnTrafficCar(chosenLane, -225 - Math.random() * 30);
      }
    }

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const entity = this.traffic[i];
      const relSpeed = this.speed - entity.speed;
      entity.z += relSpeed * dt;
      entity.rig.root.position.set(laneCenters[entity.lane], 0, entity.z);
      for (const w of entity.rig.wheels) {
        w.rotation.x -= (entity.speed / 0.36) * dt;
      }

      if (this.phase === 'playing') {
        const dx = Math.abs(entity.x - this.playerX);
        const dz = Math.abs(entity.z);
        const hitX = (entity.rig.width + 1.88) * 0.44;
        const hitZ = (entity.rig.length + 4.35) * 0.43;

        if (dx < hitX && dz < hitZ) {
          this.handleCrash(entity.x, entity.z);
          return;
        }

        if (!entity.nearMissed && entity.z > 1.8 && entity.z < 7.2 && dx < hitX + 1.55) {
          entity.nearMissed = true;
          this.nearMisses += 1;
          this.combo = Math.min(5, this.combo + 1);
          this.comboTimer = 4.6;
          const bonus = 150 * this.combo;
          this.score += bonus;
          this.lastNearMissBonus = bonus;
          this.nearMissFlash = performance.now();
          this.boostCharge = Math.min(1, this.boostCharge + 0.18);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.085);
          this.audio.playNearMiss(this.combo);
        }
      }

      if (entity.z > 30) {
        this.scene.remove(entity.rig.root);
        entity.rig.dispose();
        this.traffic.splice(i, 1);
      }
    }
  }

  private handleCrash(trafficX: number, trafficZ: number) {
    this.phase = 'crashed';
    this.hitPause = 0.085;
    this.shakeIntensity = 0.56;
    this.audio.playCrash();
    this.triggerSparks((this.playerX + trafficX) * 0.5, trafficZ * 0.5, 80, 16);

    const roundedScore = Math.round(this.score);
    let updated = false;
    const nextRecords: BestRecords = { ...this.records };
    if (roundedScore > nextRecords.bestScore) {
      nextRecords.bestScore = roundedScore;
      this.isNewBest = true;
      updated = true;
    }
    if (this.distanceKm > nextRecords.distanceKm) {
      nextRecords.distanceKm = this.distanceKm;
      this.isNewBest = true;
      updated = true;
    }
    if (this.topSpeedKmh > nextRecords.topSpeedKmh) {
      nextRecords.topSpeedKmh = this.topSpeedKmh;
      updated = true;
    }
    if (this.nearMisses > nextRecords.nearMisses) {
      nextRecords.nearMisses = this.nearMisses;
      updated = true;
    }
    if (updated) {
      this.records = nextRecords;
      saveRecords(nextRecords);
    }
    this.emitHud();
  }

  private updateSparks(dt: number) {
    const pos = this.sparkGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparks[i];
      if (sp.life <= 0) {
        pos[i * 3 + 1] = -20;
        continue;
      }
      sp.life -= dt;
      sp.vy -= 19 * dt;
      pos[i * 3] += sp.vx * dt;
      pos[i * 3 + 1] = Math.max(0.05, pos[i * 3 + 1] + sp.vy * dt);
      pos[i * 3 + 2] += (sp.vz + this.speed * 0.25) * dt;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  private updateCamera(dt: number) {
    const speedNorm = Math.max(0, (this.speed - this.minSpeed) / (this.maxSpeed - this.minSpeed));
    const aspect = Math.max(
      0.4,
      (this.container.clientWidth || window.innerWidth) /
        Math.max(1, this.container.clientHeight || window.innerHeight),
    );
    const isPortrait = aspect < 1.0;

    this.shakeIntensity = Math.max(0, this.shakeIntensity - 1.8 * dt);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    if (this.cameraMode === 'cockpit' && this.phase === 'playing') {
      // Immersive GT3 driver eye view overlooking steering wheel, shift-LED cluster & wipers
      const targetCamX = this.playerX;
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, 18 * dt) + shakeX * 0.35;
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.05, 14 * dt) + shakeY * 0.35;
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 0.28, 14 * dt);
      const baseFov = isPortrait ? THREE.MathUtils.clamp(70 + (1.0 - aspect) * 26, 70, 86) : 66;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, baseFov + speedNorm * 10, 5 * dt);
      this.camera.updateProjectionMatrix();
      this._lookTarget.set(this.playerX + this.playerVX * 0.08, 0.88, -22);
      this.camera.lookAt(this._lookTarget);
    } else if (this.cameraMode === 'hood' && this.phase === 'playing') {
      const targetCamX = this.playerX;
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, 16 * dt) + shakeX * 0.5;
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.15, 12 * dt) + shakeY * 0.5;
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, -0.55, 12 * dt);
      const baseFov = isPortrait ? THREE.MathUtils.clamp(68 + (1.0 - aspect) * 28, 68, 86) : 68;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, baseFov + speedNorm * 13, 5 * dt);
      this.camera.updateProjectionMatrix();
      this._lookTarget.set(this.playerX * 1.02, 0.9, -34);
      this.camera.lookAt(this._lookTarget);
    } else {
      // Exact speed-reactive chase camera choreography
      const baseCamZ = isPortrait ? 6.8 : 5.7;
      const baseCamY = isPortrait ? 2.55 : 2.15;
      const targetCamZ = baseCamZ + speedNorm * 0.95;
      const targetCamY = baseCamY - speedNorm * 0.14;
      const targetCamX = this.playerX * 0.82;

      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, 9 * dt) + shakeX;
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetCamY, 8 * dt) + shakeY;
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetCamZ, 6 * dt);

      const baseFov = isPortrait
        ? THREE.MathUtils.clamp(62 + (1.0 - aspect) * 32, 62, 82)
        : 62;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, baseFov + speedNorm * 11, 5 * dt);
      this.camera.updateProjectionMatrix();

      this._lookTarget.set(this.playerX * 0.9, 0.95, -18);
      this.camera.lookAt(this._lookTarget);
    }
  }

  private renderFrame() {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private computeDrivetrain(): { speedNorm: number; gear: number; rpmRatio: number } {
    const speedNorm = Math.max(0, Math.min(1, (this.speed - this.minSpeed) / (this.maxSpeed - this.minSpeed)));
    // Progressive 6-speed gear thresholds covering ~79 km/h -> 331 km/h (+ Nitro overshoot into G6 redline)
    const thresholds = [0, 0.16, 0.32, 0.49, 0.67, 0.84, 1.0];
    let gear = 6;
    let bandStart = thresholds[5];
    let bandEnd = thresholds[6];
    for (let i = 0; i < 6; i++) {
      if (speedNorm < thresholds[i + 1]) {
        gear = i + 1;
        bandStart = thresholds[i];
        bandEnd = thresholds[i + 1];
        break;
      }
    }
    const localProgress = Math.max(0, Math.min(1, (speedNorm - bandStart) / (bandEnd - bandStart)));
    const nitroOverdrive = this.speed > this.maxSpeed ? Math.min(0.14, ((this.speed - this.maxSpeed) / 16) * 0.14) : 0;
    const rpmRatio = Math.min(1, 0.32 + localProgress * 0.6 + nitroOverdrive);
    return { speedNorm, gear, rpmRatio };
  }

  private emitHud() {
    const { gear, rpmRatio } = this.computeDrivetrain();

    this.callbacks.onHudUpdate({
      phase: this.phase,
      speedKmh: Math.round(this.speed * 3.6),
      rpmRatio: this.phase === 'crashed' ? 0 : rpmRatio,
      gear,
      distanceKm: this.distanceKm,
      score: Math.round(this.score),
      nearMisses: this.nearMisses,
      combo: this.combo,
      boostCharge: this.boostCharge,
      isBoosting: this.phase === 'playing' && this.keys.boost && this.boostCharge > 0.05 && !this.keys.down,
      isBraking: this.phase === 'playing' && this.keys.down,
      isScraping: this.isScraping,
      nearMissFlash: this.nearMissFlash,
      lastNearMissBonus: this.lastNearMissBonus,
      isNewBest: this.isNewBest,
      newRecordFlash: this.newRecordFlash,
      topSpeedKmh: this.topSpeedKmh,
      records: this.records,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.clearTraffic();
    this.player.dispose();
    this.env.dispose();
    this.textures.dispose();
    this.sparkGeo.dispose();
    (this.sparkPoints.material as THREE.Material).dispose();
    this.audio.dispose();

    if (this.composer) {
      this.composer.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
