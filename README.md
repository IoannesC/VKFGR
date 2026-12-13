# VKFGR — Decky Loader Plugin (v.0.940)

Hardware-agnostic native Linux Vulkan Frame Generation plugin for SteamOS / Decky Loader (2x–6x, Dynamic MFG, Gamescope Suspend/Resume, HDR16F/HDR10, and PipeWire Audio Stabilizer v2).

## Installation

### Option 1: One-Line Terminal Install (Recommended)

```bash
curl -L https://github.com/IoannesC/VKFGR/releases/latest/download/VKFGR-v.0.940.zip -o /tmp/vkfgr-plugin.zip && \
sudo unzip -o /tmp/vkfgr-plugin.zip -d ~/homebrew/plugins && \
rm /tmp/vkfgr-plugin.zip && \
sudo systemctl restart plugin_loader
```

### Option 2: Install from ZIP in Decky Loader

1. Download the latest `VKFGR-v.0.940.zip` from [GitHub Releases](https://github.com/IoannesC/VKFGR/releases/latest).
2. In Gaming Mode, open **Decky Loader → Settings → Developer → Install Plugin from ZIP**.
3. Select the downloaded ZIP file.

## Building from this repository

This repository includes the pre-compiled Vulkan layer binary (`bin/libvkfgr_layer.so`) and the Decky plugin frontend/backend.

```bash
pnpm install --frozen-lockfile
pnpm run build
```

The GitHub Actions workflow (`.github/workflows/build.yml`) automatically builds the frontend and packages a Decky-ready ZIP on every push, tag (`v*`), or manual workflow run.
