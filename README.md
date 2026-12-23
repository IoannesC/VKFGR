<div align="center">
  <h1>VKFGR v.0.960</h1>
  <p><b>Hardware-Agnostic Native Linux Vulkan Frame Generation Plugin for Decky Loader</b></p>
</div>

<img width="400" height="600" alt="Captura de pantalla_20261220_040851" src="https://github.com/user-attachments/assets/f3ac8ee2-c659-435f-94b8-d800853647e5" />
<img width="400" height="600" alt="Captura de pantalla_20261220_040931" src="https://github.com/user-attachments/assets/9346a232-79ac-44c0-b902-399f0a390aa6" />


**VKFGR** is a native Linux Vulkan frame generation layer and Decky Loader plugin designed for SteamOS, Bazzite, CachyOS, and Linux handhelds (Steam Deck, Legion Go, ROG Ally, etc.). It generates intermediate frames directly at the Vulkan presentation layer—working across Steam, Proton, native Vulkan, and Unifideck games without needing per-game launch options or proprietary Windows DLLs.

> **Disclaimer**
> Use of this software is at the user's own risk. It is provided without warranty of any kind. No direct or indirect affiliation with Valve, Steam, AMD, NVIDIA, or any other trademark holder.

---
<details open>
<summary><b>What's New in V.0.960</b></summary>

- **Eliminated 50% grey ghost bands on high-contrast moving silhouettes & bright lamps** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): refined the local illumination jump guard (`flashKeepMid`) so moving dark foreground geometry against bright sky or moving saturated ceiling lamps never trigger false flash-blend ghosting.
- **Solid foreground/background layer reconstruction** (`optical_flow_level.comp`, `flow_refine.comp`, `synthesize_frame.comp`, `synthesize_multiframe.comp`): added texture-adaptive regularization in flat regions, symmetric `vFg`/`vBg` layer verification with round-trip forward-backward occlusion checks, and RGB-verified candidate selection in the progressive fallback—fixing "hollow" foreground objects and cleaner disocclusion seams.
- **Improved high-resolution & Performance Mode motion tracking** (`framegen_engine.cpp`, `scd_divergence.comp`, `rcas_sharpen.comp`): raised the Performance Mode flow grid cap from 320 px to 384 px with resolution-adaptive search radius scaling, calibrated global camera-pan confidence (`scd_global_flow_conf`) for 3D parallax + HUD scenes, and damped RCAS sharpening along broken/occluded flow seams to prevent ringing.
- **Complete Decky ZIP packaging** (`package_decky_zip.py`): ensures all bundled OptiScaler binaries, `py_modules`, and `assets` are always packaged alongside `libvkfgr_layer.so`.

</details>

<details>
<summary><b>What's New in V.0.953</b></summary>

The frame generation algorithms have been improved, and the shaders—specifically those for optical flow, occlusions, and synthesis—have been refined. It is an ongoing process, and the current level of testing is still quite limited (only about 12 games tested so far); however, while the underlying logic is solid, the testing phase allows for continuous improvements to the generation process.

Integrated the OptiScaler Injector from Lego-Suite, complete with the latest official OptiScaler and FSR mods. Since no single frame generation method fits every game engine, you now have one-click flexibility to pick the best upscaling and framegen pipeline for each title.

It detects games installed from alternative stores via Unifideck and NonSteamLaunchers, as well as games added manually.

It identifies Unreal Engine 5 binaries to ensure proper optiscaller patching.

It also includes the injection of LSFG VK commands, which serves as an additional, alternative method for frame generation.

</details>


## Feedback and Game Testing

Feel free to share your experience using it with specific games in the following section: https://github.com/IoannesC/VKFGR/discussions/1

Doing so would be a great help in continuing to improve the project.

## GPU Budget

Depending on the resolution and the capabilities of your graphics card, a varying number of frames will be generated.

To avoid overloading the system—especially when using high resolutions on modest hardware—it is possible that no frames will be generated at all. Resolutions of 720p, 800p, and 1080p are ideal for achieving effective frame generation on APUs and integrated graphics.

## Installation

### Option 1: One-Line Terminal Install (Recommended)

```bash
curl -L https://github.com/IoannesC/VKFGR/releases/latest/download/VKFGR-v.0.960.zip -o /tmp/vkfgr-plugin.zip && \
sudo unzip -o /tmp/vkfgr-plugin.zip -d ~/homebrew/plugins && \
rm /tmp/vkfgr-plugin.zip && \
sudo systemctl restart plugin_loader
```

### Option 2: Install from ZIP in Decky Loader

1. Download `VKFGR-v.0.960.zip` from [GitHub Releases](https://github.com/IoannesC/VKFGR/releases/latest).
2. In Gaming Mode, open **Decky Loader → Settings → Developer → Install Plugin from ZIP**.
3. Select the downloaded ZIP file.

---

## Requirements

- **Decky Loader** on SteamOS, Bazzite, CachyOS, or Linux Gaming Mode (Gamescope).
- **Vulkan-capable GPU** (hardware-agnostic: AMD, Intel, NVIDIA).
- **PipeWire** (optional, for Audio Stabilizer v2).

---

## Features

### Main Control
- **Live Telemetry Card:** Real-time status indicator (Generating, Passthrough 1x, Suspend Grace, Profile Delay), detected process name & resolution, base FPS → output FPS, active multiplier, GPU frame generation time (ms), added latency (ms), and active PipeWire audio quantum.
- **Hot-Reloadable Frame Generation:** Enable or disable VKFGR live mid-game without restarting.
- **2x to 6x Frame Multiplier:** Supports fixed multipliers from `2x` up to `6x`.
- **Dynamic MFG (Multi-Frame Generation):** Automatically scales between `1x` and your chosen maximum multiplier to hit your **Target FPS** (drops cleanly to `1x` when the game already reaches the target framerate natively).
- **Per-Game Profiles:** Save independent enabled states and tuning settings per Steam AppID (with a 5-second startup activation delay so game intros and menus load cleanly).
- **One-Click Layer Management:** Install, update/reinstall, or uninstall the Vulkan implicit layer directly from Decky without touching the terminal.

### Engine & System Integration
- **Zero-Command Automatic Capture:** Captures Steam, Proton, and Unifideck Vulkan games automatically (with an optional **Manual Mode** using `~/vkfgr %command%` if you prefer per-game opt-in).
- **Gamescope Suspend & Resume Support:** Listens to `PrepareForSleep` via D-Bus to cleanly quiesce Vulkan frame generation before suspend and hold a safe `1x` grace window on wake.
- **HDR16F / HDR10 Support:** Native high-dynamic-range pipeline support.
- **Built-in Anti-Lag (Render-Ahead Limiter):** Prevents queued frame buildup and synchronizes with real VBlank (`<5 µs` wakeup).
- **Pacing Bias (Latency):** Adjustable `0–100%` pacing bias to present generated frames earlier and reduce perceived input latency.

### Audio Stabilizer v2 (No Launch Options)
- **Anti-Crackling PipeWire Guard:** Dynamically configures PipeWire quantum (`512`, `1024`, `2048`, or `4096`) via `pw-metadata`, writes a Proton/Wine audio rule, boosts CPU priority on game & PipeWire audio threads, and applies jitter filtering—without restarting PipeWire or interrupting Steam UI audio.

### Image Quality, 3D Depth & Artifact Protection
- **3D Depth Guidance:** Uses depth information to resolve silhouettes and occlusions by layers without sacrificing sharpness.
- **Action / Soulslike Mode (Low Latency):** Releases the real frame earlier for fast-paced action games.
- **Highlight & Snow Anti-Flicker:** Protects bright highlights, snow, and intense light sources (`0–100%`).
- **RCAS Sharpness (FidelityFX Contrast Adaptive Sharpening):** Adjustable `0–100%` sharpening with optional **Motion Sharpening Boost** (`0–60%`) and **Apply to Real Frames Too** toggle.
- **Ghosting Reduction & Color Guardrail:** Dual controls (`0–100%`) to suppress residual double-image artifacts during fast camera movement and fall back to safe warping on ghost pixels.
- **HUD Protection:** Protects crosshairs, text, and health bars from optical-flow distortion (`0–100%`).
- **Flow Scale:** Configurable optical flow resolution (`25–75%`, with `30–35%` ideal for handhelds).
- **Ultra Performance Mode:** Reduces optical flow search radius to save GPU time and battery.
- **Automatic Quality Governor:** Dynamically scales optical flow quality if GPU generation time exceeds your configured **Governor GPU Budget** (`10–60%`).
- **Local Flow Refinement:** Optional second `±1px` subpixel refinement pass on optical flow vectors.
- **Neural Refiner (NN) *(Experimental)*:** Built-in neural network refiner with selectable resolution divisor (`1/2`, `1/4`, `1/6`, `1/8`) to correct optical flow artifacts.

### Diagnostics & Interface
- **Visual Diagnostic Overlay:** Displays AMD pacing bars, scene-cut indicator, HSV optical flow visualization, and HUD mask.
- **Generated / Real Split-Screen:** Live side-by-side comparison (generated frame on the left, real frame on the right).
- **Bilingual Interface (Español / English):** Built-in language selector in **Advanced Settings → Interface** (saved automatically).
- 
[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7Y22C7W3Y)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/ioannesc)
---
## Building from This Repository

This repository includes the pre-compiled Vulkan layer binary (`bin/libvkfgr_layer.so`) and the open-source Decky Loader plugin frontend/backend.

```bash
pnpm install --frozen-lockfile
pnpm run build
```

The GitHub Actions workflow (`.github/workflows/build.yml`) automatically builds the frontend and packages a Decky-ready `VKFGR-v.<version>.zip` on every push, tag (`v*`), or manual workflow run.

## Credits & Acknowledgments

This project is based on and inspired by the outstanding work of the Decky Loader community and Linux / Lenovo Legion Go tool developers:

- **[OptiScaler](https://github.com/optiscaler/OptiScaler)** for the use of OptiScaler. 
- **[Decky Framegen](https://github.com/xXJSONDeruloXx/Decky-Framegen)** by [xXJSONDeruloXx](https://github.com/xXJSONDeruloXx) for the OptiScaler injection structure and the respective LeGO Suite module.
