## VKFGR v.0.960

### Frame Synthesis & Disocclusion Quality
- **Eliminated 50% grey ghost bands on high-contrast silhouettes & saturated lamps** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): refined `flashKeepMid` so moving dark geometry against bright sky or moving blown-out ceiling lights no longer trigger false illumination-jump blending.
- **Symmetric 3D layer verification & round-trip occlusion checks** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): verifies both `vFg` and `vBg` layers symmetrically, checks forward-backward endpoint cost/round-trip consistency, and prevents unverified fallback vectors from stamping background/sky onto moving foreground objects.
- **RGB-verified progressive fallback** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): evaluates candidate motion vectors (neighbors, global pan, zero) by actual warped RGB agreement rather than raw `flow.z`, preserving solid foreground geometry during fast motion.

### Optical Flow & High-Resolution Tracking
- **Texture-adaptive flat-region regularization** (`optical_flow_level.comp`, `flow_refine.comp`): prevents distant flat sky/wall patches from matching as cheaply as local small-motion objects, eliminating "hollow" foreground artifacts.
- **Higher Performance Mode flow cap & adaptive search radius** (`framegen_engine.cpp`): raised Performance Mode flow grid cap from 320 px to 384 px with resolution-adaptive `searchRadius` boost for 1600p/4K displays.
- **Calibrated global camera-pan confidence** (`scd_divergence.comp`): tuned relative improvement threshold so genuine 3D camera pans with HUD/parallax reliably activate the global motion prior.
- **Seam-aware RCAS damping** (`rcas_sharpen.comp`): attenuates sharpening along high-cost occluded flow seams to prevent ringing.

### Packaging
- **Complete Decky ZIP packaging** (`package_decky_zip.py`): includes all bundled OptiScaler binaries (`bin/`), `py_modules/`, and `assets/` alongside `libvkfgr_layer.so`.

---

## VKFGR v.0.953

### Optical Flow
- **Global camera-pan estimator in LDS** (`scd_divergence.comp`): evaluates 187 candidate displacements over a 24×14 grid in shared memory to detect fast pans (>100 px) before the local search and provide a global prior to the flow.
- **Ternary Census transform** (`optical_flow_level.comp`, `flow_refine.comp`): fewer false matches on repetitive textures (stone, brick, grass) with no extra texture reads.
- **Exact scaling between pyramid levels and longer reach** (`framegen_engine.cpp`): replaces the fixed ×2 factor with the real `coarseScaleX/Y` ratio on odd grids, widens the search radius to 64 texels and raises the flow resolution cap to 520 px.
- **Spatial consensus from the coarsest level** (`flow_refine.comp`): neighbor propagation at every level (±4 and ±10 texel jumps, with escape to the global prior) to remove aliasing before upscaling.
- **Advected temporal predictor** (`optical_flow_level.comp`): samples the previous frame's flow displaced by its own velocity.
- **13-tap 2D vector median (5×5 star) + incoherence map** (`flow_smooth.comp`): removes 2×2–3×3 texel noise blocks, raises `flow_cost` in chaotic areas and counts degraded workgroups (`flowBadWorkgroups`) for the global fallback.

### Synthesis, Occlusions & Fallback
- **`ghosting_reduction` and `box_guard` fixes for fast pans** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): attenuates the stationary clamp when displacement exceeds 4–14 px, so the background no longer smears over moving characters.
- **Coherent progressive fallback and confidence-gated Hull Lock** (`synthesize_frame.comp`, `synthesize_multiframe.comp`): when local or global flow breaks, degrades smoothly toward the nearest real frame shifted by the coherent rigid motion (avoiding fragmentation) and re-applies the HUD mask at the end.

### Multiplier & Diagnostics
- **Optional low-FPS clamp** (`config.hpp`, `dynamic_mfg.hpp`, `layer.cpp`): off by default so 3x/4x is always respected; enable with `low_fps_clamp = 1` / `VKFGR_LOW_FPS_CLAMP=1` (active in Dynamic MFG).
- **Extra diagnostic capture metrics** (`layer.cpp`, `render_diag_pngs.py`): records the global pan vector, its confidence and `scd_flow_bad_workgroups`, and generates the warp error map (`sample_XX_warp_err.png` + `mean_warp_l1_err` / `p90_warp_l1_err`).

### Integration
- **Optiscaler Injector** included in the plugin.

