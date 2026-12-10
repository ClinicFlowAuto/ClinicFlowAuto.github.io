# ClinicFlow

**ClinicFlow** is a full-stack outpatient clinic operations, live OPD queue, digital prescription, UPI billing, and Free + Premium SaaS revenue platform built for independent doctors and polyclinics targeting **₹1,000/day (₹30,000/month)** sustainable recurring operations.

## Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion, Lucide Icons
- **Backend**: Node.js 22 + Express (`server.ts`) with cryptographic Firebase ID token verification
- **Database & Auth**: Firebase Firestore (hardened multi-tenant rules) + Google Sign-In
- **Business Model**: Free (`₹0/mo`) + Clinic Pro (`₹999/mo`) + Multi-Specialty Growth (`₹2,499/mo`)

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm start
```

## Zero-Cost Hosting Options

### 1. GitHub Pages (`ClinicFlowAuto.github.io` — ₹0/mo)
This repository includes `.github/workflows/deploy-pages.yml` plus static SPA fallbacks (`dist/404.html`, `.nojekyll`, and client-side WhatsApp/UPI formatters):
1. Push this codebase to `https://github.com/ClinicFlowAuto/ClinicFlowAuto.github.io` (`main` branch):
   ```bash
   git init
   git add .
   git commit -m "Deploy ClinicFlow"
   git branch -M main
   git remote add origin https://github.com/ClinicFlowAuto/ClinicFlowAuto.github.io.git
   git push -u origin main
   ```
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. In **Firebase Console → Authentication → Settings → Authorized domains**, add `clinicflowauto.github.io` so Google Sign-In works on `https://clinicflowauto.github.io/`.

### 2. Firebase Hosting + Spark Plan (₹0/mo)
- Firestore free tier: 50k reads/day, 40k writes/day, Google Auth included.
- Deploy static `dist/` via `npx firebase deploy --only hosting,firestore:rules`.

### 3. Vercel Hobby (₹0/mo)
- Connect your GitHub repository; `vercel.json` handles SPA rewrites automatically.

### 4. Render Free Web Service (₹0/mo)
- Push to GitHub and connect via `render.yaml` (`npm install && npm run build`, start `npm start`).

