import * as THREE from 'three';
import type { CarFinish } from './types';

export interface PlayerCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  tailLightMaterial: THREE.MeshStandardMaterial;
  rainLightMaterial: THREE.MeshBasicMaterial;
  interiorGlowMat: THREE.MeshBasicMaterial;
  steeringWheel: THREE.Group;
  wipers: THREE.Group[];
  dashCanvas: HTMLCanvasElement;
  dashCtx: CanvasRenderingContext2D;
  dashTexture: THREE.CanvasTexture;
  boostFlames: THREE.Mesh[];
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  updateDashboard: (speedKmh: number, rpmRatio: number, gear: number, isBoosting: boolean) => void;
  setInteriorVisibility: (cockpitMode: boolean) => void;
  dispose: () => void;
}

export interface TrafficCarRig {
  root: THREE.Group;
  width: number;
  length: number;
  wheels: THREE.Mesh[];
  dispose: () => void;
}

function createForgedWheel(radius: number, width: number, caliperHex: number): THREE.Group {
  const wheel = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.9,
    metalness: 0.06,
  });
  const rimOuterMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.94,
  });
  const rimInnerMat = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    roughness: 0.36,
    metalness: 0.8,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperHex,
    roughness: 0.3,
    metalness: 0.5,
  });

  // Rounded-shoulder low-profile tire using Extrude/Cylinder + beveled side torus
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  const shoulderGeo = new THREE.TorusGeometry(radius * 0.92, width * 0.14, 10, 28);
  shoulderGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(shoulderGeo, tireMat);
    sh.position.x = side * (width * 0.36);
    wheel.add(sh);
  }

  // Deep concave wheel lip
  const lipGeo = new THREE.TorusGeometry(radius * 0.72, 0.02, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimOuterMat);
    lip.position.x = side * (width * 0.45);
    wheel.add(lip);
  }

  const barrelGeo = new THREE.CylinderGeometry(radius * 0.69, radius * 0.69, width * 0.9, 24);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, rimInnerMat));

  // Slotted brake rotor
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.53, radius * 0.53, 0.04, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = 0.02;
  wheel.add(rotor);

  // Split 10-spoke forged face
  const spokeGeo = new THREE.BoxGeometry(0.032, radius * 1.24, 0.034);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimOuterMat);
    spoke.position.x = width * 0.42;
    spoke.rotation.x = (i * Math.PI) / 5;
    wheel.add(spoke);
  }

  // Center-lock nut
  const nutGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.065, 12);
  nutGeo.rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, caliperMat);
  nut.position.x = width * 0.44;
  wheel.add(nut);

  const caliperGeo = new THREE.BoxGeometry(width * 0.5, radius * 0.44, radius * 0.3);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(0.01, 0.02, -radius * 0.28);
  wheel.add(caliper);

  return wheel;
}

export function buildPlayerCar(
  finish: CarFinish,
  contactShadowMap: THREE.CanvasTexture,
  headlightConeMap: THREE.CanvasTexture,
  carbonMap: THREE.CanvasTexture,
): PlayerCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: finish.bodyHex,
    metalness: finish.metalness,
    roughness: Math.max(0.32, finish.roughness),
    clearcoat: Math.min(0.45, finish.clearcoat),
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.58,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: carbonMap,
    roughness: 0.34,
    metalness: 0.45,
    envMapIntensity: 0.9,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0e131b,
    roughness: 0.52,
    metalness: 0.65,
  });

  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x10141c,
    roughness: 0.92,
    metalness: 0.04,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x171d29,
    roughness: 0.8,
    metalness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d18,
    metalness: 0.22,
    roughness: 0.06,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  const tailLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xef4444,
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.08,
    toneMapped: true,
  });

  const rainLightMaterial = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    toneMapped: false,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xdbeafe,
    emissiveIntensity: 1.85,
    roughness: 0.14,
    toneMapped: false,
  });

  const drlAmberMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    toneMapped: false,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.94,
    roughness: 0.22,
  });

  const exhaustRimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.94,
    roughness: 0.24,
  });

  const exhaustHoleMat = new THREE.MeshBasicMaterial({
    color: 0x05070b,
  });

  const interiorGlowMat = new THREE.MeshBasicMaterial({
    color: finish.interiorGlowHex,
    toneMapped: false,
  });

  // =========================================================================
  // 1. REALISTIC SCULPTED SUPERCAR CHASSIS (Wide curved haunches + tapered cabin)
  // =========================================================================

  // Low sleek central monocoque core (tapered, curved silhouette)
  const coreShape = new THREE.Shape();
  coreShape.moveTo(-2.12, 0.22);
  coreShape.lineTo(2.14, 0.19);
  coreShape.quadraticCurveTo(2.38, 0.26, 2.28, 0.45);
  coreShape.quadraticCurveTo(1.88, 0.68, 0.88, 0.75);
  coreShape.lineTo(-1.12, 0.75);
  coreShape.quadraticCurveTo(-1.92, 0.84, -2.26, 0.72);
  coreShape.quadraticCurveTo(-2.34, 0.56, -2.24, 0.28);
  coreShape.closePath();

  const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.12,
    bevelThickness: 0.12,
  });
  coreGeo.center();
  coreGeo.rotateY(Math.PI / 2);
  const coreMesh = new THREE.Mesh(coreGeo, paintMaterial);
  coreMesh.position.set(0, 0.52, -0.02);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  bodyGroup.add(coreMesh);

  // Sculpted wide curved REAR HAUNCHES / HIPS (the signature Porsche 911 GT3 / AMG GT rear stance!)
  const rearHaunchGeo = new THREE.SphereGeometry(0.62, 24, 18);
  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(rearHaunchGeo, paintMaterial);
    haunch.scale.set(0.76, 0.54, 1.98);
    haunch.position.set(side * 0.76, 0.60, 1.18);
    haunch.castShadow = true;
    haunch.receiveShadow = true;
    bodyGroup.add(haunch);
  }

  // Sculpted rounded FRONT FENDERS wrapping smoothly over front tires
  const frontFenderGeo = new THREE.SphereGeometry(0.54, 20, 16);
  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(frontFenderGeo, paintMaterial);
    fender.scale.set(0.74, 0.48, 1.85);
    fender.position.set(side * 0.76, 0.54, -1.24);
    fender.castShadow = true;
    bodyGroup.add(fender);
  }

  // Low muscular rear decklid bridge & subtle integrated ducktail lip
  const deckGeo = new THREE.CylinderGeometry(0.56, 0.66, 1.48, 20, 1, false, 0, Math.PI);
  deckGeo.rotateZ(Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, paintMaterial);
  deck.scale.set(1.0, 0.30, 1.25);
  deck.position.set(0, 0.71, 1.56);
  deck.castShadow = true;
  bodyGroup.add(deck);

  // Integrated sculpted ducktail lip at rear trailing edge
  const ducktail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.24), paintMaterial);
  ducktail.position.set(0, 0.84, 2.22);
  ducktail.rotation.x = 0.28;
  bodyGroup.add(ducktail);

  // Smooth curved upper carbon roof & teardrop greenhouse (noticeably narrower than rear hips!)
  const roofShell = new THREE.Mesh(new THREE.SphereGeometry(0.76, 26, 18), paintMaterial);
  roofShell.scale.set(0.92, 0.40, 1.52);
  roofShell.position.set(0, 1.04, 0.24);
  roofShell.castShadow = true;
  bodyGroup.add(roofShell);

  // Tapered dark wrap-around cabin glass canopy (gives sleek supercar proportions from Chase Cam!)
  const canopyGroup = new THREE.Group();
  bodyGroup.add(canopyGroup);

  const rearGlassGeo = new THREE.CylinderGeometry(0.52, 0.69, 1.22, 22, 1, false, Math.PI * 0.65, Math.PI * 0.7);
  const rearGlass = new THREE.Mesh(rearGlassGeo, glassMat);
  rearGlass.rotation.x = Math.PI * 0.52;
  rearGlass.scale.set(0.98, 1.0, 0.52);
  rearGlass.position.set(0, 0.92, 0.92);
  canopyGroup.add(rearGlass);

  // Sloped rear fastback glass plane with horizontal engine cooling louvers inside
  const rearPane = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.08), glassMat);
  rearPane.position.set(0, 1.02, 1.18);
  rearPane.rotation.x = -1.2;
  canopyGroup.add(rearPane);

  // Dark recessed rear deck cooling grille vents
  const ventBacking = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.03, 0.86), darkMetalMat);
  ventBacking.position.set(0, 0.86, 1.56);
  ventBacking.rotation.x = 0.08;
  canopyGroup.add(ventBacking);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.025, 0.045), carbonMat);
    slat.position.set(0, 0.885 - i * 0.015, 1.24 + i * 0.13);
    slat.rotation.x = -0.25;
    canopyGroup.add(slat);
  }

  // Windshield (for cockpit mode)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.68), glassMat);
  windshield.position.set(0, 1.01, -0.58);
  windshield.rotation.x = -0.82;
  bodyGroup.add(windshield);

  // Twin sleek A-pillars
  const aPillarGeo = new THREE.BoxGeometry(0.072, 0.58, 0.08);
  for (const sx of [-0.66, 0.66]) {
    const pillar = new THREE.Mesh(aPillarGeo, darkMetalMat);
    pillar.position.set(sx, 1.0, -0.56);
    pillar.rotation.x = 0.78;
    pillar.rotation.z = sx > 0 ? 0.18 : -0.18;
    bodyGroup.add(pillar);
  }

  // Sculpted side-intake mirror stalks
  for (const sx of [-0.94, 0.94]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), darkMetalMat);
    stalk.position.set(sx, 0.84, -0.62);
    bodyGroup.add(stalk);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), carbonMat);
    housing.scale.set(1.35, 0.58, 0.88);
    housing.position.set(sx + Math.sign(sx) * 0.12, 0.87, -0.62);
    bodyGroup.add(housing);
  }

  // =========================================================================
  // 2. === PLAYABLE GT3 INTERIOR COCKPIT ===
  // =========================================================================
  const interiorGroup = new THREE.Group();
  bodyGroup.add(interiorGroup);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.3, 0.42), alcantaraMat);
  dash.position.set(0, 0.78, -0.56);
  interiorGroup.add(dash);

  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.26), alcantaraMat);
  binnacle.position.set(0, 0.96, -0.50);
  interiorGroup.add(binnacle);

  const dashGlow = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.014, 0.02), interiorGlowMat);
  dashGlow.position.set(0, 0.82, -0.34);
  interiorGroup.add(dashGlow);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 1.12), carbonMat);
  consoleBox.position.set(0, 0.55, -0.02);
  interiorGroup.add(consoleBox);

  // Sequential shifter
  const shifterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.056, 0.055, 12), titaniumMat);
  shifterBase.position.set(0, 0.70, -0.18);
  interiorGroup.add(shifterBase);
  const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.19, 8), titaniumMat);
  shifterStick.position.set(0, 0.80, -0.18);
  interiorGroup.add(shifterStick);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), carbonMat);
  shifterKnob.position.set(0, 0.90, -0.18);
  interiorGroup.add(shifterKnob);

  // Live Digital Instrument Cluster
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTexture = new THREE.CanvasTexture(dashCanvas);
  dashTexture.colorSpace = THREE.SRGBColorSpace;
  dashTexture.needsUpdate = true;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.155),
    new THREE.MeshBasicMaterial({ map: dashTexture, toneMapped: false }),
  );
  dashScreen.position.set(0, 0.885, -0.345);
  interiorGroup.add(dashScreen);

  // Twin bucket seats
  for (const sx of [-0.34, 0.34]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.44), seatMat);
    cushion.position.set(sx, 0.48, 0.12);
    interiorGroup.add(cushion);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.64, 0.12), seatMat);
    backrest.position.set(sx, 0.76, 0.34);
    backrest.rotation.x = -0.22;
    interiorGroup.add(backrest);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.1), alcantaraMat);
    headrest.position.set(sx, 1.06, 0.41);
    interiorGroup.add(headrest);

    for (const hx of [-0.085, 0.085]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.02), interiorGlowMat);
      strap.position.set(sx + hx, 0.82, 0.27);
      strap.rotation.x = -0.22;
      interiorGroup.add(strap);
    }
  }

  // Animated GT3 Steering Wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.87, -0.21);
  steeringWheel.rotation.x = -0.24;
  interiorGroup.add(steeringWheel);

  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 10, 28), alcantaraMat));
  const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.044), interiorGlowMat);
  topStripe.position.set(0, 0.15, 0);
  steeringWheel.add(topStripe);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.034, 16), carbonMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.026, 0.02), titaniumMat));
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.02), titaniumMat);
  spokeV.position.set(0, -0.072, 0);
  steeringWheel.add(spokeV);

  // Windshield wipers for cockpit view
  const wipers: THREE.Group[] = [];
  for (const wx of [-0.34, 0.26]) {
    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(wx, 0.79, -0.8);
    wiperPivot.rotation.x = -0.8;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.016), alcantaraMat);
    arm.position.set(0, 0.21, 0.015);
    wiperPivot.add(arm);
    bodyGroup.add(wiperPivot);
    wipers.push(wiperPivot);
  }

  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.062, 0.036), alcantaraMat);
  rvMirror.position.set(0, 1.14, -0.22);
  interiorGroup.add(rvMirror);

  // =========================================================================
  // 3. REALISTIC REAR FASCIA, DIFFUSER, QUAD EXHAUSTS & LIGHTBAR
  // =========================================================================

  // Carbon side skirts & chin splitter
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.09, 4.18), carbonMat);
  skirt.position.set(0, 0.21, -0.02);
  skirt.castShadow = true;
  bodyGroup.add(skirt);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.05, 0.56), carbonMat);
  splitter.position.set(0, 0.17, -2.14);
  bodyGroup.add(splitter);

  // Recessed black rear fascia band (creates crisp depth around taillights!)
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.26, 0.12), darkMetalMat);
  rearFascia.position.set(0, 0.68, 2.26);
  bodyGroup.add(rearFascia);

  // Recessed vertical rear heat-extractor vents behind rear tires
  for (const sx of [-0.79, 0.79]) {
    const sideVent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.06), exhaustHoleMat);
    sideVent.position.set(sx, 0.45, 2.27);
    bodyGroup.add(sideVent);
  }

  // Signature razor-sharp full-width crimson LED tailbar + outer blades
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.036, 0.05), tailLightMaterial);
  tailBar.position.set(0, 0.70, 2.33);
  bodyGroup.add(tailBar);
  for (const sx of [-0.66, 0.66]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.072, 0.06), tailLightMaterial);
    blade.position.set(sx, 0.69, 2.33);
    bodyGroup.add(blade);
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.06), tailLightMaterial);
    winglet.position.set(sx + Math.sign(sx) * 0.16, 0.66, 2.33);
    bodyGroup.add(winglet);
  }

  // Subtle recessed metallic license plate recess
  const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), darkMetalMat);
  plateFrame.position.set(0, 0.48, 2.31);
  bodyGroup.add(plateFrame);
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.11, 0.03),
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.65,
      metalness: 0.15,
    }),
  );
  plate.position.set(0, 0.48, 2.325);
  bodyGroup.add(plate);

  // Sculpted lower carbon diffuser with 4 crisp angled vertical fins & center F1 rain light
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.20, 0.36), carbonMat);
  diffuser.position.set(0, 0.27, 2.15);
  bodyGroup.add(diffuser);
  for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.19, 0.34), darkMetalMat);
    fin.position.set(fx, 0.25, 2.22);
    bodyGroup.add(fin);
  }
  const f1Light = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.04), rainLightMaterial);
  f1Light.position.set(0, 0.25, 2.36);
  bodyGroup.add(f1Light);

  // Realistic HOLLOW-CORE QUAD EXHAUST TIPS (shiny titanium outer rim + deep black interior!)
  const pipeOuterGeo = new THREE.CylinderGeometry(0.056, 0.06, 0.22, 16);
  pipeOuterGeo.rotateX(Math.PI / 2);
  const pipeInnerGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.23, 12);
  pipeInnerGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.46, -0.32, 0.32, 0.46]) {
    const outer = new THREE.Mesh(pipeOuterGeo, exhaustRimMat);
    outer.position.set(sx, 0.27, 2.32);
    bodyGroup.add(outer);
    const inner = new THREE.Mesh(pipeInnerGeo, exhaustHoleMat);
    inner.position.set(sx, 0.27, 2.326);
    bodyGroup.add(inner);
  }

  // Quad compact blue-white boost exhaust flames pivoted directly at each pipe exit
  const flameGeo = new THREE.ConeGeometry(0.032, 0.34, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.17);
  const boostFlames: THREE.Mesh[] = [];
  for (const sx of [-0.46, -0.32, 0.32, 0.46]) {
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, 0.27, 2.41);
    bodyGroup.add(flame);
    boostFlames.push(flame);
  }

  // =========================================================================
  // 4. SLEEK SWEPT SWAN-NECK GT3 REAR WING (thin airfoil + sculpted endplates)
  // =========================================================================
  const wingBladeGeo = new THREE.BoxGeometry(2.04, 0.036, 0.30);
  const wing = new THREE.Mesh(wingBladeGeo, carbonMat);
  wing.position.set(0, 1.24, 2.02);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  bodyGroup.add(wing);

  // Thin curved upper flap lip
  const gurneyFlap = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.028, 0.04), darkMetalMat);
  gurneyFlap.position.set(0, 1.27, 2.16);
  bodyGroup.add(gurneyFlap);

  // Slim twin swept swan-neck pylons mounted forward cleanly onto decklid
  const pylonGeo = new THREE.BoxGeometry(0.038, 0.42, 0.18);
  for (const sx of [-0.46, 0.46]) {
    const pylon = new THREE.Mesh(pylonGeo, darkMetalMat);
    pylon.position.set(sx, 1.04, 1.88);
    pylon.rotation.x = 0.28;
    bodyGroup.add(pylon);
  }

  // Tapered vertical wing endplates with subtle paint accent
  const endplateGeo = new THREE.BoxGeometry(0.03, 0.22, 0.40);
  for (const sx of [-1.02, 1.02]) {
    const ep = new THREE.Mesh(endplateGeo, paintMaterial);
    ep.position.set(sx, 1.23, 2.02);
    bodyGroup.add(ep);
  }

  // Front xenon projector headlights + amber DRL eyebrow strips
  const hlGeo = new THREE.BoxGeometry(0.38, 0.075, 0.09);
  const drlGeo = new THREE.BoxGeometry(0.4, 0.022, 0.1);
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx, 0.56, -2.26);
    bodyGroup.add(hl);
    const drl = new THREE.Mesh(drlGeo, drlAmberMat);
    drl.position.set(sx, 0.61, -2.25);
    bodyGroup.add(drl);
  }

  // Subtle grounded headlight cones sweeping onto wet tarmac
  const beamGeo = new THREE.PlaneGeometry(3.8, 22);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: headlightConeMap,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const bx of [-0.64, 0.64]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 0.04, -13.6);
    root.add(beam);
  }

  // Soft crimson reflection pool on wet road directly behind tailbar
  const tailPoolMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    map: contactShadowMap,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tailPool = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.6), tailPoolMat);
  tailPool.rotation.x = -Math.PI / 2;
  tailPool.position.set(0, 0.034, 3.6);
  root.add(tailPool);

  // Soft radial contact shadow directly beneath chassis
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.9),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.025, 0.05);
  root.add(shadowPlane);

  // Wide Staggered Forged Wheels (rear tires slightly wider for authentic supercar stance!)
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelConfigs: Array<[number, number, number, boolean]> = [
    [-0.95, -1.32, 0.30, true],
    [0.95, -1.32, 0.30, true],
    [-0.99, 1.28, 0.38, false],
    [0.99, 1.28, 0.38, false],
  ];

  for (const [wx, wz, tireW, isFront] of wheelConfigs) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.36, wz);
    const w = createForgedWheel(0.36, tireW, finish.accentHex);
    pivot.add(w);
    root.add(pivot);
    wheels.push(w);
    if (isFront) frontWheelPivots.push(pivot);
  }

  function updateDashboard(speedKmh: number, rpmRatio: number, gear: number, isBoosting: boolean) {
    dashCtx.fillStyle = '#070b14';
    dashCtx.fillRect(0, 0, 512, 192);

    const ledCount = 14;
    const activeLeds = Math.round(rpmRatio * ledCount);
    for (let i = 0; i < ledCount; i++) {
      const lit = i < activeLeds;
      dashCtx.fillStyle = !lit
        ? '#1e293b'
        : i > 10
        ? '#ef4444'
        : i > 6
        ? '#f59e0b'
        : '#34d399';
      dashCtx.fillRect(28 + i * 33, 18, 24, 18);
    }

    dashCtx.fillStyle = isBoosting ? '#38bdf8' : '#f8fafc';
    dashCtx.font = '700 88px "Oxanium", system-ui, sans-serif';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(speedKmh), 256, 108);

    dashCtx.fillStyle = '#f59e0b';
    dashCtx.font = '700 62px "Oxanium", system-ui, sans-serif';
    dashCtx.fillText(`G${gear}`, 86, 114);

    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    dashCtx.fillText('KM/H', 428, 122);

    dashCtx.fillStyle = '#1e293b';
    dashCtx.fillRect(28, 162, 456, 14);
    dashCtx.fillStyle = rpmRatio > 0.85 ? '#ef4444' : isBoosting ? '#38bdf8' : '#f59e0b';
    dashCtx.fillRect(28, 162, 456 * Math.min(1, Math.max(0, rpmRatio)), 14);

    dashTexture.needsUpdate = true;
  }

  function setInteriorVisibility(cockpitMode: boolean) {
    roofShell.visible = !cockpitMode;
    canopyGroup.visible = !cockpitMode;
    windshield.visible = cockpitMode;
    for (const w of wipers) w.visible = cockpitMode;
  }

  updateDashboard(172, 0.6, 4, false);
  setInteriorVisibility(false);

  return {
    root,
    bodyGroup,
    paintMaterial,
    tailLightMaterial,
    rainLightMaterial,
    interiorGlowMat,
    steeringWheel,
    wipers,
    dashCanvas,
    dashCtx,
    dashTexture,
    boostFlames,
    wheels,
    frontWheelPivots,
    updateDashboard,
    setInteriorVisibility,
    dispose: () => {
      dashTexture.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}

export type TrafficArchetype = 'sedan' | 'suv' | 'hatch' | 'truck' | 'coupe' | 'bus';

const TRAFFIC_COLORS = [
  0x475569,
  0x94a3b8,
  0x1e293b,
  0x7c2d12,
  0x1e3a5f,
  0x334155,
  0xe2e8f0,
  0x7f1d1d,
  0x3f4e3c,
];

export function buildTrafficCar(
  archetype: TrafficArchetype,
  contactShadowMap: THREE.CanvasTexture,
  headlightConeMap: THREE.CanvasTexture,
  colorSeed: number,
): TrafficCarRig {
  const root = new THREE.Group();
  const colorHex = TRAFFIC_COLORS[colorSeed % TRAFFIC_COLORS.length];

  const dims =
    archetype === 'bus'
      ? { w: 2.38, h: 2.42, l: 8.6, cabW: 2.38, cabH: 2.42, cabL: 8.6, cabZ: 0, wr: 0.48 }
      : archetype === 'truck'
      ? { w: 2.32, h: 1.85, l: 7.4, cabW: 2.18, cabH: 0.92, cabL: 1.85, cabZ: -2.4, wr: 0.46 }
      : archetype === 'suv'
      ? { w: 2.04, h: 0.72, l: 4.8, cabW: 1.82, cabH: 0.66, cabL: 3.1, cabZ: 0.35, wr: 0.40 }
      : archetype === 'coupe'
      ? { w: 1.96, h: 0.48, l: 4.42, cabW: 1.56, cabH: 0.40, cabL: 1.92, cabZ: 0.14, wr: 0.35 }
      : archetype === 'hatch'
      ? { w: 1.84, h: 0.54, l: 3.95, cabW: 1.56, cabH: 0.50, cabL: 2.15, cabZ: 0.32, wr: 0.33 }
      : { w: 1.92, h: 0.58, l: 4.55, cabW: 1.62, cabH: 0.48, cabL: 2.25, cabZ: 0.16, wr: 0.35 };

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: archetype === 'bus' ? 0x162032 : archetype === 'truck' ? 0xe2e8f0 : colorHex,
    metalness: archetype === 'bus' ? 0.55 : archetype === 'truck' ? 0.28 : 0.66,
    roughness: archetype === 'bus' ? 0.38 : archetype === 'truck' ? 0.52 : 0.26,
    clearcoat: archetype === 'bus' ? 0.4 : archetype === 'truck' ? 0.25 : 0.88,
    clearcoatRoughness: 0.18,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.1,
    metalness: 0.35,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.78,
    metalness: 0.2,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xef4444,
    emissiveIntensity: 1.9,
    roughness: 0.22,
    toneMapped: false,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.6,
    roughness: 0.18,
    toneMapped: false,
  });

  const amberMarkerMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    toneMapped: false,
  });

  if (archetype === 'bus') {
    const neonPalette = [0x22d3ee, 0xfbbf24, 0xf43f5e];
    const neonHex = neonPalette[colorSeed % neonPalette.length];

    // Restrained tone-mapped neon emissives so buses glow cleanly without triggering bloom blowout
    const neonTrimMat = new THREE.MeshStandardMaterial({
      color: neonHex,
      emissive: neonHex,
      emissiveIntensity: 0.92,
      roughness: 0.25,
      toneMapped: true,
    });
    const busWindowMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f30,
      emissive: neonHex,
      emissiveIntensity: 0.34,
      roughness: 0.18,
      metalness: 0.2,
      toneMapped: true,
    });

    // Main coach shell
    const hull = new THREE.Mesh(new THREE.BoxGeometry(dims.w, 2.38, dims.l), bodyMat);
    hull.position.set(0, dims.wr + 1.24, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    root.add(hull);

    // Lower dark bumper / skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(dims.w + 0.04, 0.28, dims.l + 0.06), trimMat);
    skirt.position.set(0, dims.wr + 0.1, 0);
    root.add(skirt);

    // Roof AC pods for silhouette realism
    for (const rz of [-1.8, 1.5]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 1.9), trimMat);
      ac.position.set(0, dims.wr + 2.52, rz);
      root.add(ac);
    }

    // Glowing side passenger window bays + dark pillars
    for (const sx of [-dims.w * 0.502, dims.w * 0.502]) {
      for (const wz of [-2.9, -1.45, 0, 1.45, 2.9]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 1.22), busWindowMat);
        win.position.set(sx, dims.wr + 1.62, wz);
        root.add(win);
      }
      // Subtle horizontal neon accent stripe along lower flank
      const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, dims.l - 0.5), neonTrimMat);
      neonStrip.position.set(sx, dims.wr + 0.72, 0);
      root.add(neonStrip);
      // Upper neon hairline along roofline
      const roofLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, dims.l - 0.6), neonTrimMat);
      roofLine.position.set(sx, dims.wr + 2.24, 0);
      root.add(roofLine);
    }

    // Rear illuminated LED route/accent band + rear window
    const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(dims.w - 0.34, 0.72, 0.06), busWindowMat);
    rearWindow.position.set(0, dims.wr + 1.72, dims.l * 0.5 + 0.015);
    root.add(rearWindow);
    const rearNeon = new THREE.Mesh(new THREE.BoxGeometry(dims.w - 0.42, 0.09, 0.06), neonTrimMat);
    rearNeon.position.set(0, dims.wr + 1.18, dims.l * 0.5 + 0.02);
    root.add(rearNeon);

    // Front destination LED sign
    const frontLed = new THREE.Mesh(new THREE.BoxGeometry(dims.w - 0.68, 0.16, 0.06), neonTrimMat);
    frontLed.position.set(0, dims.wr + 2.15, -dims.l * 0.5 - 0.02);
    root.add(frontLed);

    // Amber roof corner markers
    for (const sx of [-dims.w * 0.45, dims.w * 0.45]) {
      const mRear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.06), amberMarkerMat);
      mRear.position.set(sx, dims.wr + 2.34, dims.l * 0.5 + 0.025);
      root.add(mRear);
    }
  } else if (archetype === 'truck') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(dims.w, 2.25, 5.2), bodyMat);
    box.position.set(0, dims.wr + 1.38, 0.98);
    box.castShadow = true;
    box.receiveShadow = true;
    root.add(box);

    const door = new THREE.Mesh(new THREE.BoxGeometry(dims.w - 0.16, 2.02, 0.08), trimMat);
    door.position.set(0, dims.wr + 1.35, 3.59);
    root.add(door);

    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(dims.cabW, 1.85, dims.cabL),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.32 }),
    );
    cab.position.set(0, dims.wr + 1.0, dims.cabZ);
    cab.castShadow = true;
    root.add(cab);

    // Subtle reflective amber flank strips on cargo trailer for nighttime readability
    const sideAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      toneMapped: true,
    });
    for (const sx of [-dims.w * 0.505, dims.w * 0.505]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 4.6), sideAmberMat);
      strip.position.set(sx, dims.wr + 0.62, 0.98);
      root.add(strip);
    }

    for (const sx of [-dims.w * 0.44, dims.w * 0.44]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), amberMarkerMat);
      m.position.set(sx, dims.wr + 2.42, 3.6);
      root.add(m);
    }
  } else {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(dims.w, dims.h, dims.l), bodyMat);
    lower.position.y = dims.wr + dims.h * 0.48;
    lower.castShadow = true;
    lower.receiveShadow = true;
    root.add(lower);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(dims.w + 0.04, 0.2, dims.l + 0.04), trimMat);
    bumper.position.y = dims.wr * 0.92;
    root.add(bumper);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(dims.cabW, dims.cabH, dims.cabL), bodyMat);
    cabin.position.set(0, lower.position.y + dims.h * 0.5 + dims.cabH * 0.44, dims.cabZ);
    cabin.castShadow = true;
    root.add(cabin);

    const windows = new THREE.Mesh(
      new THREE.BoxGeometry(dims.cabW + 0.04, dims.cabH * 0.64, dims.cabL - 0.16),
      glassMat,
    );
    windows.position.set(0, cabin.position.y - 0.02, dims.cabZ);
    root.add(windows);

    if (archetype === 'suv') {
      const railGeo = new THREE.BoxGeometry(0.06, 0.08, dims.cabL * 0.78);
      for (const rx of [-dims.cabW * 0.38, dims.cabW * 0.38]) {
        const rail = new THREE.Mesh(railGeo, trimMat);
        rail.position.set(rx, cabin.position.y + dims.cabH * 0.54, dims.cabZ + 0.08);
        root.add(rail);
      }
    }
  }

  const tailGeo = new THREE.BoxGeometry(dims.w * 0.26, 0.12, 0.07);
  const tailY = archetype === 'truck' || archetype === 'bus' ? dims.wr + 0.52 : dims.wr + dims.h * 0.6;
  for (const sx of [-dims.w * 0.32, dims.w * 0.32]) {
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(sx, tailY, dims.l * 0.5 + 0.03);
    root.add(tl);
  }
  if (archetype === 'sedan' || archetype === 'coupe') {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.72, 0.042, 0.06), tailMat);
    strip.position.set(0, tailY, dims.l * 0.5 + 0.035);
    root.add(strip);
  }

  const hlGeo = new THREE.BoxGeometry(dims.w * 0.22, 0.11, 0.07);
  for (const sx of [-dims.w * 0.34, dims.w * 0.34]) {
    const hl = new THREE.Mesh(hlGeo, headMat);
    hl.position.set(sx, dims.wr + 0.35, -dims.l * 0.5 - 0.02);
    root.add(hl);
  }
  const tBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 10),
    new THREE.MeshBasicMaterial({
      map: headlightConeMap,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  tBeam.rotation.x = -Math.PI / 2;
  tBeam.position.set(0, 0.032, -dims.l * 0.5 - 5.0);
  root.add(tBeam);

  const tailGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.w * 1.4, 3.8),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      map: contactShadowMap,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  tailGlow.rotation.x = -Math.PI / 2;
  tailGlow.position.set(0, 0.03, dims.l * 0.5 + 1.5);
  root.add(tailGlow);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.w * 1.32, dims.l * 1.18),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.025, 0);
  root.add(shadow);

  const wheelGeo = new THREE.CylinderGeometry(dims.wr, dims.wr, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  const wzList =
    archetype === 'bus'
      ? [-2.85, 0.85, 2.75]
      : archetype === 'truck'
      ? [-2.4, 1.3, 2.35]
      : [-dims.l * 0.31, dims.l * 0.31];
  for (const z of wzList) {
    for (const wx of [-dims.w * 0.48, dims.w * 0.48]) {
      const w = new THREE.Mesh(wheelGeo, trimMat);
      w.position.set(wx, dims.wr, z);
      root.add(w);
      wheels.push(w);
    }
  }

  return {
    root,
    width: dims.w,
    length: dims.l,
    wheels,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
