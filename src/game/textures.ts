import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  skylineMap: THREE.CanvasTexture;
  skylineEmissive: THREE.CanvasTexture;
  gantrySignMaps: THREE.CanvasTexture[];
  contactShadowMap: THREE.CanvasTexture;
  headlightConeMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const rng = createSeededRandom(202612);

  // 1. Wet 4-Lane Asphalt Albedo with painted lane chevrons & rich aggregate
  const roadW = 1024;
  const roadH = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = roadW;
  albedoCanvas.height = roadH;
  const ctx = albedoCanvas.getContext('2d')!;

  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, roadW, roadH);

  // Fine granite asphalt grain
  for (let i = 0; i < 22000; i++) {
    const x = rng() * roadW;
    const y = rng() * roadH;
    const size = 1 + rng() * 2;
    const shade = 15 + Math.floor(rng() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    ctx.fillRect(x, y, size, size);
  }

  // Dark wet tire-track polish along all 4 lanes
  const laneCount = 4;
  const roadUsableRatio = 14.4 / 16.4;
  const sideMargin = ((1 - roadUsableRatio) * 0.5) * roadW;
  const lanePx = (roadW - sideMargin * 2) / laneCount;

  for (let l = 0; l < laneCount; l++) {
    const laneCenter = sideMargin + lanePx * (l + 0.5);
    for (const trackOffset of [-lanePx * 0.22, lanePx * 0.22]) {
      const grad = ctx.createLinearGradient(
        laneCenter + trackOffset - 24,
        0,
        laneCenter + trackOffset + 24,
        0,
      );
      grad.addColorStop(0, 'rgba(4, 7, 13, 0)');
      grad.addColorStop(0.5, 'rgba(4, 7, 13, 0.48)');
      grad.addColorStop(1, 'rgba(4, 7, 13, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(laneCenter + trackOffset - 24, 0, 48, roadH);
    }

    // Faint worn directional lane arrow marks for awesome speed reference
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.14)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const arrowY = 512 + (l % 2 === 0 ? -180 : 180);
    ctx.beginPath();
    ctx.moveTo(laneCenter - 26, arrowY + 26);
    ctx.lineTo(laneCenter, arrowY - 12);
    ctx.lineTo(laneCenter + 26, arrowY + 26);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle longitudinal rain streaks & tire water sheen
  for (let i = 0; i < 320; i++) {
    const x = rng() * roadW;
    const y = rng() * roadH;
    const h = 45 + rng() * 170;
    ctx.fillStyle = `rgba(56, 76, 108, ${0.06 + rng() * 0.09})`;
    ctx.fillRect(x, y, 2, h);
  }

  // Shoulder concrete apron & rumble pads
  ctx.fillStyle = '#0e131d';
  ctx.fillRect(0, 0, sideMargin, roadH);
  ctx.fillRect(roadW - sideMargin, 0, sideMargin, roadH);

  // Diagonal hazard stripe ticks on rumble strip
  ctx.fillStyle = '#2d3748';
  for (let y = 0; y < roadH; y += 32) {
    ctx.fillRect(sideMargin - 22, y, 18, 12);
    ctx.fillRect(roadW - sideMargin + 4, y, 18, 12);
  }

  // Solid amber outer edge lines
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(sideMargin - 2, 0, 11, roadH);
  ctx.fillRect(roadW - sideMargin - 9, 0, 11, roadH);

  // Crisp double-thickness dashed lane dividers with reflector blocks
  ctx.fillStyle = '#e2e8f0';
  for (let d = 1; d < laneCount; d++) {
    const divX = sideMargin + lanePx * d - 4;
    for (let y = 20; y < roadH; y += 256) {
      ctx.fillRect(divX, y, 8, 128);
    }
  }

  // 2. Wet Asphalt Roughness Map (mirror puddles reflecting lights + damp grain)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = 'rgb(138,138,138)';
  rctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 82; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 20 + rng() * 58;
    const ry = 46 + rng() * 150;
    const pGrad = rctx.createRadialGradient(x, y, 4, x, y, ry);
    pGrad.addColorStop(0, 'rgba(76,76,76,0.88)'); // smooth damp puddle without chrome-mirror glare
    pGrad.addColorStop(0.58, 'rgba(104,104,104,0.62)');
    pGrad.addColorStop(1, 'rgba(148,148,148,0)');
    rctx.save();
    rctx.translate(x, y);
    rctx.scale(rx / ry, 1);
    rctx.fillStyle = pGrad;
    rctx.beginPath();
    rctx.arc(0, 0, ry, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();
  }

  // 3. Asphalt micro-bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 88 + Math.floor(rng() * 88);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  // 4. Woven Carbon-Fiber Texture for splitter, wing, diffuser, interior console
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 64;
  cfCanvas.height = 64;
  const cf = cfCanvas.getContext('2d')!;
  cf.fillStyle = '#0f141d';
  cf.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = (x / 8 + y / 8) % 2 === 0;
      cf.fillStyle = diag ? '#1f2937' : '#111827';
      cf.fillRect(x, y, 7, 7);
      cf.fillStyle = diag ? '#2b3648' : '#172030';
      cf.fillRect(x + 1, y + 1, 3, 5);
    }
  }

  // 5. Skyline illuminated architectural facade (albedo + emissive)
  const skyW = 512;
  const skyH = 512;
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = skyW;
  skyCanvas.height = skyH;
  const sctx = skyCanvas.getContext('2d')!;
  sctx.fillStyle = '#0b111d';
  sctx.fillRect(0, 0, skyW, skyH);

  const emCanvas = document.createElement('canvas');
  emCanvas.width = skyW;
  emCanvas.height = skyH;
  const ectx = emCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, skyW, skyH);

  const cols = 16;
  const rows = 32;
  const cellW = skyW / cols;
  const cellH = skyH / rows;
  const warmPalette = ['#ffe4b5', '#ffd08a', '#fff0d4', '#a8d5ff', '#7ec8ff', '#fbbf24'];

  for (let r = 0; r < rows; r++) {
    sctx.fillStyle = '#131d30';
    sctx.fillRect(0, r * cellH, skyW, 3);
    const isBandFloor = r % 9 === 0;
    const floorLitProb = isBandFloor ? 0.65 : 0.16 + (r % 4 === 0 ? 0.25 : 0.08);
    for (let c = 0; c < cols; c++) {
      if (rng() < floorLitProb) {
        const col = warmPalette[Math.floor(rng() * warmPalette.length)];
        const alpha = isBandFloor ? 0.72 : 0.42 + rng() * 0.5;
        sctx.fillStyle = col;
        sctx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 8);
        ectx.globalAlpha = alpha;
        ectx.fillStyle = col;
        ectx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 8);
        ectx.globalAlpha = 1;
      } else {
        sctx.fillStyle = '#090e19';
        sctx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 8);
      }
    }
  }

  // 6. Highway Gantry Sign Textures
  const signConfigs = [
    { top: 'BAYSHORE ROUTE', sub: 'PORT LOOP · 8 KM', arrow: '↓   ↓   ↓   ↘', bg: '#0c4a38', badge: 'E1' },
    { top: 'CENTRAL EXPRESS', sub: 'HARBOR BRIDGE · 3 KM', arrow: '↓   ↓   ↓   ↓', bg: '#0c4a38', badge: 'C1' },
    { top: 'AIRPORT SOUTH', sub: 'EXPRESS LANE · OPEN', arrow: '↓   ↓   ↘   ↘', bg: '#103f5c', badge: 'A4' },
  ];
  const gantrySignMaps = signConfigs.map((cfg) => {
    const sc = document.createElement('canvas');
    sc.width = 1024;
    sc.height = 256;
    const g = sc.getContext('2d')!;
    g.fillStyle = cfg.bg;
    g.fillRect(0, 0, 1024, 256);

    g.strokeStyle = '#f1f5f9';
    g.lineWidth = 10;
    g.strokeRect(14, 14, 996, 228);

    // Route shield emblem
    g.fillStyle = '#f59e0b';
    g.fillRect(46, 52, 118, 90);
    g.fillStyle = '#090d16';
    g.font = '700 50px "Oxanium", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(cfg.badge, 105, 98);

    g.fillStyle = '#f8fafc';
    g.font = '700 62px "Plus Jakarta Sans", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(cfg.top, 558, 86);

    g.fillStyle = '#fde68a';
    g.font = '600 34px "Oxanium", system-ui, sans-serif';
    g.fillText(cfg.sub, 558, 152);

    g.fillStyle = '#e2e8f0';
    g.font = '700 40px system-ui, sans-serif';
    g.fillText(cfg.arrow, 512, 206);

    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  });

  // 7. Soft Radial Contact Shadow Map
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(128, 128, 10, 128, 128, 122);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.92)');
  shGrad.addColorStop(0.56, 'rgba(0,0,0,0.48)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Wide Xenon Headlight Ground Beam Cone
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 256;
  beamCanvas.height = 512;
  const bmCtx = beamCanvas.getContext('2d')!;
  const bmGrad = bmCtx.createLinearGradient(0, 512, 0, 0);
  bmGrad.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
  bmGrad.addColorStop(0.32, 'rgba(186, 230, 253, 0.28)');
  bmGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
  bmCtx.fillStyle = bmGrad;
  bmCtx.beginPath();
  bmCtx.moveTo(92, 512);
  bmCtx.lineTo(164, 512);
  bmCtx.lineTo(254, 0);
  bmCtx.lineTo(2, 0);
  bmCtx.closePath();
  bmCtx.fill();
  const headlightConeMap = new THREE.CanvasTexture(beamCanvas);
  headlightConeMap.colorSpace = THREE.SRGBColorSpace;

  // 9. Concrete jersey barrier texture
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 256;
  concCanvas.height = 256;
  const cctx = concCanvas.getContext('2d')!;
  cctx.fillStyle = '#363f4e';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const shade = 44 + Math.floor(rng() * 34);
    cctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    cctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  cctx.fillStyle = 'rgba(0,0,0,0.28)';
  cctx.fillRect(0, 0, 6, 256);
  cctx.fillRect(128, 0, 4, 256);
  // Subtle amber reflective chevron stripe along top lip of concrete barrier
  cctx.fillStyle = 'rgba(245, 158, 11, 0.52)';
  for (let x = 14; x < 256; x += 64) {
    cctx.fillRect(x, 22, 22, 8);
  }

  const asphaltMap = finalizeTexture(new THREE.CanvasTexture(albedoCanvas), true, maxAnisotropy, 1, 2);
  const asphaltRoughness = finalizeTexture(new THREE.CanvasTexture(roughCanvas), false, maxAnisotropy, 1, 2);
  const asphaltBump = finalizeTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAnisotropy, 2, 4);
  const carbonMap = finalizeTexture(new THREE.CanvasTexture(cfCanvas), true, maxAnisotropy, 5, 5);
  const skylineMap = finalizeTexture(new THREE.CanvasTexture(skyCanvas), true, maxAnisotropy, 1, 1);
  const skylineEmissive = finalizeTexture(new THREE.CanvasTexture(emCanvas), true, maxAnisotropy, 1, 1);
  const concreteMap = finalizeTexture(new THREE.CanvasTexture(concCanvas), true, maxAnisotropy, 4, 1);

  return {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    carbonMap,
    skylineMap,
    skylineEmissive,
    gantrySignMaps,
    contactShadowMap,
    headlightConeMap,
    concreteMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughness.dispose();
      asphaltBump.dispose();
      carbonMap.dispose();
      skylineMap.dispose();
      skylineEmissive.dispose();
      gantrySignMaps.forEach((t) => t.dispose());
      contactShadowMap.dispose();
      headlightConeMap.dispose();
      concreteMap.dispose();
    },
  };
}
