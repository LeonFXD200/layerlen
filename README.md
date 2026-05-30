# LayerLens

LayerLens is a local-first STL print-time estimator. Choose an STL file from your
computer, select a common 3D printer, and adjust the layer height to get a quick
planning estimate before opening a slicer.

![LayerLens interface](docs/screenshot.png)

## Features

- Drag-and-drop or file-picker STL upload
- ASCII and binary STL parsing in the browser
- Local processing: selected STL files are not uploaded to a server
- Eight included printer profiles
- Adjustable layer height from 0.08 mm to 0.32 mm
- Interactive wireframe model preview
- Model dimensions, volume, triangle count, layer count, and build-volume check
- Responsive layout for desktop and mobile

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite.

## Test and build

```bash
npm test
npm run build
```

## How the estimate works

LayerLens reads the triangles from the STL file and measures the model volume,
surface area, and dimensions. It estimates extruded material using a shell plus
20% infill model, then applies the selected printer's practical speed profile and
the chosen layer height. It also adds a small allowance for setup and per-layer
travel.

The result is deliberately labelled as a planning estimate. A slicer remains the
source of truth because it can account for support material, acceleration,
specific infill patterns, temperatures, and custom printer settings.

## Publish to GitHub

After creating an empty repository on GitHub, connect and push this local project:

```bash
git remote add origin https://github.com/YOUR_USERNAME/layerlens.git
git push -u origin main
```

## License

MIT

