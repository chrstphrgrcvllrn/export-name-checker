# Name Checker

Upload files (images, MP4, anything), paste a list of names, and see which names exactly match an image file name (case-sensitive, extension ignored by default). Runs entirely in the browser; nothing is uploaded.

## Develop
```
npm install
npm run dev
```

## Build static files
```
npm run build   # output in dist/
npm run preview # test the build locally
```
`dist/` can be hosted on any static host (relative asset paths).

## Deploy
Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
Enable once: repo **Settings → Pages → Source: GitHub Actions**.

Live: https://chrstphrgrcvllrn.github.io/export-name-checker/
