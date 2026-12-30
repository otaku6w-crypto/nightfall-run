import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { HIGHWAY_CONSTANTS, type RainMode } from './types';

export interface HighwayEnvironment {
  group: THREE.Group;
  segments: THREE.Group[];
  rainGeo: THREE.BufferGeometry;
  rainLines: THREE.LineSegments;
  rainVelocities: Float32Array;
  rainCount: number;
  speedLineGeo: THREE.BufferGeometry;
  speedLines: THREE.LineSegments;
  sprayPoints: THREE.Points;
  sprayGeo: THREE.BufferGeometry;
  update: (dt: number, speed: number, playerX: number, rainMode: RainMode, isBoosting: boolean) => void;
  dispose: () => void;
}

function buildSkylineCluster(
  side: -1 | 1,
  segLen: number,
  textures: ProceduralTextureSet,
  seed: number,
): THREE.Group {
  const cluster = new THREE.Group();
  let s = seed >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const accentColors = [0xf59e0b, 0x38bdf8, 0xfef3c7];
  const count = 4;
  for (let i = 0; i < count; i++) {
    const bw = 9 + rng() * 14;
    const bd = 10 + rng() * 12;
    const bh = 26 + rng() * 62;
    const bx = side * (20 + bw * 0.5 + rng() * 24);
    const bz = -segLen * 0.5 + (i + 0.5) * (segLen / count) + (rng() - 0.5) * 4;

    const bMat = new THREE.MeshStandardMaterial({
      color: 0x0d1423,
      map: textures.skylineMap,
      emissive: 0xffffff,
      emissiveMap: textures.skylineEmissive,
      emissiveIntensity: 0.8 + rng() * 0.45,
      roughness: 0.5,
      metalness: 0.48,
    });

    const building = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
    building.position.set(bx, bh * 0.5 - 10, bz);
    cluster.add(building);

    // Stepped architectural crown on taller skyscrapers
    if (bh > 42) {
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.72, 6.5, bd * 0.72),
        bMat,
      );
      crown.position.set(bx, bh - 6.8, bz);
      cluster.add(crown);

      // Tasteful glowing crown band or vertical neon fin (amber / ice-blue / warm white)
      const acCol = accentColors[Math.floor(rng() * accentColors.length)];
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.75, 0.55, bd * 0.75),
        new THREE.MeshBasicMaterial({ color: acCol, toneMapped: false }),
      );
      band.position.set(bx, bh - 4.0, bz);
      cluster.add(band);

      if (rng() > 0.45) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, bh * 0.65, 0.42),
          new THREE.MeshBasicMaterial({ color: acCol, toneMapped: false }),
        );
        fin.position.set(bx - side * (bw * 0.51), bh * 0.35, bz);
        cluster.add(fin);
      }
    }

    // Aviation warning beacon on highest towers
    if (bh > 58) {
      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.5, 0.5),
        new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false }),
      );
      beacon.position.set(bx, bh - 3.2, bz);
      cluster.add(beacon);
    }
  }
  return cluster;
}

function buildBridgeArch(roadWidth: number, steelMat: THREE.Material): THREE.Group {
  const arch = new THREE.Group();
  const towerHeight = 26;
  const towerX = roadWidth * 0.5 + 1.9;

  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.72,
  });
  const warmAccentMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    toneMapped: false,
  });
  const cableMat = new THREE.MeshBasicMaterial({
    color: 0x64748b,
  });

  // Twin inclined A-frame pylons
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.15, towerHeight, 1.45), towerMat);
    leg.position.set(side * towerX, towerHeight * 0.5 - 1, 0);
    leg.rotation.z = side * 0.08;
    arch.add(leg);

    // Subtle illuminated amber architectural strip facing oncoming cars
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, towerHeight * 0.78, 0.14), warmAccentMat);
    strip.position.set(side * (towerX - side * 0.58), towerHeight * 0.48, 0.74);
    strip.rotation.z = side * 0.08;
    arch.add(strip);

    // Aviation light cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false }));
    cap.position.set(side * (towerX - side * 0.9), towerHeight - 0.5, 0);
    arch.add(cap);
  }

  // Upper sleek cross-beams
  for (const beamY of [13.5, 22.8]) {
    const span = beamY > 20 ? roadWidth + 2.4 : roadWidth + 3.4;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.95, 1.15), steelMat);
    beam.position.set(0, beamY, 0);
    arch.add(beam);
  }

  // Diagonal stay cables sweeping down toward deck edges
  for (const side of [-1, 1]) {
    for (let c = 0; c < 4; c++) {
      const zSpread = 10 + c * 6.5;
      const height = 22.4 - c * 2.1;
      const len = Math.sqrt(zSpread * zSpread + height * height);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len, 6), cableMat);
      cable.position.set(side * (towerX - 0.5), height * 0.5, zSpread * 0.5);
      cable.rotation.x = Math.atan2(zSpread, height);
      arch.add(cable);

      const cableBack = cable.clone();
      cableBack.position.z = -zSpread * 0.5;
      cableBack.rotation.x = -Math.atan2(zSpread, height);
      arch.add(cableBack);
    }
  }

  return arch;
}

export function createHighwayEnvironment(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): HighwayEnvironment {
  const group = new THREE.Group();
  const { ROAD_WIDTH, SEGMENT_LENGTH, SEGMENT_COUNT, WORLD_DEPTH } = HIGHWAY_CONSTANTS;
  const segments: THREE.Group[] = [];

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.04,
    roughness: 0.68,
    metalness: 0.18,
    envMapIntensity: 0.85,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    map: textures.concreteMap,
    roughness: 0.84,
    metalness: 0.12,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.34,
    metalness: 0.84,
  });

  const acousticGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a5f,
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    metalness: 0.2,
    depthWrite: false,
  });

  const darkDeckMat = new THREE.MeshStandardMaterial({
    color: 0x090e18,
    roughness: 0.92,
    metalness: 0.1,
  });

  const lampGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffd584,
    toneMapped: false,
  });

  const lampPoolMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const coolPoolMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.05,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const studAmberMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    toneMapped: false,
  });

  const studWhiteMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    toneMapped: false,
  });

  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const seg = new THREE.Group();
    seg.position.z = 24 - i * SEGMENT_LENGTH;

    // 1. Main wet 4-lane asphalt deck
    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH),
      roadMat,
    );
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.receiveShadow = true;
    seg.add(roadMesh);

    // 2. Wide outer ground/harbor expanse below viaduct deck
    const sideApronGeo = new THREE.PlaneGeometry(96, SEGMENT_LENGTH);
    for (const side of [-1, 1]) {
      const apron = new THREE.Mesh(sideApronGeo, darkDeckMat);
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(side * (ROAD_WIDTH * 0.5 + 48), -0.5, 0);
      seg.add(apron);
    }

    // 3. Concrete jersey barriers + steel guardrails + acoustic translucent sound panels
    const barrierGeo = new THREE.BoxGeometry(0.75, 1.05, SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.18, 0.22, SEGMENT_LENGTH);
    const glassPanelGeo = new THREE.BoxGeometry(0.08, 1.85, SEGMENT_LENGTH * 0.96);
    const postGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
    for (const side of [-1, 1]) {
      const barrier = new THREE.Mesh(barrierGeo, concreteMat);
      barrier.position.set(side * (ROAD_WIDTH * 0.5 + 0.35), 0.5, 0);
      barrier.castShadow = !isSoftwareGl;
      barrier.receiveShadow = true;
      seg.add(barrier);

      const topRail = new THREE.Mesh(railGeo, steelMat);
      topRail.position.set(side * (ROAD_WIDTH * 0.5 + 0.08), 1.15, 0);
      seg.add(topRail);

      // Acoustic glass sound barrier framing the highway (skips arch segments)
      if (i % 3 !== 1) {
        const panel = new THREE.Mesh(glassPanelGeo, acousticGlassMat);
        panel.position.set(side * (ROAD_WIDTH * 0.5 + 0.62), 2.0, 0);
        seg.add(panel);
        for (let pz = -SEGMENT_LENGTH * 0.4; pz <= SEGMENT_LENGTH * 0.4; pz += 12) {
          const post = new THREE.Mesh(postGeo, steelMat);
          post.position.set(side * (ROAD_WIDTH * 0.5 + 0.62), 2.0, pz);
          seg.add(post);
        }
      }
    }

    // 4. Reflective cat's-eye road studs
    const studGeo = new THREE.BoxGeometry(0.14, 0.032, 0.24);
    for (let z = -SEGMENT_LENGTH * 0.45; z <= SEGMENT_LENGTH * 0.45; z += 12) {
      for (const sx of [-7.2, 7.2]) {
        const stud = new THREE.Mesh(studGeo, studAmberMat);
        stud.position.set(sx, 0.02, z);
        seg.add(stud);
      }
      for (const lx of [-3.6, 0, 3.6]) {
        const stud = new THREE.Mesh(studGeo, studWhiteMat);
        stud.position.set(lx, 0.02, z);
        seg.add(stud);
      }
    }

    // 5. Tall curved streetlamps casting warm sodium pools across the wet tarmac
    for (const lz of [-SEGMENT_LENGTH * 0.25, SEGMENT_LENGTH * 0.25]) {
      for (const side of [-1, 1]) {
        const poleX = side * (ROAD_WIDTH * 0.5 + 0.72);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.16, 8.2, 8),
          steelMat,
        );
        pole.position.set(poleX, 4.1, lz);
        seg.add(pole);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.14), steelMat);
        arm.position.set(poleX - side * 1.4, 8.0, lz);
        seg.add(arm);

        const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.38), lampGlowMat);
        fixture.position.set(poleX - side * 2.45, 7.86, lz);
        seg.add(fixture);

        // Warm sodium amber wet puddle reflection pool
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 18), lampPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(side * 4.5, 0.03, lz);
        seg.add(pool);

        // Faint cool sky counter-sheen in middle lanes
        if (side === -1) {
          const cPool = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 16), coolPoolMat);
          cPool.rotation.x = -Math.PI / 2;
          cPool.position.set(0, 0.028, lz + 8);
          seg.add(cPool);
        }
      }
    }

    // 6. Signature Landmark Suspension Bridge Arch Towers
    if (i % 3 === 1) {
      seg.add(buildBridgeArch(ROAD_WIDTH, steelMat));
    } else if (i % 2 === 0) {
      // Overhead steel gantry with illuminated expressway route signs
      const gantry = new THREE.Group();
      const postGeoG = new THREE.BoxGeometry(0.48, 7.8, 0.48);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeoG, steelMat);
        post.position.set(side * (ROAD_WIDTH * 0.5 + 0.95), 3.9, 0);
        gantry.add(post);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.5, 0.68, 0.68), steelMat);
      truss.position.set(0, 7.55, 0);
      gantry.add(truss);

      const signTex = textures.gantrySignMaps[(i / 2) % textures.gantrySignMaps.length];
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(11.8, 2.6, 0.22),
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.16,
          roughness: 0.55,
          metalness: 0.1,
        }),
      );
      signBoard.position.set(0, 7.38, 0.46);
      gantry.add(signBoard);
      seg.add(gantry);
    }

    // 7. Upgraded Multi-tier Skyline Cityscape
    seg.add(buildSkylineCluster(-1, SEGMENT_LENGTH, textures, 101 + i * 37));
    seg.add(buildSkylineCluster(1, SEGMENT_LENGTH, textures, 739 + i * 53));

    segments.push(seg);
    group.add(seg);
  }

  // 8. High-velocity rain streaks (rainGeo.attributes.position.needsUpdate = true)
  const rainCount = 960;
  const rainPositions = new Float32Array(rainCount * 2 * 3);
  const rainVelocities = new Float32Array(rainCount);

  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 44;
    const y = Math.random() * 19;
    const z = -Math.random() * 98 + 14;
    const idx = i * 6;
    rainPositions[idx] = x;
    rainPositions[idx + 1] = y;
    rainPositions[idx + 2] = z;
    rainPositions[idx + 3] = x;
    rainPositions[idx + 4] = y + 1.0;
    rainPositions[idx + 5] = z - 0.6;
    rainVelocities[i] = 19 + Math.random() * 11;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xb8d4f8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // 9. Peripheral High-Speed / Nitro Wind Streaks rushing past the car
  const slCount = 64;
  const slPos = new Float32Array(slCount * 2 * 3);
  for (let i = 0; i < slCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (3.6 + Math.random() * 5.8);
    const y = 0.6 + Math.random() * 3.8;
    const z = -Math.random() * 75;
    slPos[i * 6] = x;
    slPos[i * 6 + 1] = y;
    slPos[i * 6 + 2] = z;
    slPos[i * 6 + 3] = x;
    slPos[i * 6 + 4] = y;
    slPos[i * 6 + 5] = z - 4;
  }
  const speedLineGeo = new THREE.BufferGeometry();
  speedLineGeo.setAttribute('position', new THREE.BufferAttribute(slPos, 3));
  const speedLineMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedLines = new THREE.LineSegments(speedLineGeo, speedLineMat);
  speedLines.frustumCulled = false;
  group.add(speedLines);

  // 10. Soft circular rear tire water spray mist particles (never square blocks!)
  const sprayCount = 110;
  const sprayPos = new Float32Array(sprayCount * 3);
  const sprayLife = new Float32Array(sprayCount);
  const sprayVelX = new Float32Array(sprayCount);
  const sprayVelY = new Float32Array(sprayCount);
  for (let i = 0; i < sprayCount; i++) {
    sprayPos[i * 3 + 1] = -10;
    sprayLife[i] = Math.random();
    sprayVelX[i] = (Math.random() - 0.5) * 1.4;
    sprayVelY[i] = 0.5 + Math.random() * 1.0;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: 0x94a3b8,
    alphaMap: textures.contactShadowMap,
    size: 0.52,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;
  group.add(sprayPoints);

  function update(dt: number, speed: number, playerX: number, rainMode: RainMode, isBoosting: boolean) {
    const recycleZ = 48;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      seg.position.z += speed * dt;
      if (seg.position.z > recycleZ) {
        seg.position.z -= WORLD_DEPTH;
      }
    }

    // Rain streaks update (sleeker subtle density so city & car pop cleanly)
    const isStorm = rainMode === 'storm';
    rainMat.opacity = isStorm ? 0.32 : 0.18;
    const activeRain = isStorm ? Math.floor(rainCount * 0.75) : Math.floor(rainCount * 0.35);
    const pos = rainGeo.attributes.position.array as Float32Array;
    const streakZ = 0.8 + speed * 0.042;
    const streakY = isStorm ? 1.15 : 0.85;

    for (let i = 0; i < rainCount; i++) {
      const idx = i * 6;
      if (i >= activeRain) {
        pos[idx + 1] = -20;
        pos[idx + 4] = -20;
        continue;
      }
      let x = pos[idx];
      let y = pos[idx + 1] - rainVelocities[i] * (isStorm ? 1.38 : 1.0) * dt;
      let z = pos[idx + 2] + (speed * 0.98 + 15) * dt;

      if (y < 0 || z > 18) {
        x = playerX + (Math.random() - 0.5) * 40;
        y = 14 + Math.random() * 8;
        z = -Math.random() * 90 + 4;
      }

      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      pos[idx + 3] = x + (isStorm ? -0.14 : -0.05);
      pos[idx + 4] = y + streakY;
      pos[idx + 5] = z - streakZ;
    }
    rainGeo.attributes.position.needsUpdate = true;

    // High-speed peripheral wind lines (refined subtlety)
    const speedIntensity = Math.max(0, (speed - 56) / 36);
    const targetSlOpacity = Math.min(0.32, speedIntensity * 0.22 + (isBoosting ? 0.18 : 0));
    speedLineMat.opacity = THREE.MathUtils.lerp(speedLineMat.opacity, targetSlOpacity, 6 * dt);
    const sLineArr = speedLineGeo.attributes.position.array as Float32Array;
    const slLen = 3.2 + speed * 0.08 + (isBoosting ? 3.5 : 0);
    for (let i = 0; i < slCount; i++) {
      const idx = i * 6;
      let z = sLineArr[idx + 2] + (speed * 1.45) * dt;
      let x = sLineArr[idx];
      if (z > 12) {
        const side = i % 2 === 0 ? -1 : 1;
        x = playerX + side * (3.2 + Math.random() * 5.2);
        z = -48 - Math.random() * 38;
      }
      sLineArr[idx] = x;
      sLineArr[idx + 2] = z;
      sLineArr[idx + 3] = x;
      sLineArr[idx + 5] = z - slLen;
    }
    speedLineGeo.attributes.position.needsUpdate = true;

    // Tire spray mist particles
    const sPos = sprayGeo.attributes.position.array as Float32Array;
    const spraySpeedScale = Math.max(0.25, speed / 50);
    sprayMat.opacity = Math.min(0.20, (isStorm ? 0.18 : 0.11) * spraySpeedScale);
    for (let i = 0; i < sprayCount; i++) {
      sprayLife[i] -= dt * (1.8 + spraySpeedScale * 1.4);
      const si = i * 3;
      if (sprayLife[i] <= 0) {
        sprayLife[i] = 0.55 + Math.random() * 0.65;
        const side = i % 2 === 0 ? -1.0 : 1.0;
        sPos[si] = playerX + side + (Math.random() - 0.5) * 0.24;
        sPos[si + 1] = 0.14 + Math.random() * 0.18;
        sPos[si + 2] = 1.68 + Math.random() * 0.42;
      } else {
        sPos[si] += sprayVelX[i] * dt;
        sPos[si + 1] += sprayVelY[i] * dt * 0.58;
        sPos[si + 2] += speed * 0.54 * dt;
      }
    }
    sprayGeo.attributes.position.needsUpdate = true;
  }

  return {
    group,
    segments,
    rainGeo,
    rainLines,
    rainVelocities,
    rainCount,
    speedLineGeo,
    speedLines,
    sprayPoints,
    sprayGeo,
    update,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments || (obj as THREE.Points).isPoints) {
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
