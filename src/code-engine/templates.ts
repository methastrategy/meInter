/**
 * Clean Builder Mode starter templates & insertable UI block palette.
 * Zero `data-meinter-id` markers are ever persisted in templates or written files.
 */

import type { BuilderTemplateId } from './types.js';

export interface StarterTemplateSpec {
  id: BuilderTemplateId;
  title: string;
  subtitle: string;
  entryFile: string;
  kind: 'html' | 'react';
  files: Record<string, string>;
}

export interface BlockPaletteItem {
  id: string;
  label: string;
  category: 'Layout' | 'Typography' | 'Actions' | 'Blocks';
  html: string;
  jsx: string;
}

/**
 * Compact standalone utility stylesheet embedded ONLY when previewing HTML+Tailwind
 * offline in `srcdoc` (ensures zero external CDN dependency and reliable Darkroom preview).
 */
export const OFFLINE_PREVIEW_CSS = `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;font-family:'IBM Plex Sans Thai','Plus Jakarta Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.min-h-screen{min-height:100vh}
.block{display:block}.flex{display:flex}.inline-flex{display:inline-flex}.grid{display:grid}.hidden{display:none}
.flex-row{flex-direction:row}.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}.flex-1{flex:1 1 0%}
.items-start{align-items:flex-start}.items-center{align-items:center}.items-end{align-items:flex-end}.items-stretch{align-items:stretch}
.justify-start{justify-content:flex-start}.justify-center{justify-content:center}.justify-end{justify-content:flex-end}.justify-between{justify-content:space-between}
.gap-1{gap:4px}.gap-2{gap:8px}.gap-3{gap:12px}.gap-4{gap:16px}.gap-6{gap:24px}.gap-8{gap:32px}
.w-full{width:100%}.w-fit{width:fit-content}.h-full{height:100%}.h-fit{height:fit-content}.max-w-xl{max-width:576px}.max-w-3xl{max-width:768px}.max-w-5xl{max-width:1024px}.mx-auto{margin-left:auto;margin-right:auto}
.p-0{padding:0}.p-1{padding:4px}.p-2{padding:8px}.p-3{padding:12px}.p-4{padding:16px}.p-5{padding:20px}.p-6{padding:24px}.p-8{padding:32px}.p-10{padding:40px}.p-12{padding:48px}
.px-2{padding-left:8px;padding-right:8px}.px-3{padding-left:12px;padding-right:12px}.px-4{padding-left:16px;padding-right:16px}.px-5{padding-left:20px;padding-right:20px}.px-6{padding-left:24px;padding-right:24px}.px-8{padding-left:32px;padding-right:32px}
.py-1{padding-top:4px;padding-bottom:4px}.py-2{padding-top:8px;padding-bottom:8px}.py-3{padding-top:12px;padding-bottom:12px}.py-4{padding-top:16px;padding-bottom:16px}.py-6{padding-top:24px;padding-bottom:24px}.py-8{padding-top:32px;padding-bottom:32px}.py-12{padding-top:48px;padding-bottom:48px}.py-16{padding-top:64px;padding-bottom:64px}
.pt-2{padding-top:8px}.pt-4{padding-top:16px}.pt-6{padding-top:24px}.pr-4{padding-right:16px}.pb-4{padding-bottom:16px}.pl-4{padding-left:16px}
.m-0{margin:0}.m-2{margin:8px}.m-4{margin:16px}.mt-2{margin-top:8px}.mt-4{margin-top:16px}.mt-6{margin-top:24px}.mb-2{margin-bottom:8px}.mb-4{margin-bottom:16px}.mb-6{margin-bottom:24px}
.text-xs{font-size:12px;line-height:1.4}.text-sm{font-size:14px;line-height:1.5}.text-base{font-size:16px;line-height:1.5}.text-lg{font-size:18px;line-height:1.4}.text-xl{font-size:20px;line-height:1.35}.text-2xl{font-size:24px;line-height:1.3}.text-3xl{font-size:30px;line-height:1.2}.text-4xl{font-size:36px;line-height:1.15}.text-5xl{font-size:48px;line-height:1.08}
.font-normal{font-weight:400}.font-medium{font-weight:500}.font-semibold{font-weight:600}.font-bold{font-weight:700}
.text-left{text-align:left}.text-center{text-align:center}.text-right{text-align:right}
.tracking-tight{letter-spacing:-0.025em}.tracking-normal{letter-spacing:0}.uppercase{text-transform:uppercase}
.min-h-11{min-height:44px}.min-w-11{min-width:44px}.min-w-0{min-width:0}
.text-white{color:#fff}.text-zinc-950{color:#09090b}.text-zinc-900{color:#18181b}.text-zinc-500{color:#71717a}.text-zinc-400{color:#a1a1aa}.text-zinc-300{color:#d4d4d8}.text-zinc-100{color:#f4f4f5}.text-lime-400{color:#a3e635}.text-lime-300{color:#bef264}.text-emerald-400{color:#34d399}.text-sky-400{color:#38bdf8}.text-amber-400{color:#fbbf24}.text-rose-400{color:#fb7185}
.bg-transparent{background-color:transparent}.bg-white{background-color:#fff}.bg-zinc-950{background-color:#09090b}.bg-zinc-900{background-color:#18181b}.bg-zinc-800{background-color:#27272a}.bg-zinc-700{background-color:#3f3f46}.bg-zinc-100{background-color:#f4f4f5}.bg-lime-400{background-color:#a3e635}.bg-lime-500{background-color:#84cc16}.bg-emerald-500{background-color:#10b981}.bg-sky-500{background-color:#0ea5e9}.bg-amber-500{background-color:#f59e0b}.bg-rose-500{background-color:#f43f5e}
.bg-lime-400\\/10{background-color:rgba(163,230,53,.1)}.bg-zinc-900\\/80{background-color:rgba(24,24,27,.8)}
.rounded-none{border-radius:0}.rounded-sm{border-radius:4px}.rounded{border-radius:6px}.rounded-md{border-radius:8px}.rounded-lg{border-radius:12px}.rounded-xl{border-radius:16px}.rounded-2xl{border-radius:20px}.rounded-full{border-radius:9999px}
.border{border-width:1px;border-style:solid;border-color:#27272a}.border-0{border-width:0}.border-2{border-width:2px;border-style:solid}.border-4{border-width:4px;border-style:solid}
.border-zinc-800{border-color:#27272a}.border-zinc-700{border-color:#3f3f46}.border-lime-400{border-color:#a3e635}.border-lime-400\\/30{border-color:rgba(163,230,53,.3)}.border-white\\/10{border-color:rgba(255,255,255,.1)}
.opacity-100{opacity:1}.opacity-80{opacity:.8}.opacity-60{opacity:.6}.opacity-40{opacity:.4}
.cursor-pointer{cursor:pointer}.transition{transition:all .15s ease}
.grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}
button{border:0;font-family:inherit;cursor:pointer}
`;

export const STARTER_TEMPLATES: readonly StarterTemplateSpec[] = [
  {
    id: 'html-hero',
    title: 'HTML + Tailwind Hero',
    subtitle: 'Single-page darkroom landing card with live offline preview',
    entryFile: 'index.html',
    kind: 'html',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>meInter Starter</title>
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 p-8">
  <main class="max-w-3xl mx-auto flex flex-col gap-6">
    <header class="flex items-center justify-between p-4 rounded-xl bg-zinc-900 border border-zinc-800">
      <div class="flex items-center gap-3">
        <span class="px-3 py-1 rounded-md bg-lime-400 text-zinc-950 font-bold text-sm">m</span>
        <span class="font-semibold text-base text-white">meInter Kit</span>
      </div>
      <nav class="flex items-center gap-4">
        <span class="text-sm text-zinc-400">Features</span>
        <span class="text-sm text-zinc-400">Docs</span>
        <button class="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-md bg-lime-400 text-zinc-950 font-semibold text-sm">Get Started</button>
      </nav>
    </header>

    <section class="flex flex-col gap-4 p-8 rounded-2xl bg-zinc-900 border border-zinc-800">
      <span class="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">Code-First Studio</span>
      <h1 class="text-4xl font-bold text-white m-0">Design visually. Ship real source code.</h1>
      <p class="text-base text-zinc-400 m-0">Click any element to inspect spacing, typography, and Tailwind classes. Double-click text to edit inline — every change writes clean code with instant Undo/Redo.</p>
      <div class="flex items-center gap-3 pt-2">
        <button class="inline-flex items-center justify-center min-h-11 px-5 py-3 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm">Start Editing</button>
        <button class="inline-flex items-center justify-center min-h-11 px-5 py-3 rounded-lg bg-zinc-800 text-zinc-100 font-medium text-sm border border-zinc-700">Inspect Code</button>
      </div>
    </section>

    <section class="grid grid-cols-3 gap-4">
      <article class="flex flex-col gap-2 p-5 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">Zero Drift</h2>
        <p class="text-sm text-zinc-400 m-0">Source files are always the single truth.</p>
      </article>
      <article class="flex flex-col gap-2 p-5 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">Safe AST</h2>
        <p class="text-sm text-zinc-400 m-0">Range-based patching keeps formatting intact.</p>
      </article>
      <article class="flex flex-col gap-2 p-5 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">AI Ready</h2>
        <p class="text-sm text-zinc-400 m-0">One-click node context for coding agents.</p>
      </article>
    </section>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'react-card',
    title: 'React + Tailwind Card',
    subtitle: 'Vite TSX component scaffold for Code-First local workflow',
    entryFile: 'src/App.tsx',
    kind: 'react',
    files: {
      'package.json': `{
  "name": "meinter-react-starter",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.4",
    "tailwindcss": "^4.0.0",
    "vite": "^6.2.0"
  }
}
`,
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>meInter React Starter</title>
</head>
<body class="bg-zinc-950 text-zinc-100">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
`,
      'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
      'src/App.tsx': `export default function App() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <section className="max-w-xl mx-auto flex flex-col gap-4 p-8 rounded-2xl bg-zinc-900 border border-zinc-800">
        <span className="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">
          React + Tailwind
        </span>
        <h1 className="text-3xl font-bold text-white m-0">
          Precision UI Component
        </h1>
        <p className="text-base text-zinc-400 m-0">
          Edit Tailwind classes directly on TSX source lines using surgical range patches.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <button className="px-5 py-2 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm">
            Primary Action
          </button>
          <button className="px-5 py-2 rounded-lg bg-zinc-800 text-zinc-100 font-medium text-sm border border-zinc-700">
            Learn More
          </button>
        </div>
      </section>
    </main>
  );
}
`,
    },
  },
];

export const BLOCK_PALETTE: readonly BlockPaletteItem[] = [
  {
    id: 'container',
    label: 'Container (Col)',
    category: 'Layout',
    html: '<div class="flex flex-col gap-3 p-4 rounded-xl bg-zinc-900 border border-zinc-800"><p class="text-sm text-zinc-400 m-0">Container</p></div>',
    jsx: '<div className="flex flex-col gap-3 p-4 rounded-xl bg-zinc-900 border border-zinc-800">\n  <p className="text-sm text-zinc-400 m-0">Container</p>\n</div>',
  },
  {
    id: 'row',
    label: 'Row Stack',
    category: 'Layout',
    html: '<div class="flex flex-row items-center gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800"><span class="text-sm text-zinc-300">Item 1</span><span class="text-sm text-zinc-300">Item 2</span></div>',
    jsx: '<div className="flex flex-row items-center gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">\n  <span className="text-sm text-zinc-300">Item 1</span>\n  <span className="text-sm text-zinc-300">Item 2</span>\n</div>',
  },
  {
    id: 'heading',
    label: 'Heading',
    category: 'Typography',
    html: '<h2 class="text-2xl font-bold text-white m-0">Section Heading</h2>',
    jsx: '<h2 className="text-2xl font-bold text-white m-0">Section Heading</h2>',
  },
  {
    id: 'body-text',
    label: 'Body Text',
    category: 'Typography',
    html: '<p class="text-sm text-zinc-400 m-0">Supporting paragraph copy ready for inline editing.</p>',
    jsx: '<p className="text-sm text-zinc-400 m-0">Supporting paragraph copy ready for inline editing.</p>',
  },
  {
    id: 'button',
    label: 'Primary Button',
    category: 'Actions',
    html: '<button class="w-fit px-4 py-2 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm">Action</button>',
    jsx: '<button className="w-fit px-4 py-2 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm">Action</button>',
  },
  {
    id: 'badge',
    label: 'Badge Pill',
    category: 'Actions',
    html: '<span class="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">New</span>',
    jsx: '<span className="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">New</span>',
  },
  {
    id: 'hero-card',
    label: 'Hero Card',
    category: 'Blocks',
    html: '<section class="flex flex-col gap-3 p-6 rounded-2xl bg-zinc-900 border border-zinc-800"><h3 class="text-xl font-bold text-white m-0">Feature Card</h3><p class="text-sm text-zinc-400 m-0">Composable Tailwind block backed directly by real source.</p><button class="w-fit px-4 py-2 rounded-md bg-lime-400 text-zinc-950 font-semibold text-sm">Explore</button></section>',
    jsx: '<section className="flex flex-col gap-3 p-6 rounded-2xl bg-zinc-900 border border-zinc-800">\n  <h3 className="text-xl font-bold text-white m-0">Feature Card</h3>\n  <p className="text-sm text-zinc-400 m-0">Composable Tailwind block backed directly by real source.</p>\n  <button className="w-fit px-4 py-2 rounded-md bg-lime-400 text-zinc-950 font-semibold text-sm">Explore</button>\n</section>',
  },
];

export function getStarterTemplate(id: BuilderTemplateId): StarterTemplateSpec {
  return STARTER_TEMPLATES.find((t) => t.id === id) ?? STARTER_TEMPLATES[0];
}
