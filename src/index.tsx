import { useEffect, useState } from "react";
import { callable, definePlugin } from "@decky/api";
import OptiscalerInjectorTab from "./optiscaler/OptiscalerInjectorTab";
import { setForcedLanguage } from "./i18n/i18n";
import {
  ButtonItem,
  DialogButton,
  DropdownItem,
  Focusable,
  PanelSection,
  PanelSectionRow,
  Router,
  SliderField,
  ToggleField,
  staticClasses,
} from "@decky/ui";

interface VkfgrProfile {
  enabled: boolean;
  multiplier: number;
  dynamic_mfg: boolean;
  target_fps: number;
  flow_scale: number;
  sharpness: number;
  motion_sharpness: number;
  ghosting_reduction: number;
  box_guard: number;
  rcas_real_frames: boolean;
  split_screen: boolean;
  hud_protect: number;
  highlight_protect: number;
  depth_guided: boolean;
  low_latency_mode: boolean;
  performance_mode: boolean;
  flow_refine: boolean;
  async_compute: boolean;
  anti_lag?: boolean;
  quality_governor: boolean;
  quality_budget: number;
  pacing_bias: number;
  audio_guard: boolean;
  audio_quantum: number;
  nn_refiner: boolean;
  nn_scale: number;
  capture_data: boolean;
  debug: boolean;
}

interface VkfgrTelemetry {
  active: boolean;
  pid?: number;
  app_id?: string;
  exe?: string;
  gpu?: string;
  width?: number;
  height?: number;
  enabled?: boolean;
  active_multiplier?: number;
  max_multiplier?: number;
  target_fps?: number;
  base_fps?: number;
  output_fps?: number;
  gpu_ms?: number;
  added_latency_ms?: number;
  flow_scale?: number;
  sharpness?: number;
  frames_out?: number;
  audio_guard_active?: boolean;
  audio_quantum_active?: number;
  audio_boosted_threads?: number;
  suspend_grace?: boolean;
  profile_delay_remaining?: number;
}

interface BackendState {
  layer_installed: boolean;
  capture_mode: "auto" | "manual";
  language?: "es" | "en";
  app_id: string;
  has_game_profile: boolean;
  profile: VkfgrProfile;
  global_profile: VkfgrProfile;
  telemetry: VkfgrTelemetry;
}

const DEFAULT_PROFILE: VkfgrProfile = {
  enabled: true,
  multiplier: 2,
  dynamic_mfg: false,
  target_fps: 120,
  flow_scale: 0.32,
  sharpness: 0.0,
  motion_sharpness: 0.0,
  ghosting_reduction: 0.0,
  box_guard: 0.0,
  rcas_real_frames: false,
  split_screen: false,
  hud_protect: 1.0,
  highlight_protect: 1.0,
  depth_guided: true,
  low_latency_mode: false,
  performance_mode: false,
  flow_refine: true,
  async_compute: false,
  anti_lag: true,
  quality_governor: true,
  quality_budget: 0.33,
  pacing_bias: 0.0,
  audio_guard: true,
  audio_quantum: 2048,
  nn_refiner: false,
  nn_scale: 4,
  capture_data: false,
  debug: false,
};

const AUDIO_QUANTUMS = [512, 1024, 2048, 4096] as const;

function quantumToSliderIndex(q: number): number {
  if (q <= 512) return 0;
  if (q <= 1024) return 1;
  if (q <= 2048) return 2;
  return 3;
}

const getStateRpc = callable<[app_id: string], BackendState>("get_state");
const getTelemetryRpc = callable<[], VkfgrTelemetry>("get_telemetry");
const updateProfileRpc = callable<
  [app_id: string, use_game_profile: boolean, patch: Partial<VkfgrProfile>],
  { ok: boolean; has_game_profile: boolean; profile: VkfgrProfile }
>("update_profile");
const toggleGameProfileRpc = callable<
  [app_id: string, enable_custom: boolean],
  { ok: boolean; has_game_profile: boolean; profile: VkfgrProfile }
>("toggle_game_profile");
const setCaptureModeRpc = callable<
  [mode: string],
  { ok: boolean; capture_mode: "auto" | "manual" }
>("set_capture_mode");
const setLanguageRpc = callable<
  [language: string],
  { ok: boolean; language: "es" | "en" }
>("set_language");
const reinstallLayerRpc = callable<[], { ok: boolean; layer_installed: boolean }>(
  "reinstall_layer"
);
const uninstallLayerRpc = callable<[], { ok: boolean; layer_installed: boolean }>(
  "uninstall_layer"
);
const triggerArtifactDiagRpc = callable<
  [count: number, interval_ms: number],
  { ok: boolean; samples_requested: number; interval_ms: number; diag_dir: string }
>("trigger_artifact_diag");
const getDiagStatusRpc = callable<
  [],
  { armed: boolean; done: boolean; samples: number; total_samples: number; session_dir: string }
>("get_diag_status");

function detectRunningApp(): { appId: string; appName: string } {
  try {
    const running = Router?.MainRunningApp;
    if (running && running.appid) {
      return {
        appId: String(running.appid),
        appName: running.display_name || `App ${running.appid}`,
      };
    }
  } catch {
    // Ignore outside Gaming Mode
  }
  return { appId: "", appName: "" };
}

function VkfgrIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function VkfgrPanel() {
  const [activeTab, setActiveTab] = useState<"main" | "advanced" | "optiscaler">("main");
  const [{ appId, appName }, setRunningApp] = useState(detectRunningApp);
  const [layerInstalled, setLayerInstalled] = useState<boolean>(true);
  const [captureMode, setCaptureMode] = useState<"auto" | "manual">("auto");
  const [language, setLanguage] = useState<"es" | "en">("es");
  const [hasGameProfile, setHasGameProfile] = useState<boolean>(false);
  const [profile, setProfile] = useState<VkfgrProfile>(DEFAULT_PROFILE);
  const [telemetry, setTelemetry] = useState<VkfgrTelemetry>({ active: false });
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [diagStatus, setDiagStatus] = useState<string>("");

  const effectiveAppId = appId || (telemetry.active && telemetry.app_id ? telemetry.app_id : "");
  const effectiveAppName =
    appName ||
    (telemetry.active && telemetry.exe
      ? telemetry.exe
      : effectiveAppId
      ? `App ${effectiveAppId}`
      : "");

  useEffect(() => {
    const detected = detectRunningApp();
    setRunningApp(detected);
    const queryAppId = detected.appId || effectiveAppId;

    getStateRpc(queryAppId).then((res) => {
      if (res) {
        setLayerInstalled(res.layer_installed);
        setCaptureMode(res.capture_mode);
        const lang = res.language === "en" ? "en" : "es";
        setLanguage(lang);
        setForcedLanguage(lang);
        setHasGameProfile(res.has_game_profile);
        setProfile(res.profile);
        setTelemetry(res.telemetry || { active: false });
      }
    });

    const interval = setInterval(() => {
      const cur = detectRunningApp();
      setRunningApp((prev) => (prev.appId !== cur.appId ? cur : prev));
      getTelemetryRpc().then((t) => {
        if (t) setTelemetry(t);
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [effectiveAppId]);

  const applyPatch = async (patch: Partial<VkfgrProfile>) => {
    const optimistic = { ...profile, ...patch };
    setProfile(optimistic);
    const res = await updateProfileRpc(effectiveAppId, hasGameProfile, patch);
    if (res?.ok) {
      setProfile(res.profile);
      setHasGameProfile(res.has_game_profile);
    }
  };

  const handleToggleGameProfile = async (enableCustom: boolean) => {
    if (!effectiveAppId) return;
    setHasGameProfile(enableCustom);
    const res = await toggleGameProfileRpc(effectiveAppId, enableCustom);
    if (res?.ok) {
      setHasGameProfile(res.has_game_profile);
      setProfile(res.profile);
    }
  };

  const en = language === "en";

  const handleLanguageChange = async (nextLang: "es" | "en") => {
    setLanguage(nextLang);
    setForcedLanguage(nextLang);
    const res = await setLanguageRpc(nextLang);
    if (res?.ok) {
      setLanguage(res.language);
      setForcedLanguage(res.language);
    }
  };

  const handleCaptureModeToggle = async (autoCapture: boolean) => {
    const nextMode = autoCapture ? "auto" : "manual";
    setCaptureMode(nextMode);
    const res = await setCaptureModeRpc(nextMode);
    if (res?.ok) {
      setCaptureMode(res.capture_mode);
      setStatusMsg(
        res.capture_mode === "auto"
          ? en
            ? "Global automatic capture enabled"
            : "Captura automática global activada"
          : en
          ? "Manual mode: use ~/vkfgr %command%"
          : "Modo manual: usa ~/vkfgr %command%"
      );
    }
  };

  const handleReinstall = async () => {
    const res = await reinstallLayerRpc();
    setLayerInstalled(Boolean(res?.layer_installed));
    setStatusMsg(
      res?.ok
        ? en
          ? "Vulkan layer updated successfully"
          : "Capa Vulkan actualizada correctamente"
        : en
        ? "Error installing layer"
        : "Error al instalar capa"
    );
  };

  const handleUninstall = async () => {
    const res = await uninstallLayerRpc();
    setLayerInstalled(Boolean(res?.layer_installed));
    setStatusMsg(
      res?.ok
        ? en
          ? "Vulkan layer uninstalled from system"
          : "Capa Vulkan desinstalada del sistema"
        : en
        ? "Error uninstalling layer"
        : "Error al desinstalar"
    );
  };

  const handleCaptureArtifactBurst = async () => {
    setDiagStatus(
      en
        ? "Arming 10s capture (20 samples @ 0.5s)... Return to game!"
        : "Activando captura de 10s (20 muestras)... ¡Vuelve al juego!"
    );
    const res = await triggerArtifactDiagRpc(20, 500);
    if (!res?.ok) {
      setDiagStatus(en ? "Failed to arm diagnostic capture" : "Error al activar captura");
      return;
    }
    let ticks = 0;
    const poll = setInterval(async () => {
      ticks += 1;
      const st = await getDiagStatusRpc();
      if (st?.done) {
        clearInterval(poll);
        setDiagStatus(
          en
            ? `Done! ${st.samples} samples saved in ${st.session_dir}`
            : `¡Listo! ${st.samples} muestras en ${st.session_dir}`
        );
      } else if (st?.armed) {
        setDiagStatus(
          en
            ? "Waiting for active game (FG >= 2x)..."
            : "Esperando juego activo (FG >= 2x)..."
        );
      } else if ((st?.samples ?? 0) > 0) {
        setDiagStatus(
          en
            ? `Capturing ${st.samples}/${st.total_samples || 20} samples...`
            : `Capturando ${st.samples}/${st.total_samples || 20} muestras...`
        );
      }
      if (ticks >= 25) {
        clearInterval(poll);
      }
    }, 1000);
  };

  const isGenerating =
    telemetry.active && telemetry.enabled && (telemetry.active_multiplier ?? 1) >= 2;

  const curQuantum = profile.audio_quantum ?? 2048;

  return (
    <div>
      <style>{`
        .vkfgr-tab-btn,
        .vkfgr-tab-btn:hover,
        .vkfgr-tab-btn:focus,
        .vkfgr-tab-btn.gpfocus,
        .vkfgr-tab-btn.gpfocuswithin {
          color: #ffffff !important;
        }
      `}</style>
      {/* Segmented Tab Bar: Principal | Ajustes Avanzados */}
      <PanelSection>
        <PanelSectionRow>
          <Focusable
            flow-children="horizontal"
            style={{
              display: "flex",
              gap: "6px",
              width: "100%",
              padding: "2px 0",
            }}
          >
            <DialogButton
              className="vkfgr-tab-btn"
              onClick={() => setActiveTab("main")}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "8px 10px",
                fontSize: "12px",
                fontWeight: activeTab === "main" ? 700 : 500,
                color: "#ffffff",
                background:
                  activeTab === "main"
                    ? "color-mix(in srgb, var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff)) 38%, transparent)"
                    : "rgba(255, 255, 255, 0.08)",
                border:
                  activeTab === "main"
                    ? "1px solid var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff))"
                    : "1px solid rgba(255, 255, 255, 0.12)",
              }}
            >
              {en ? "Main" : "Principal"}
            </DialogButton>
            <DialogButton
              className="vkfgr-tab-btn"
              onClick={() => setActiveTab("advanced")}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "8px 10px",
                fontSize: "12px",
                fontWeight: activeTab === "advanced" ? 700 : 500,
                color: "#ffffff",
                background:
                  activeTab === "advanced"
                    ? "color-mix(in srgb, var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff)) 38%, transparent)"
                    : "rgba(255, 255, 255, 0.08)",
                border:
                  activeTab === "advanced"
                    ? "1px solid var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff))"
                    : "1px solid rgba(255, 255, 255, 0.12)",
              }}
            >
              {en ? "Advanced Settings" : "Ajustes Avanzados"}
            </DialogButton>
            <DialogButton
              className="vkfgr-tab-btn"
              onClick={() => setActiveTab("optiscaler")}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "8px 10px",
                fontSize: "12px",
                fontWeight: activeTab === "optiscaler" ? 700 : 500,
                color: "#ffffff",
                background:
                  activeTab === "optiscaler"
                    ? "color-mix(in srgb, var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff)) 38%, transparent)"
                    : "rgba(255, 255, 255, 0.08)",
                border:
                  activeTab === "optiscaler"
                    ? "1px solid var(--gpSystemAccent, var(--gpColor-Blue, #1a9fff))"
                    : "1px solid rgba(255, 255, 255, 0.12)",
              }}
            >
              Optiscaler Injector
            </DialogButton>
          </Focusable>
        </PanelSectionRow>
      </PanelSection>

      {activeTab === "main" ? (
        <>
          {/* Live Vulkan Status + 3 Core Settings + Layer Install/Uninstall */}
          <PanelSection title={en ? "Main Control" : "Control Principal"}>
            <PanelSectionRow>
              <div
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: isGenerating
                    ? "rgba(22, 163, 74, 0.18)"
                    : telemetry.active
                    ? "rgba(234, 179, 8, 0.16)"
                    : "rgba(255, 255, 255, 0.06)",
                  border: isGenerating
                    ? "1px solid rgba(34, 197, 94, 0.45)"
                    : telemetry.active
                    ? "1px solid rgba(234, 179, 8, 0.4)"
                    : "1px solid rgba(255, 255, 255, 0.12)",
                  fontSize: "12px",
                  lineHeight: "1.45",
                }}
              >
                {telemetry.active ? (
                  <>
                    <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "4px" }}>
                      {isGenerating
                        ? en
                          ? "🟢 Generating Frames"
                          : "🟢 Generando Fotogramas"
                        : telemetry.suspend_grace
                        ? en
                          ? "🟡 Resuming from Suspend (1x)"
                          : "🟡 Reanudando desde Suspensión (1x)"
                        : telemetry.profile_delay_remaining && telemetry.profile_delay_remaining > 0
                        ? en
                          ? `⏳ Activating profile in ${Math.ceil(telemetry.profile_delay_remaining)}s...`
                          : `⏳ Activando perfil en ${Math.ceil(telemetry.profile_delay_remaining)}s...`
                        : en
                        ? "🟡 Captured (Passthrough 1x)"
                        : "🟡 Capturado (Passthrough 1x)"}
                    </div>
                    <div style={{ opacity: 0.9 }}>
                      <b>{en ? "Process:" : "Proceso:"}</b> {telemetry.exe} ({telemetry.width}×{telemetry.height})
                    </div>
                    <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "4px" }}>
                      {telemetry.base_fps?.toFixed(1)} FPS → {telemetry.output_fps?.toFixed(1)} FPS (
                      {telemetry.active_multiplier}x)
                    </div>
                    <div style={{ opacity: 0.8, marginTop: "2px" }}>
                      GPU FG: <b>{telemetry.gpu_ms?.toFixed(2)} ms</b>
                      {telemetry.added_latency_ms != null && telemetry.added_latency_ms > 0.05 ? (
                        <>
                          {" "}
                          | {en ? "Latency" : "Latencia"} +<b>{telemetry.added_latency_ms.toFixed(1)} ms</b>
                        </>
                      ) : null}
                      {telemetry.audio_guard_active ? (
                        <>
                          {" "}
                          | Audio: <b>{telemetry.audio_quantum_active}</b>
                        </>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {en ? "⚪ Waiting for Vulkan game" : "⚪ En espera de juego Vulkan"}
                    </div>
                    <div style={{ opacity: 0.75, marginTop: "2px" }}>
                      {layerInstalled
                        ? captureMode === "auto"
                          ? en
                            ? "Launch any game (Steam, Proton, or Unifideck) to activate."
                            : "Abre cualquier juego (Steam, Proton o Unifideck) para activar."
                          : en
                          ? "Manual mode active: use ~/vkfgr %command% in Steam."
                          : "Modo manual activo: usa ~/vkfgr %command% en Steam."
                        : en
                        ? "Vulkan layer uninstalled. Click Reinstall / Update Layer below."
                        : "Capa Vulkan desinstalada. Pulsa Reinstalar / Actualizar Capa abajo."}
                    </div>
                  </div>
                )}
              </div>
            </PanelSectionRow>

            {/* Perfil por juego (visible directamente en Control Principal) */}
            {effectiveAppId ? (
              <PanelSectionRow>
                <ToggleField
                  label={en ? `Per-game profile: ${effectiveAppName}` : `Perfil propio: ${effectiveAppName}`}
                  description={
                    hasGameProfile
                      ? en
                        ? `AppID ${effectiveAppId} (Saves state & settings; activates 5s after launch)`
                        : `AppID ${effectiveAppId} (Guarda estado y ajustes; activa a los 5s al iniciar)`
                      : en
                      ? `AppID ${effectiveAppId} (Using Global profile)`
                      : `AppID ${effectiveAppId} (Usando perfil Global)`
                  }
                  checked={hasGameProfile}
                  onChange={handleToggleGameProfile}
                />
              </PanelSectionRow>
            ) : null}

            {/* 1. Activar VKFGR */}
            <PanelSectionRow>
              <ToggleField
                label={en ? "Enable VKFGR" : "Activar VKFGR"}
                description={
                  hasGameProfile && effectiveAppId
                    ? en
                      ? "Saved to this game's profile (applied live)"
                      : "Guardado en el perfil de este juego (en caliente)"
                    : en
                    ? "Applied live without restarting the game"
                    : "Se aplica en caliente sin reiniciar la partida"
                }
                checked={profile.enabled}
                onChange={(val) => applyPatch({ enabled: val })}
              />
            </PanelSectionRow>

            {/* 2. Multiplicador */}
            <PanelSectionRow>
              <SliderField
                label={
                  profile.dynamic_mfg
                    ? en
                      ? `Max Multiplier: ${profile.multiplier}x`
                      : `Multiplicador Máximo: ${profile.multiplier}x`
                    : en
                    ? `Multiplier: ${profile.multiplier}x`
                    : `Multiplicador: ${profile.multiplier}x`
                }
                value={profile.multiplier}
                min={2}
                max={6}
                step={1}
                notchCount={5}
                notchLabels={[
                  { notchIndex: 0, label: "2x", value: 2 },
                  { notchIndex: 1, label: "3x", value: 3 },
                  { notchIndex: 2, label: "4x", value: 4 },
                  { notchIndex: 3, label: "5x", value: 5 },
                  { notchIndex: 4, label: "6x", value: 6 },
                ]}
                onChange={(val) => applyPatch({ multiplier: val })}
              />
            </PanelSectionRow>

            {/* 3. Dynamic MFG */}
            <PanelSectionRow>
              <ToggleField
                label="Dynamic MFG"
                description={
                  en
                    ? `Auto-adjust 1x–${profile.multiplier}x (Target: ${profile.target_fps} FPS in Advanced)`
                    : `Ajuste automático 1x–${profile.multiplier}x (Objetivo: ${profile.target_fps} FPS en Avanzados)`
                }
                checked={profile.dynamic_mfg}
                onChange={(val) => applyPatch({ dynamic_mfg: val })}
              />
            </PanelSectionRow>

            {/* Reinstalar / Actualizar Capa */}
            <PanelSectionRow>
              <ButtonItem layout="below" onClick={handleReinstall}>
                {layerInstalled
                  ? en
                    ? "Update / Reinstall Layer"
                    : "Actualizar / Reinstalar Capa"
                  : en
                  ? "Install / Re-enable Layer"
                  : "Instalar / Reactivar Capa"}
              </ButtonItem>
            </PanelSectionRow>

            {/* Desinstalar Capa */}
            <PanelSectionRow>
              <ButtonItem layout="below" disabled={!layerInstalled} onClick={handleUninstall}>
                {en ? "Uninstall Layer" : "Desinstalar Capa"}
              </ButtonItem>
            </PanelSectionRow>

            {statusMsg ? (
              <PanelSectionRow>
                <div style={{ fontSize: "11px", opacity: 0.8 }}>{statusMsg}</div>
              </PanelSectionRow>
            ) : null}
          </PanelSection>
        </>
      ) : activeTab === "optiscaler" ? (
        <OptiscalerInjectorTab />
      ) : (
        <>
          {/* AJUSTES AVANZADOS TAB */}
          <PanelSection title={en ? "Pacing & Target FPS" : "Pacing y FPS Objetivo"}>
            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Target FPS (Dynamic MFG): ${profile.target_fps} FPS`
                    : `FPS Objetivo (Dynamic MFG): ${profile.target_fps} FPS`
                }
                description={
                  en
                    ? "Drops to 1x if the game already reaches this framerate on its own"
                    : "Baja a 1x si el juego ya alcanza esta cifra por sí solo"
                }
                value={profile.target_fps}
                min={60}
                max={240}
                step={12}
                onChange={(val) => applyPatch({ target_fps: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={
                  en
                    ? "Built-in Anti-Lag (Render-Ahead Limiter)"
                    : "Anti-Lag Integrado (Limitador Render-Ahead)"
                }
                description={
                  en
                    ? "Prevents queued frame buildup and syncs with real VBlank (<5 µs wakeup)"
                    : "Evita cola de frames atrasados y sincroniza con el VBlank real (<5 µs wakeup)"
                }
                checked={profile.anti_lag ?? true}
                onChange={(val) => applyPatch({ anti_lag: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Pacing Bias (Latency): ${Math.round((profile.pacing_bias ?? 0) * 100)}%`
                    : `Sesgo de Pacing (Latencia): ${Math.round((profile.pacing_bias ?? 0) * 100)}%`
                }
                description={
                  en
                    ? "Presents generated frames earlier to reduce perceived latency"
                    : "Anticipa los frames generados para reducir latencia percibida"
                }
                value={Math.round((profile.pacing_bias ?? 0) * 100)}
                min={0}
                max={100}
                step={10}
                onChange={(val) => applyPatch({ pacing_bias: val / 100 })}
              />
            </PanelSectionRow>
          </PanelSection>

          <PanelSection title={en ? "Audio Stabilizer v2 (No Launch Options)" : "Estabilizador de Audio v2 (Sin Comandos)"}>
            <PanelSectionRow>
              <ToggleField
                label={en ? "Audio Stabilizer (Anti-Crackling)" : "Estabilizador de Audio (Anti-Cortes)"}
                description={
                  en
                    ? "Forces PipeWire quantum + Proton rule + CPU priority for audio threads + jitter filter"
                    : "Fuerza quantum PipeWire + regla Proton desde 0ms + prioridad CPU a hilos de audio + filtro de jitter"
                }
                checked={profile.audio_guard ?? true}
                onChange={(val) => applyPatch({ audio_guard: val })}
              />
            </PanelSectionRow>

            {(profile.audio_guard ?? true) ? (
              <PanelSectionRow>
                <SliderField
                  label={
                    en
                      ? `Audio Buffer: ${curQuantum} (~${Math.round((curQuantum / 48000) * 1000)} ms)`
                      : `Colchón de Audio: ${curQuantum} (~${Math.round((curQuantum / 48000) * 1000)} ms)`
                  }
                  description={
                    en
                      ? "Use 2048 or 4096 if the game stutters heavily during scene loads"
                      : "Usa 2048 o 4096 si el juego da tirones fuertes de carga de escenario"
                  }
                  value={quantumToSliderIndex(curQuantum)}
                  min={0}
                  max={3}
                  step={1}
                  notchCount={4}
                  notchLabels={[
                    { notchIndex: 0, label: "512", value: 0 },
                    { notchIndex: 1, label: "1024", value: 1 },
                    { notchIndex: 2, label: "2048", value: 2 },
                    { notchIndex: 3, label: "4096", value: 3 },
                  ]}
                  onChange={(idx) => {
                    applyPatch({ audio_quantum: AUDIO_QUANTUMS[idx] ?? 2048 });
                  }}
                />
              </PanelSectionRow>
            ) : null}
          </PanelSection>

          <PanelSection title={en ? "Quality, 3D Depth & Anti-Flicker" : "Calidad, Profundidad 3D y Anti-Parpadeo"}>
            <PanelSectionRow>
              <ToggleField
                label={en ? "3D Depth Guidance" : "Guía de Profundidad 3D"}
                description={
                  en
                    ? "Resolves silhouettes and occlusions by depth layers without losing sharpness"
                    : "Resuelve siluetas y oclusiones por capas (sin perder nitidez)"
                }
                checked={profile.depth_guided}
                onChange={(val) => applyPatch({ depth_guided: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Action / Soulslike Mode (Low Latency)" : "Modo Acción / Soulslike (Baja Latencia)"}
                description={
                  en
                    ? "Releases the real frame earlier (ideal for fast-paced action)"
                    : "Libera el frame real antes (ideal para acción rápida)"
                }
                checked={profile.low_latency_mode}
                onChange={(val) => applyPatch({ low_latency_mode: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Highlight & Snow Anti-Flicker: ${Math.round((profile.highlight_protect ?? 1.0) * 100)}%`
                    : `Anti-Parpadeo Luces y Nieve: ${Math.round((profile.highlight_protect ?? 1.0) * 100)}%`
                }
                description={
                  en
                    ? "Protects bright highlights, snow, and intense lights"
                    : "Protege brillos, nieve y luces intensas"
                }
                value={Math.round((profile.highlight_protect ?? 1.0) * 100)}
                min={0}
                max={100}
                step={10}
                onChange={(val) => applyPatch({ highlight_protect: val / 100 })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `RCAS Sharpness: ${Math.round(profile.sharpness * 100)}%`
                    : `Nitidez RCAS: ${Math.round(profile.sharpness * 100)}%`
                }
                description="FidelityFX Contrast Adaptive Sharpening"
                value={Math.round(profile.sharpness * 100)}
                min={0}
                max={100}
                step={5}
                onChange={(val) =>
                  applyPatch(
                    val === 0
                      ? { sharpness: 0, motion_sharpness: 0 }
                      : { sharpness: val / 100 }
                  )
                }
              />
            </PanelSectionRow>

            {profile.sharpness > 0.001 ? (
              <>
                <PanelSectionRow>
                  <SliderField
                    label={
                      en
                        ? `Motion Sharpening Boost: ${Math.round(profile.motion_sharpness * 100)}%`
                        : `Refuerzo en Movimiento: ${Math.round(profile.motion_sharpness * 100)}%`
                    }
                    description={
                      en
                        ? "Compensates for subpixel softening on fast-moving objects"
                        : "Compensa el suavizado subpíxel en objetos rápidos"
                    }
                    value={Math.round(profile.motion_sharpness * 100)}
                    min={0}
                    max={60}
                    step={5}
                    onChange={(val) => applyPatch({ motion_sharpness: val / 100 })}
                  />
                </PanelSectionRow>
                <PanelSectionRow>
                  <ToggleField
                    label={en ? "Apply Sharpness to Real Frames Too" : "Nitidez también en frames reales"}
                    description={
                      en
                        ? "Applies the same RCAS pass to both real and generated frames"
                        : "Aplica el mismo RCAS a frames reales y generados"
                    }
                    checked={profile.rcas_real_frames}
                    onChange={(val) => applyPatch({ rcas_real_frames: val })}
                  />
                </PanelSectionRow>
              </>
            ) : null}

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Ghosting Reduction: ${Math.round((profile.ghosting_reduction ?? 0) * 100)}%`
                    : `Reducción de Ghosting: ${Math.round((profile.ghosting_reduction ?? 0) * 100)}%`
                }
                description={
                  en
                    ? "Suppresses residual double-image artifacts during fast motion"
                    : "Freno de doble imagen residual en movimiento rápido"
                }
                value={Math.round((profile.ghosting_reduction ?? 0) * 100)}
                min={0}
                max={100}
                step={10}
                onChange={(val) => applyPatch({ ghosting_reduction: val / 100 })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Color Guardrail: ${Math.round((profile.box_guard ?? 0) * 100)}%`
                    : `Guardarraíl de Color: ${Math.round((profile.box_guard ?? 0) * 100)}%`
                }
                description={
                  en
                    ? "Detects ghost pixels and falls back to safe warp (more GPU)"
                    : "Detecta píxeles fantasma y usa el warp seguro (más GPU)"
                }
                value={Math.round((profile.box_guard ?? 0) * 100)}
                min={0}
                max={100}
                step={10}
                onChange={(val) => applyPatch({ box_guard: val / 100 })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `HUD Protection: ${Math.round(profile.hud_protect * 100)}%`
                    : `Protección de Interfaz (HUD): ${Math.round(profile.hud_protect * 100)}%`
                }
                description={
                  en
                    ? "Protects crosshairs, text, and health bars from distortion"
                    : "Protege miras, textos y barras de vida de deformaciones"
                }
                value={Math.round(profile.hud_protect * 100)}
                min={0}
                max={100}
                step={10}
                onChange={(val) => applyPatch({ hud_protect: val / 100 })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <SliderField
                label={
                  en
                    ? `Flow Scale: ${Math.round(profile.flow_scale * 100)}%`
                    : `Escala de Flujo (Flow Scale): ${Math.round(profile.flow_scale * 100)}%`
                }
                description={
                  en
                    ? "30-35% is ideal on handhelds (applies on game launch)"
                    : "30-35% es ideal en portátiles (aplica al abrir el juego)"
                }
                value={Math.round(profile.flow_scale * 100)}
                min={25}
                max={75}
                step={5}
                onChange={(val) => applyPatch({ flow_scale: val / 100 })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Ultra Performance Mode" : "Modo Rendimiento Ultra"}
                description={
                  en
                    ? "Reduces search radius to save battery and GPU"
                    : "Reduce el radio de búsqueda para ahorrar batería y GPU"
                }
                checked={profile.performance_mode}
                onChange={(val) => applyPatch({ performance_mode: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Automatic Quality Governor" : "Governor de Calidad Automático"}
                description={
                  en
                    ? "Lowers optical flow quality if GPU exceeds its budget"
                    : "Reduce calidad del flow si el GPU se pasa del presupuesto"
                }
                checked={profile.quality_governor ?? true}
                onChange={(val) => applyPatch({ quality_governor: val })}
              />
            </PanelSectionRow>

            {(profile.quality_governor ?? true) ? (
              <PanelSectionRow>
                <SliderField
                  label={
                    en
                      ? `Governor GPU Budget: ${Math.round((profile.quality_budget ?? 0.33) * 100)}%`
                      : `Presupuesto GPU del Governor: ${Math.round((profile.quality_budget ?? 0.33) * 100)}%`
                  }
                  description={
                    en
                      ? "Fraction of real frame time allowed for frame generation"
                      : "Fracción del tiempo de frame real que puede consumir la generación"
                  }
                  value={Math.round((profile.quality_budget ?? 0.33) * 100)}
                  min={10}
                  max={60}
                  step={5}
                  onChange={(val) => applyPatch({ quality_budget: val / 100 })}
                />
              </PanelSectionRow>
            ) : null}

            <PanelSectionRow>
              <ToggleField
                label={en ? "Local Flow Refinement" : "Refinamiento Local de Flujo"}
                description={
                  en
                    ? "Second ±1px pass with subpixel refinement on optical flow"
                    : "Segundo pase ±1px con ajuste subpíxel sobre el flow"
                }
                checked={profile.flow_refine ?? false}
                onChange={(val) => applyPatch({ flow_refine: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Neural Refiner (NN)" : "Refinador Neuronal (NN)"}
                description={
                  en
                    ? "Neural network that corrects optical flow artifacts (experimental)"
                    : "Red neuronal que corrige artefactos del flujo (experimental)"
                }
                checked={profile.nn_refiner ?? false}
                onChange={(val) => applyPatch({ nn_refiner: val })}
              />
            </PanelSectionRow>

            {(profile.nn_refiner ?? false) ? (
              <PanelSectionRow>
                <SliderField
                  label={
                    en
                      ? `NN Resolution: 1/${profile.nn_scale ?? 4}`
                      : `Resolución NN: 1/${profile.nn_scale ?? 4}`
                  }
                  description={
                    en
                      ? "Refiner resolution divisor (4 = optimal, 8 = faster)"
                      : "Divisor de resolución del refiner (4 = óptimo, 8 = más rápido)"
                  }
                  value={profile.nn_scale ?? 4}
                  min={2}
                  max={8}
                  step={2}
                  notchCount={4}
                  notchLabels={[
                    { notchIndex: 0, label: "2", value: 2 },
                    { notchIndex: 1, label: "4", value: 4 },
                    { notchIndex: 2, label: "6", value: 6 },
                    { notchIndex: 3, label: "8", value: 8 },
                  ]}
                  onChange={(val) => applyPatch({ nn_scale: val })}
                />
              </PanelSectionRow>
            ) : null}
          </PanelSection>

          <PanelSection title={en ? "Vulkan Capture & Diagnostics" : "Captura Vulkan y Diagnóstico"}>
            <PanelSectionRow>
              <ToggleField
                label={en ? "Automatic Capture (No Launch Options)" : "Captura Automática sin comandos"}
                description={
                  captureMode === "auto"
                    ? en
                      ? "Automatically captures Steam, Proton, and Unifideck games"
                      : "Captura automáticamente juegos de Steam, Proton y Unifideck"
                    : en
                    ? "Only captures games launched with ~/vkfgr %command%"
                    : "Solo captura juegos con ~/vkfgr %command%"
                }
                checked={captureMode === "auto"}
                onChange={handleCaptureModeToggle}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Visual Diagnostic Overlay" : "Overlay Visual de Diagnóstico"}
                description={
                  en
                    ? "AMD pacing bars, blue scene-cut indicator, HSV flow & HUD"
                    : "Barras de pacing AMD, corte de escena azul, flujo HSV y HUD"
                }
                checked={profile.debug}
                onChange={(val) => applyPatch({ debug: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ToggleField
                label={en ? "Generated / Real Split-Screen" : "Comparación Generado / Real"}
                description={
                  en
                    ? "Left half generated frame, right half real frame"
                    : "Mitad izquierda frame generado, mitad derecha frame real"
                }
                checked={profile.split_screen}
                onChange={(val) => applyPatch({ split_screen: val })}
              />
            </PanelSectionRow>

            <PanelSectionRow>
              <ButtonItem
                layout="below"
                onClick={handleCaptureArtifactBurst}
                description={
                  diagStatus ||
                  (en
                    ? "Captures 20 triplets across 10s (prev, curr, generated + flow/HUD) to ~/.config/vkfgr/diag/latest"
                    : "Captura 20 tríos durante 10s (prev, curr, generado + flujo/HUD) en ~/.config/vkfgr/diag/latest")
                }
              >
                {en ? "Capture Artifact Test (10s)" : "Capturar Test de Artefactos (10s)"}
              </ButtonItem>
            </PanelSectionRow>
          </PanelSection>

          <PanelSection title={en ? "Interface" : "Interfaz"}>
            <PanelSectionRow>
              <DropdownItem
                label={en ? "Language" : "Idioma"}
                description={
                  en
                    ? "Choose the plugin interface language (saved automatically)"
                    : "Elige el idioma de la interfaz del plugin (se guarda automáticamente)"
                }
                rgOptions={[
                  { data: "es", label: "Español" },
                  { data: "en", label: "English" },
                ]}
                selectedOption={language}
                onChange={(opt) => handleLanguageChange(opt.data === "en" ? "en" : "es")}
              />
            </PanelSectionRow>
          </PanelSection>
        </>
      )}
    </div>
  );
}

export default definePlugin(() => ({
  name: "VKFGR",
  titleView: <div className={staticClasses.Title}>VKFGR v.0.960</div>,
  content: <VkfgrPanel />,
  icon: <VkfgrIcon />,
}));
