# AURA brand — logo, colours and files

## The mark

The AURA mark is an eight-spoke **aura burst** inside a thin **orbit ring**, with one
bright satellite dot on the ring. The burst is the same shape the app header and the
chat bubbles use (`GLYA` in `aura.html`), so the icon and the product share one symbol.

- Master: `assets/brand/aura-mark.svg` (512 × 512 viewBox, vector, no text)
- Background: midnight radial `#111a3d → #080a18 → #04040a`
- Burst gradient: `#a8f8ff → #3fd0ff → #7b5cff`
- Ring gradient: `#6ae4ff → #7b5cff`
- The mark stays inside the central 40% safe radius, so the same drawing works as a
  maskable Android icon and as a square Windows tile.

## Where it appears

| Place | File |
|---|---|
| Vector favicon, both pages | `assets/brand/aura-mark.svg` |
| PWA icons (any + maskable, 192 + 512) | `assets/icons/icon-192.png`, `icon-512.png`, `maskable-192.png`, `maskable-512.png` |
| Root icons and iOS touch icon | `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` |
| Share card logo | `tools/og-card.html` → `og-image.png` |
| README header | `README.md` `<img src="assets/brand/aura-mark.svg">` |

## Rebuild

```bash
node tools/make-icons.js   # rasterises the SVG into every PNG icon (needs Chrome)
node tools/make-og.js      # redraws the 1200×630 share card (needs Chrome)
node verify.js             # checks the SVG, PNGs and favicon links
```

`publish-all.js` ships `assets/brand` with every publish. `deploy.js`,
`firebase-deploy.js` and `.github/workflows/mirror-portfolio.yml` copy it to both the
GitHub Pages mirror and Firebase Hosting.

## Do not

- Do not put text or a second glyph inside the mark; it is built to read at 32 px.
- Do not recolour it to the old gold palette. Gold belonged to the pre-15 Dec icon.
- Do not replace the SVG with a raster; the PNGs are generated from it.
