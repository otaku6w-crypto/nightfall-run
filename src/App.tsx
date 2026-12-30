import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  Eye,
  Flame,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HighwayEngine } from './game/engine';
import {
  CAR_FINISHES,
  type CameraMode,
  type HudSnapshot,
  type RainMode,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  speedKmh: 168,
  rpmRatio: 0.62,
  gear: 4,
  distanceKm: 0,
  score: 0,
  nearMisses: 0,
  combo: 0,
  boostCharge: 1,
  isBoosting: false,
  isBraking: false,
  isScraping: false,
  nearMissFlash: 0,
  lastNearMissBonus: 0,
  isNewBest: false,
  newRecordFlash: 0,
  topSpeedKmh: 0,
  records: { distanceKm: 0, topSpeedKmh: 0, nearMisses: 0, bestScore: 0 },
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase Cam',
  cockpit: 'Cockpit',
  hood: 'Hood Cam',
};

const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'hood'];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HighwayEngine | null>(null);
  const dragStartXRef = useRef<number | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [finishId, setFinishId] = useState<string>(CAR_FINISHES[0].id);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [rainMode, setRainMode] = useState<RainMode>('storm');
  const [muted, setMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [showNearMiss, setShowNearMiss] = useState(false);
  const [showNewRecord, setShowNewRecord] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeSteerBtn, setActiveSteerBtn] = useState<-1 | 0 | 1>(0);
  const [activeGas, setActiveGas] = useState(false);

  useEffect(() => {
    const checkTouch = () => {
      const mobile =
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        window.innerWidth < 768;
      setIsTouchDevice(mobile);
      if (mobile) {
        setDockOpen(false);
      }
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new HighwayEngine(container, {
      onHudUpdate: (snap) => setHud(snap),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.nearMissFlash === 0) return;
    setShowNearMiss(true);
    const id = window.setTimeout(() => setShowNearMiss(false), 1100);
    return () => clearTimeout(id);
  }, [hud.nearMissFlash]);

  useEffect(() => {
    if (hud.newRecordFlash === 0) return;
    setShowNewRecord(true);
    const id = window.setTimeout(() => setShowNewRecord(false), 2400);
    return () => clearTimeout(id);
  }, [hud.newRecordFlash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'KeyC') {
        setCameraMode((prev) => {
          const idx = CAMERA_ORDER.indexOf(prev);
          const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
          engineRef.current?.setCameraMode(next);
          return next;
        });
      } else if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.setMuted(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleStart = () => engineRef.current?.startRun();

  const handlePauseToggle = () => engineRef.current?.togglePause();

  const handleFinishSelect = (id: string) => {
    setFinishId(id);
    engineRef.current?.setCarFinish(id);
  };

  const handleCameraCycle = () => {
    const idx = CAMERA_ORDER.indexOf(cameraMode);
    const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    setCameraMode(next);
    engineRef.current?.setCameraMode(next);
  };

  const handleRainToggle = () => {
    const next: RainMode = rainMode === 'storm' ? 'light' : 'storm';
    setRainMode(next);
    engineRef.current?.setRainMode(next);
  };

  const handleMuteToggle = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleCopyLink = async () => {
    const url = window.location.href;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        ok = true;
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
    }
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleTouchSteerStart = (dir: -1 | 1) => {
    setActiveSteerBtn(dir);
    engineRef.current?.setTouchSteer(dir);
  };

  const handleTouchSteerEnd = () => {
    setActiveSteerBtn(0);
    engineRef.current?.setTouchSteer(0);
  };

  // Optional swipe/drag steering anywhere in upper/middle playfield
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing' || !isTouchDevice) return;
    dragStartXRef.current = e.clientX;
  };
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || hud.phase !== 'playing') return;
    const dx = e.clientX - dragStartXRef.current;
    const norm = Math.max(-1, Math.min(1, dx / 54));
    engineRef.current?.setTouchSteer(norm);
  };
  const handleCanvasPointerUp = () => {
    if (dragStartXRef.current === null) return;
    dragStartXRef.current = null;
    if (activeSteerBtn === 0) engineRef.current?.setTouchSteer(0);
  };

  const rpmPercent = Math.round(Math.min(1, Math.max(0, hud.rpmRatio)) * 100);
  const boostPercent = Math.round(Math.min(1, Math.max(0, hud.boostCharge)) * 100);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080c14] text-slate-100">
      {/* Isolated WebGL canvas mount with touch drag-to-steer support */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
      />

      {/* Dynamic edge speed/feedback vignette (zero backdrop-blur) */}
      <div
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
        style={{
          opacity: hud.isBoosting ? 0.55 : hud.isScraping ? 0.5 : showNearMiss ? 0.35 : 0,
          boxShadow: hud.isScraping
            ? 'inset 0 0 90px rgba(239, 68, 68, 0.7)'
            : hud.isBoosting
            ? 'inset 0 0 110px rgba(56, 189, 248, 0.55)'
            : 'inset 0 0 85px rgba(245, 158, 11, 0.45)',
        }}
      />

      {/* Top/Bottom readable gradient scrims */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-10 h-28"
        style={{
          background:
            'linear-gradient(to bottom, rgba(8,12,20,0.72) 0%, rgba(8,12,20,0.22) 60%, transparent 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28"
        style={{
          background:
            'linear-gradient(to top, rgba(8,12,20,0.7) 0%, rgba(8,12,20,0.18) 65%, transparent 100%)',
        }}
      />

      {/* WebGL context lost fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080c14]/95 px-6 text-center">
          <div className="max-w-sm border border-white/10 bg-[#0d1320] p-6">
            <h2 className="font-display text-xl font-semibold text-white">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-slate-400">
              Your browser reset the 3D viewport. Reload the page to continue driving.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Reload
            </button>
          </div>
        </div>
      )}

      {/* Top HUD Layer */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-5 pt-4 sm:px-7 sm:pt-5">
        {/* Top-Left: Wordmark & Live Score / Distance */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
              Nightfall Run
            </span>
            <button
              type="button"
              onClick={handleMuteToggle}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              title={muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center border border-white/15 bg-[#090d16]/75 text-slate-300 transition-colors hover:border-amber-400 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-amber-400" />}
            </button>
            {hud.phase === 'playing' && (
              <button
                type="button"
                onClick={handlePauseToggle}
                aria-label="Pause Game"
                className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center border border-white/15 bg-[#090d16]/75 text-slate-300 transition-colors hover:border-amber-400 hover:text-white cursor-pointer"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hud.phase === 'playing' || hud.phase === 'paused' ? (
            <div className="flex flex-col gap-0.5 text-xs text-slate-300">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2.5">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-2xl font-semibold leading-none text-white tabular-nums">
                    {hud.score.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">pts</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-semibold text-slate-200 tabular-nums sm:text-sm">
                    {hud.distanceKm.toFixed(2)} km
                  </span>
                  {hud.nearMisses > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-amber-400 tabular-nums">
                        {hud.nearMisses} {hud.nearMisses === 1 ? 'pass' : 'passes'}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                <span className="font-display font-semibold tracking-wider text-amber-400/90">BEST</span>
                <span>{Math.max(hud.records.bestScore, hud.score).toLocaleString()}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{Math.max(hud.records.distanceKm, hud.distanceKm).toFixed(2)} km</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span>Midnight Expressway</span>
              {hud.records.bestScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    <span className="font-display font-semibold text-amber-400/90">BEST</span>{' '}
                    {hud.records.bestScore.toLocaleString()} pts ({hud.records.distanceKm.toFixed(2)} km)
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Speedometer, Gear, RPM & Boost Bars */}
        {(hud.phase === 'playing' || hud.phase === 'paused') && (
          <div className="flex flex-col items-end">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xs font-semibold text-amber-400 tabular-nums">
                G{hud.gear}
              </span>
              <span
                className={`font-display text-4xl font-bold leading-none tabular-nums sm:text-5xl ${
                  hud.isBoosting ? 'text-sky-300' : 'text-white'
                }`}
              >
                {hud.speedKmh}
              </span>
              <span className="text-xs font-medium text-slate-400">km/h</span>
            </div>

            <div className="mt-2 h-1.5 w-36 overflow-hidden bg-white/10 sm:w-44">
              <div
                className="h-full origin-left transition-transform duration-75 ease-out"
                style={{
                  transform: `scaleX(${rpmPercent / 100})`,
                  background:
                    rpmPercent > 82
                      ? 'linear-gradient(to right, #f59e0b, #ef4444)'
                      : 'linear-gradient(to right, #cbd5e1, #f59e0b)',
                }}
              />
            </div>

            <div className="mt-1.5 flex w-36 items-center justify-between gap-2 sm:w-44">
              <span className="text-[11px] font-medium text-slate-400">Nitro</span>
              <div className="h-1.5 flex-1 overflow-hidden bg-white/10">
                <div
                  className="h-full origin-left bg-sky-400 transition-transform duration-75 ease-out"
                  style={{ transform: `scaleX(${boostPercent / 100})` }}
                />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Celebratory Mid-Run NEW RECORD! Callout */}
      {hud.phase === 'playing' && showNewRecord && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 text-center">
          <div
            className="font-display text-lg font-bold tracking-widest text-amber-300 sm:text-xl"
            style={{ textShadow: '0 2px 14px rgba(0,0,0,0.85)' }}
          >
            NEW RECORD!
          </div>
        </div>
      )}

      {/* Near-Miss Combo Callout (x2 up to x5) */}
      {hud.phase === 'playing' && showNearMiss && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-20 -translate-x-1/2 text-center">
          <div
            className="font-display text-base font-bold tracking-wider text-amber-400 sm:text-lg"
            style={{ textShadow: '0 2px 12px rgba(0,0,0,0.85)' }}
          >
            NEAR MISS!{hud.combo > 1 ? ` x${hud.combo}` : ''}
          </div>
          <div className="font-display text-xs font-semibold text-sky-300 tabular-nums">
            +{(hud.lastNearMissBonus || 150 * Math.max(1, hud.combo)).toLocaleString()} pts · +Nitro
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <main className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-20 sm:py-24">
          <div className="flex flex-col items-center text-center">
            <h1
              className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl"
              style={{ textWrap: 'balance', textShadow: '0 4px 26px rgba(0,0,0,0.72)' }}
            >
              Nightfall Run
            </h1>
            <p className="mt-2.5 max-w-md text-sm text-slate-300 sm:text-base">
              Weave through midnight traffic along a rain-soaked elevated expressway.
            </p>
            <button
              type="button"
              onClick={handleStart}
              className="pointer-events-auto mt-6 inline-flex items-center gap-2.5 bg-amber-500 px-8 py-3.5 font-display text-base font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Driving
            </button>
            <p className="mt-3.5 text-xs text-slate-300/90">
              A / D or Arrows · Space Nitro · C Camera (Chase / Cockpit / Hood) · P Pause
            </p>
          </div>
          <div />
        </main>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <main className="fixed inset-0 z-30 flex items-center justify-center bg-[#080c14]/60 px-5">
          <div className="w-full max-w-xs border border-white/12 bg-[#0b101b]/95 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="mt-2 text-xs text-slate-400 tabular-nums">
              {hud.distanceKm.toFixed(2)} km · {hud.score.toLocaleString()} pts
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="flex w-full items-center justify-center gap-2 bg-amber-500 px-5 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="flex w-full items-center justify-center gap-2 border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Run
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Crash / Run Summary Overlay */}
      {hud.phase === 'crashed' && (
        <main className="fixed inset-0 z-30 flex items-center justify-center bg-[#080c14]/68 px-5">
          <div className="w-full max-w-sm border border-white/12 bg-[#0b101b]/96 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-2xl font-bold text-white">Run Ended</h2>
              {hud.isNewBest && (
                <span className="border border-amber-400/70 bg-amber-500/15 px-2.5 py-0.5 font-display text-xs font-bold tracking-wider text-amber-300">
                  NEW RECORD!
                </span>
              )}
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold text-amber-400 tabular-nums">
                  {hud.score.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-slate-400">pts</span>
              </div>
              <div className="text-right tabular-nums">
                <div className="font-display text-[10px] font-semibold tracking-wider text-amber-400/90">
                  BEST
                </div>
                <div className="font-display text-sm font-semibold text-slate-200">
                  {hud.records.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 border-b border-white/10 py-4">
              <div>
                <div className="text-xs text-slate-400">Distance</div>
                <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                  {hud.distanceKm.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  BEST {hud.records.distanceKm.toFixed(2)} km
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Top Speed</div>
                <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                  {hud.topSpeedKmh}
                </div>
                <div className="text-[11px] text-slate-500">km/h</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Near Misses</div>
                <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                  {hud.nearMisses}
                </div>
                <div className="text-[11px] text-slate-500">total</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStart}
              className="mt-5 flex w-full items-center justify-center gap-2 bg-amber-500 px-6 py-3 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Drive Again
            </button>
            <p className="mt-3 text-center text-xs text-slate-500">
              Press Enter or R to restart
            </p>
          </div>
        </main>
      )}

      {/* Upgraded Ergonomic Touch Controls on Mobile / Tablet while Driving */}
      {isTouchDevice && hud.phase === 'playing' && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 flex items-end justify-between px-3 sm:px-6 ${
            dockOpen ? 'bottom-24' : 'bottom-12'
          }`}
        >
          {/* Left Thumb: Steer Left / Right */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={() => handleTouchSteerStart(-1)}
              onPointerUp={handleTouchSteerEnd}
              onPointerLeave={handleTouchSteerEnd}
              onPointerCancel={handleTouchSteerEnd}
              className={`flex h-15 w-14 items-center justify-center border transition-colors ${
                activeSteerBtn === -1
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/20 bg-[#090d16]/82 text-white'
              }`}
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={() => handleTouchSteerStart(1)}
              onPointerUp={handleTouchSteerEnd}
              onPointerLeave={handleTouchSteerEnd}
              onPointerCancel={handleTouchSteerEnd}
              className={`flex h-15 w-14 items-center justify-center border transition-colors ${
                activeSteerBtn === 1
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/20 bg-[#090d16]/82 text-white'
              }`}
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          </div>

          {/* Right Thumb: Brake / Speed (Gas) / Nitro */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              aria-label="Brake"
              onPointerDown={() => engineRef.current?.setTouchBrake(true)}
              onPointerUp={() => engineRef.current?.setTouchBrake(false)}
              onPointerLeave={() => engineRef.current?.setTouchBrake(false)}
              onPointerCancel={() => engineRef.current?.setTouchBrake(false)}
              className={`flex h-15 w-14 flex-col items-center justify-center border text-[11px] font-bold tracking-wide transition-colors ${
                hud.isBraking
                  ? 'border-red-400 bg-red-500 text-white'
                  : 'border-red-400/35 bg-[#090d16]/82 text-red-300'
              }`}
            >
              <span>Brake</span>
            </button>

            <button
              type="button"
              aria-label="Accelerate"
              onPointerDown={() => {
                setActiveGas(true);
                engineRef.current?.setTouchGas(true);
              }}
              onPointerUp={() => {
                setActiveGas(false);
                engineRef.current?.setTouchGas(false);
              }}
              onPointerLeave={() => {
                setActiveGas(false);
                engineRef.current?.setTouchGas(false);
              }}
              onPointerCancel={() => {
                setActiveGas(false);
                engineRef.current?.setTouchGas(false);
              }}
              className={`flex h-16 w-16 flex-col items-center justify-center border text-[11px] font-bold tracking-wide transition-colors ${
                activeGas
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                  : 'border-emerald-400/45 bg-[#090d16]/82 text-emerald-300'
              }`}
            >
              <ChevronUp className="h-5 w-5" />
              <span>Speed</span>
            </button>

            <button
              type="button"
              aria-label="Nitro Boost"
              onPointerDown={() => engineRef.current?.setTouchBoost(true)}
              onPointerUp={() => engineRef.current?.setTouchBoost(false)}
              onPointerLeave={() => engineRef.current?.setTouchBoost(false)}
              onPointerCancel={() => engineRef.current?.setTouchBoost(false)}
              className={`relative flex h-15 w-15 flex-col items-center justify-center overflow-hidden border text-[11px] font-bold tracking-wide transition-colors ${
                hud.isBoosting
                  ? 'border-sky-300 bg-sky-400 text-slate-950'
                  : 'border-sky-400/40 bg-[#090d16]/82 text-sky-200'
              }`}
            >
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-sky-400/28 transition-all duration-75"
                style={{ height: `${boostPercent}%` }}
              />
              <Flame className="relative z-10 h-4 w-4" />
              <span className="relative z-10">Nitro</span>
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (zero side-panel clutter, no backdrop-blur) */}
      <div className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 border border-b-0 border-white/12 bg-[#090d16]/90 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Hide Controls' : 'Controls'}</span>
        </button>

        <div
          className={`flex max-w-[94vw] items-center gap-3.5 overflow-x-auto border border-white/12 bg-[#090d16]/92 px-4 py-2 transition-all duration-200 ${
            dockOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none max-h-0 translate-y-3 overflow-hidden border-transparent py-0 opacity-0'
          }`}
        >
          {/* Paint Finishes */}
          <div className="flex items-center gap-2 shrink-0" role="group" aria-label="Car Paint Finish">
            <span className="text-[11px] font-medium text-slate-400">Paint</span>
            <div className="flex items-center gap-1.5">
              {CAR_FINISHES.map((finish) => {
                const active = finish.id === finishId;
                return (
                  <button
                    key={finish.id}
                    type="button"
                    title={finish.label}
                    aria-label={finish.label}
                    aria-pressed={active}
                    onClick={() => handleFinishSelect(finish.id)}
                    className={`h-5 w-5 border transition-transform cursor-pointer ${
                      active ? 'scale-110 border-amber-400' : 'border-white/25 hover:border-white/60'
                    }`}
                    style={{ backgroundColor: finish.swatch }}
                  />
                );
              })}
            </div>
          </div>

          <span className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

          {/* Camera Cycle: Chase / Cockpit / Hood */}
          <button
            type="button"
            onClick={handleCameraCycle}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 transition-colors hover:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-amber-400" />
            <span>{CAMERA_LABELS[cameraMode]}</span>
          </button>

          <span className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

          {/* Rain Intensity */}
          <button
            type="button"
            onClick={handleRainToggle}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 transition-colors hover:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CloudRain className="h-3.5 w-3.5 text-slate-400" />
            <span>{rainMode === 'storm' ? 'Storm Rain' : 'Light Rain'}</span>
          </button>

          <span className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

          {/* Audio Toggle */}
          <button
            type="button"
            onClick={handleMuteToggle}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 transition-colors hover:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>{muted ? 'Muted' : 'Audio On'}</span>
          </button>

          <span className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

          {/* One-Click Copy Link */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 transition-colors hover:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-slate-400" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
