# Customer Feedback Analyzer

Customer Feedback Analyzer is a full-stack web application that inspects three uploaded files—a **Source Code File** (`.py`, `.ipynb`, `.R`, `.js`, `.ts`, `.sql`), a **Raw Dataset (CSV)**, and a **Cleaned Dataset (CSV)**—to reconstruct the analytical workflow, reconcile cleaning transformations, execute matched statistical analyses dynamically, render interactive visualizations, and export a 12-section paginated PDF report.

## Architecture

- **Backend (`server.ts`)**: Express + Vite server exposing `/api/health`, `/api/analyze`, `/api/reproduce-cleaning`, and optional server-side Gemini `/api/ai-inspect`.
- **Core Analytical Engine (`src/engine/`)**:
  - `csvParser.ts`: RFC 4180 CSV parser, validation, type inference, missing/duplicate/outlier profiling.
  - `codeAnalyzer.ts`: Multi-language static inspector extracting libraries, functions, cleaning calls, statistical tests, and visualization methods with exact line references.
  - `cleaningEngine.ts`: Empirical Raw vs. Cleaned comparator and reproducible cleaning pipeline runner.
  - `statsEngine.ts`: Descriptive statistics, frequency distributions, group-wise aggregations, Pearson & Spearman correlations, Welch's two-sample t-test, One-Way ANOVA F-test, Chi-Square test of independence, OLS regression, and temporal trends with regularized incomplete beta/gamma p-values.
  - `workflowEngine.ts`: End-to-end orchestrator selecting only code- and data-supported analyses, charts, and 8-part findings.
- **PDF Engine (`src/utils/`)**:
  - `pdfChartRenderer.ts`: High-DPI offscreen HTML5 Canvas chart renderer.
  - `pdfReportGenerator.ts`: 12-section A4 paginated `jsPDF` + `jspdf-autotable` report compiler.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. (Optional) Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to enable the optional **AI Deep Code Audit** inside the Dataset Overview module:

```bash
cp .env.example .env
```

3. Start the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Testing & Production Build

```bash
# Run analytical engine and navigation unit tests
npx --yes tsx --test src/engine/engine.test.ts src/utils/quickNavUtils.test.ts

# Type-check and build production bundle
npm run lint
npm run build

# Start production server (listens on PORT or 3000)
npm start
```

## Pushing to GitHub

This project includes a `.gitignore` that excludes `node_modules/`, `dist/`, `.env` secrets, and local workspace artifacts. To push to your own GitHub repository:

```bash
git init
git add .
git commit -m "Initial commit: Customer Feedback Analyzer"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Deploying & Sharing

- **Google AI Studio**: Use the **Save to GitHub** button to sync the repository, and use **Deploy** (Cloud Run) or **Share** in the AI Studio toolbar to publish and generate a shareable URL for friends.
- **Node.js / Cloud Run**: Run `npm run build` followed by `npm start` (binds to `0.0.0.0:${PORT:-3000}` automatically).
