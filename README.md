# Stoop 232 Fantasy League

Web app for fantasy football data from the Stoop 232 league.

## Deployment

### Vercel

Import the repository into Vercel and use the Vite defaults:

- Build command: `npm run build`
- Output directory: `dist`

The default Vite base path is `/`, which serves assets correctly from the Vercel domain.

### GitHub Pages

The GitHub Actions workflow in `.github/workflows/deploy.yml` deploys the app to GitHub Pages when changes are pushed to `main`. It builds with `npm run build:github-pages`, which sets the `/stoop-232-fantasy-league/` base path used by this repository's Pages URL.
