# FLUX·IMG — Midnight Cyber Image Converter

Open-source, 100% browser-based image converter supporting **AVIF, WebP, JPG, and PNG** (single & batch). Zero backend, zero file uploads — everything runs locally in the user's browser with `localStorage` persistence for settings and conversion history.

## Design System — Midnight Cyber
- **60% Background:** Deep Midnight Navy (`#0A0E1A`) with subtle animated cyber grid & ambient orbs
- **30% Glass / Neumorphism:** Slate Blue Glass (`#1A2238` / `rgba(255,255,255,0.06)`)
- **10% Neon Accent:** Electric Cyan (`#00E5FF`)
- **Typography:** `Space Grotesk` (Headings) · `Inter` (Body) · `JetBrains Mono` (Formats, File Sizes, Progress `%`)
- **Dual-Icon Hierarchy:**
  - **Phosphor Icons (Duotone / Fill):** Hero anchors, dropzone focal point, primary Convert CTA, ZIP download highlight, shield & status badges.
  - **Lucide Icons (Crisp Stroke):** Utility controls, settings sliders, resize toggle, history button, preview/download/remove micro-actions.

## Features
- Single & multi-image conversion (**AVIF, WebP, JPG, PNG**)
- **Neon Progress Ring + %** charging loader with dynamic cyan glow intensity
- **Quality slider** (auto-disables as Lossless when PNG is selected)
- **Before / After size comparison** with percentage savings badge (e.g., `2.4 MB → 310 KB (-87%)`)
- **Resize / Max Width** toggle with quick resolution presets (`1080`, `1920`, `2560`) and aspect-ratio preservation
- **Individual Download** + **Download All (ZIP)** via JSZip
- **LocalStorage** auto-saved preferences + slide-over Conversion History drawer
- **Responsive Mobile UX** with tap-to-browse flow + desktop Drag & Drop + `Ctrl+V` clipboard paste

## Deploy to Vercel or GitHub Pages
No build step required — all paths are relative (`./css/style.css`, `./js/...`).

### GitHub Pages (`github.io`)
1. Push this folder to a GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** → `main` → `/ (root)` and save.

### Vercel
1. Import your GitHub repo on [vercel.com](https://vercel.com), or run `npx vercel` inside this folder.
2. Framework Preset: **Other** (Static HTML).
3. Click **Deploy**.
