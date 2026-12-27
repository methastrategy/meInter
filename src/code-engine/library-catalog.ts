/**
 * Lazy-loaded Template Gallery (10 complete starters) & Responsive Section Library (27 blocks).
 * Designed strictly for Anti-AI-Slop engineering craft:
 * - Zero purple/indigo cliché gradients (MD301)
 * - Zero `transition-all` (MD306)
 * - Zero `<script>` injection in HTML starters, schematics, or section blocks
 * - All interactive controls carry `min-h-11` (>= 44px touch target)
 * - Thai copy locked to `tracking-normal` (`letter-spacing: 0`)
 * - WCAG AA/AAA text contrast across dark and light polarities
 */

export type TemplateCategory = 'dark' | 'light' | 'thai' | 'react';

export interface LibraryTemplateSpec {
  id: string;
  title: string;
  subtitle: string;
  category: TemplateCategory;
  entryFile: string;
  kind: 'html' | 'react';
  accent: string;
  files: Record<string, string>;
  schematicSvg: string;
}

export type SectionCategory =
  | 'Navbar'
  | 'Hero'
  | 'Features'
  | 'Pricing'
  | 'Stats'
  | 'Testimonials'
  | 'FAQ'
  | 'Forms'
  | 'Footer'
  | 'Thai Copy';

export interface SectionLibraryItem {
  id: string;
  label: string;
  description: string;
  category: SectionCategory;
  html: string;
  jsx: string;
}

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  'dark',
  'light',
  'thai',
  'react',
];

export const SECTION_CATEGORIES: readonly SectionCategory[] = [
  'Navbar',
  'Hero',
  'Features',
  'Pricing',
  'Stats',
  'Testimonials',
  'FAQ',
  'Forms',
  'Footer',
  'Thai Copy',
];

const REDUCED_MOTION_STYLE = `  <style>
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
        scroll-behavior: auto !important;
      }
    }
    html, body { font-family: 'IBM Plex Sans Thai', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; }
  </style>`;

const THAI_BASE_STYLE = `  <style>
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
        scroll-behavior: auto !important;
      }
    }
    html, body {
      font-family: 'IBM Plex Sans Thai', 'Noto Sans Thai', system-ui, sans-serif;
      letter-spacing: 0;
    }
  </style>`;

export const LIBRARY_TEMPLATES: readonly LibraryTemplateSpec[] = [
  {
    id: 'html-hero',
    title: 'Darkroom Landing',
    subtitle: 'Obsidian hero, crisp lime accent, and 3-column feature bento',
    category: 'dark',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#a3e635',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Darkroom Landing schematic">
  <rect width="240" height="150" rx="8" fill="#09090b"/>
  <rect x="14" y="12" width="212" height="20" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="22" y="17" width="10" height="10" rx="3" fill="#a3e635"/>
  <rect x="38" y="20" width="44" height="4" rx="2" fill="#f4f4f5"/>
  <rect x="140" y="20" width="20" height="4" rx="2" fill="#71717a"/>
  <rect x="166" y="20" width="16" height="4" rx="2" fill="#71717a"/>
  <rect x="188" y="17" width="30" height="10" rx="4" fill="#a3e635"/>
  <rect x="14" y="40" width="212" height="60" rx="8" fill="#18181b" stroke="#27272a"/>
  <rect x="26" y="50" width="48" height="8" rx="4" fill="#27272a"/>
  <rect x="26" y="64" width="142" height="8" rx="2" fill="#ffffff"/>
  <rect x="26" y="76" width="110" height="4" rx="2" fill="#a1a1aa"/>
  <rect x="26" y="86" width="46" height="10" rx="4" fill="#a3e635"/>
  <rect x="78" y="86" width="42" height="10" rx="4" fill="#27272a" stroke="#3f3f46"/>
  <rect x="14" y="108" width="66" height="30" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="87" y="108" width="66" height="30" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="160" y="108" width="66" height="30" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="22" y="116" width="34" height="4" rx="2" fill="#f4f4f5"/>
  <rect x="95" y="116" width="30" height="4" rx="2" fill="#f4f4f5"/>
  <rect x="168" y="116" width="36" height="4" rx="2" fill="#f4f4f5"/>
  <rect x="22" y="124" width="48" height="3" rx="1.5" fill="#71717a"/>
  <rect x="95" y="124" width="48" height="3" rx="1.5" fill="#71717a"/>
  <rect x="168" y="124" width="48" height="3" rx="1.5" fill="#71717a"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>meInter Darkroom Landing</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
  <main class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col gap-6 sm:gap-8">
    <header class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-800">
      <a href="#top" class="inline-flex items-center gap-3 min-h-11 px-1 text-white no-underline">
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-md bg-lime-400 text-zinc-950 font-bold text-sm">m</span>
        <span class="font-semibold text-base text-white">meInter Kit</span>
      </a>
      <nav aria-label="Primary" class="flex flex-wrap items-center gap-2 sm:gap-4">
        <a href="#features" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Features</a>
        <a href="#workflow" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Workflow</a>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition-colors">Get Started</button>
      </nav>
    </header>

    <section id="top" class="flex flex-col gap-5 p-6 sm:p-10 rounded-2xl bg-zinc-900 border border-zinc-800">
      <span class="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium tracking-normal">Code-First Studio</span>
      <h1 class="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight m-0 max-w-3xl">Design visually. Ship real source code.</h1>
      <p class="text-base sm:text-lg text-zinc-300 leading-relaxed m-0 max-w-2xl">Click any element to tune spacing, type, and Tailwind utilities. Double-click text to edit inline with instant Undo/Redo and zero drift from your repository.</p>
      <div class="flex flex-wrap items-center gap-3 pt-2">
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition-colors">Start Editing</button>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-zinc-800 text-zinc-100 font-medium text-sm border border-zinc-700 hover:bg-zinc-700 transition-colors">Inspect Code</button>
      </div>
    </section>

    <section id="features" class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <article class="min-w-0 flex flex-col gap-2 p-6 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">Zero Drift</h2>
        <p class="text-sm text-zinc-300 leading-relaxed m-0">Source files remain the single truth for layout, tokens, and copy.</p>
      </article>
      <article class="min-w-0 flex flex-col gap-2 p-6 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">Safe AST</h2>
        <p class="text-sm text-zinc-300 leading-relaxed m-0">Range-based patching preserves formatting, comments, and imports.</p>
      </article>
      <article class="min-w-0 flex flex-col gap-2 p-6 rounded-xl bg-zinc-900 border border-zinc-800">
        <h2 class="text-lg font-semibold text-white m-0">AI Ready</h2>
        <p class="text-sm text-zinc-300 leading-relaxed m-0">One-click node context with computed styles and live audit data.</p>
      </article>
    </section>

    <footer id="workflow" class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-6 border-t border-zinc-800">
      <p class="text-sm text-zinc-400 m-0">Built for teams that inspect diffs before shipping.</p>
      <a href="#top" class="inline-flex items-center min-h-11 px-4 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-200 hover:text-white transition-colors">Back to top</a>
    </footer>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-editorial-light',
    title: 'Light Editorial SaaS',
    subtitle: 'Warm paper surface, terracotta accent, asymmetric masthead',
    category: 'light',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#c2410c',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Light Editorial SaaS schematic">
  <rect width="240" height="150" rx="8" fill="#fafaf9"/>
  <line x1="16" y1="28" x2="224" y2="28" stroke="#d6d3d1" stroke-width="1"/>
  <rect x="16" y="13" width="52" height="6" rx="2" fill="#1c1917"/>
  <rect x="148" y="14" width="22" height="4" rx="2" fill="#78716c"/>
  <rect x="178" y="10" width="46" height="12" rx="3" fill="#c2410c"/>
  <rect x="16" y="40" width="128" height="10" rx="2" fill="#1c1917"/>
  <rect x="16" y="54" width="110" height="10" rx="2" fill="#1c1917"/>
  <rect x="16" y="70" width="96" height="4" rx="2" fill="#57534e"/>
  <rect x="16" y="78" width="84" height="4" rx="2" fill="#57534e"/>
  <rect x="16" y="90" width="52" height="12" rx="3" fill="#1c1917"/>
  <rect x="158" y="38" width="66" height="64" rx="4" fill="#ffffff" stroke="#e7e5e4"/>
  <line x1="166" y1="54" x2="216" y2="54" stroke="#e7e5e4"/>
  <line x1="166" y1="70" x2="216" y2="70" stroke="#e7e5e4"/>
  <line x1="166" y1="86" x2="216" y2="86" stroke="#e7e5e4"/>
  <rect x="166" y="44" width="24" height="4" rx="1.5" fill="#c2410c"/>
  <rect x="166" y="60" width="38" height="4" rx="1.5" fill="#44403c"/>
  <rect x="166" y="76" width="30" height="4" rx="1.5" fill="#44403c"/>
  <line x1="16" y1="112" x2="224" y2="112" stroke="#d6d3d1"/>
  <rect x="16" y="120" width="98" height="20" rx="4" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="126" y="120" width="98" height="20" rx="4" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="24" y="128" width="56" height="4" rx="1.5" fill="#1c1917"/>
  <rect x="134" y="128" width="64" height="4" rx="1.5" fill="#1c1917"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FolioPress — Editorial SaaS</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-stone-50 text-stone-900 antialiased">
  <div class="max-w-6xl mx-auto px-4 sm:px-8 lg:px-10 py-6 flex flex-col gap-10">
    <header class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-300">
      <a href="#top" class="inline-flex items-center gap-2 min-h-11 font-bold text-lg text-stone-950 no-underline">
        <span class="w-2.5 h-2.5 rounded-full bg-orange-700"></span>
        <span>FolioPress</span>
      </a>
      <nav aria-label="Main navigation" class="flex flex-wrap items-center gap-2 sm:gap-5">
        <a href="#capabilities" class="inline-flex items-center min-h-11 px-2 text-sm font-medium text-stone-700 hover:text-stone-950 transition-colors">Platform</a>
        <a href="#manifesto" class="inline-flex items-center min-h-11 px-2 text-sm font-medium text-stone-700 hover:text-stone-950 transition-colors">Manifesto</a>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-md bg-orange-700 text-white text-sm font-semibold hover:bg-orange-800 transition-colors">Request Demo</button>
      </nav>
    </header>

    <section id="top" class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div class="lg:col-span-8 min-w-0 flex flex-col gap-5">
        <p class="text-xs font-semibold uppercase tracking-wide text-orange-700 m-0">Issue 04 · Calm Product Software</p>
        <h1 class="text-3xl sm:text-5xl font-bold text-stone-950 leading-tight m-0">Operational clarity for teams that ship written specs.</h1>
        <p class="text-base sm:text-lg text-stone-700 leading-relaxed m-0 max-w-2xl">Replace noisy Kanban boards with structured briefs, decision logs, and measurable delivery milestones in one calm editorial workspace.</p>
        <div class="flex flex-wrap items-center gap-3 pt-1">
          <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Start Free Trial</button>
          <a href="#capabilities" class="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-white border border-stone-300 text-stone-900 text-sm font-medium hover:bg-stone-100 transition-colors">Read Case Note</a>
        </div>
      </div>
      <aside class="lg:col-span-4 min-w-0 bg-white border border-stone-200 rounded-lg p-6 flex flex-col gap-4">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-stone-600 m-0">Release Ledger</h2>
        <div class="flex flex-col divide-y divide-stone-200">
          <div class="py-3 flex items-baseline justify-between gap-3">
            <span class="text-sm font-medium text-stone-900">Cycle Velocity</span>
            <span class="text-sm font-semibold text-orange-700 tabular-nums">+28%</span>
          </div>
          <div class="py-3 flex items-baseline justify-between gap-3">
            <span class="text-sm font-medium text-stone-900">Review Wait Time</span>
            <span class="text-sm font-semibold text-stone-900 tabular-nums">4.2 hrs</span>
          </div>
          <div class="py-3 flex items-baseline justify-between gap-3">
            <span class="text-sm font-medium text-stone-900">Published Briefs</span>
            <span class="text-sm font-semibold text-stone-900 tabular-nums">1,420</span>
          </div>
        </div>
      </aside>
    </section>

    <section id="capabilities" class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-8 border-t border-stone-300">
      <article class="min-w-0 bg-white border border-stone-200 rounded-lg p-6 sm:p-8 flex flex-col gap-3">
        <span class="text-xs font-semibold text-orange-700 tabular-nums">01</span>
        <h3 class="text-xl font-bold text-stone-950 m-0">Structured Decision Memos</h3>
        <p class="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Every proposal captures context, tradeoffs, owner, and review date so knowledge stays searchable long after launch.</p>
      </article>
      <article class="min-w-0 bg-white border border-stone-200 rounded-lg p-6 sm:p-8 flex flex-col gap-3">
        <span class="text-xs font-semibold text-orange-700 tabular-nums">02</span>
        <h3 class="text-xl font-bold text-stone-950 m-0">Linear Change History</h3>
        <p class="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Inspect exact edits between revisions without bloated comments or status meetings across time zones.</p>
      </article>
    </section>

    <blockquote id="manifesto" class="bg-stone-100 border-l-4 border-orange-700 p-6 sm:p-8 rounded-r-lg m-0 flex flex-col gap-2">
      <p class="text-lg sm:text-xl font-medium text-stone-900 leading-relaxed m-0">"Moving from scattered slides to FolioPress cut our weekly planning call in half while raising spec quality."</p>
      <footer class="text-sm text-stone-700">Nadia K. — VP Engineering, Meridian Logistics</footer>
    </blockquote>
  </div>
</body>
</html>
`,
    },
  },
  {
    id: 'html-thai-saas',
    title: 'Thai–English SaaS',
    subtitle: 'Bilingual product page locked to letter-spacing: 0 for crisp Thai marks',
    category: 'thai',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#0f766e',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Thai-English Bilingual SaaS schematic">
  <rect width="240" height="150" rx="8" fill="#f8fafc"/>
  <rect x="0" y="0" width="240" height="24" rx="8" fill="#ffffff"/>
  <line x1="0" y1="24" x2="240" y2="24" stroke="#cbd5e1"/>
  <rect x="14" y="8" width="12" height="8" rx="2" fill="#0f766e"/>
  <rect x="30" y="9" width="44" height="5" rx="2" fill="#0f172a"/>
  <rect x="180" y="6" width="46" height="12" rx="4" fill="#0f766e"/>
  <rect x="14" y="34" width="212" height="52" rx="8" fill="#ffffff" stroke="#e2e8f0"/>
  <rect x="26" y="44" width="60" height="7" rx="3.5" fill="#ccfbf1"/>
  <rect x="26" y="56" width="136" height="8" rx="2" fill="#0f172a"/>
  <rect x="26" y="68" width="108" height="4" rx="2" fill="#475569"/>
  <rect x="170" y="48" width="44" height="24" rx="6" fill="#0f766e"/>
  <rect x="14" y="96" width="66" height="40" rx="6" fill="#ffffff" stroke="#e2e8f0"/>
  <rect x="87" y="96" width="66" height="40" rx="6" fill="#ffffff" stroke="#e2e8f0"/>
  <rect x="160" y="96" width="66" height="40" rx="6" fill="#ffffff" stroke="#e2e8f0"/>
  <rect x="22" y="104" width="16" height="4" rx="2" fill="#0f766e"/>
  <rect x="95" y="104" width="16" height="4" rx="2" fill="#0f766e"/>
  <rect x="168" y="104" width="16" height="4" rx="2" fill="#0f766e"/>
  <rect x="22" y="114" width="44" height="5" rx="2" fill="#0f172a"/>
  <rect x="95" y="114" width="44" height="5" rx="2" fill="#0f172a"/>
  <rect x="168" y="114" width="44" height="5" rx="2" fill="#0f172a"/>
  <rect x="22" y="124" width="50" height="3" rx="1.5" fill="#64748b"/>
  <rect x="95" y="124" width="50" height="3" rx="1.5" fill="#64748b"/>
  <rect x="168" y="124" width="50" height="3" rx="1.5" fill="#64748b"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>KlangFlow — ระบบจัดการคลังสินค้าอัจฉริยะ</title>
${THAI_BASE_STYLE}
</head>
<body class="min-h-screen bg-slate-50 text-slate-900 antialiased tracking-normal">
  <header class="bg-white border-b border-slate-200">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
      <a href="#top" class="inline-flex items-center gap-2.5 min-h-11 font-bold text-base text-slate-950 no-underline tracking-normal">
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-md bg-teal-700 text-white text-sm font-bold">K</span>
        <span>KlangFlow</span>
      </a>
      <nav aria-label="เมนูหลัก" class="flex flex-wrap items-center gap-2 sm:gap-4">
        <a href="#features" class="inline-flex items-center min-h-11 px-3 text-sm font-medium text-slate-700 hover:text-slate-950 transition-colors tracking-normal">ฟีเจอร์</a>
        <a href="#pricing" class="inline-flex items-center min-h-11 px-3 text-sm font-medium text-slate-700 hover:text-slate-950 transition-colors tracking-normal">แพ็กเกจ</a>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors tracking-normal">ทดลองใช้ฟรี</button>
      </nav>
    </div>
  </header>

  <main id="top" class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex flex-col gap-10">
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center bg-white border border-slate-200 rounded-2xl p-6 sm:p-10">
      <div class="lg:col-span-8 min-w-0 flex flex-col gap-4">
        <span class="w-fit px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold tracking-normal">Bilingual SaaS · ภาษาไทย / English</span>
        <h1 class="text-3xl sm:text-4xl font-bold text-slate-950 leading-snug m-0 tracking-normal">จัดการสต็อกและออเดอร์ได้แม่นยำในหน้าจอเดียว</h1>
        <p class="text-base text-slate-700 leading-relaxed m-0 max-w-2xl tracking-normal">เชื่อมข้อมูลหน้าร้านและคลังสินค้าแบบเรียลไทม์ ลดข้อผิดพลาดจากการนับด้วยมือ พร้อมรายงานกำไรรายวันภาษาไทยที่อ่านง่ายสำหรับทั้งทีม</p>
        <div class="flex flex-wrap items-center gap-3 pt-2">
          <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors tracking-normal">เริ่มต้นใช้งานทันที</button>
          <a href="#features" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-slate-100 text-slate-900 border border-slate-300 text-sm font-medium hover:bg-slate-200 transition-colors tracking-normal">ดูการทำงาน</a>
        </div>
      </div>
      <div class="lg:col-span-4 min-w-0 bg-slate-900 text-white rounded-xl p-6 flex flex-col gap-4">
        <span class="text-xs font-medium text-teal-300 tracking-normal">สรุปประจำวัน · Daily Snapshot</span>
        <div class="flex flex-col gap-1">
          <span class="text-3xl font-bold tabular-nums">99.4%</span>
          <span class="text-sm text-slate-300 tracking-normal">ความแม่นยำสต็อก (Stock Accuracy)</span>
        </div>
        <div class="pt-4 border-t border-slate-700 flex items-center justify-between text-sm">
          <span class="text-slate-300 tracking-normal">ออเดอร์วันนี้</span>
          <span class="font-semibold text-white tabular-nums">1,284 รายการ</span>
        </div>
      </div>
    </section>

    <section id="features" class="grid grid-cols-1 md:grid-cols-3 gap-5">
      <article class="min-w-0 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-2">
        <span class="text-xs font-semibold text-teal-700 tracking-normal">01 · Barcode Ready</span>
        <h2 class="text-lg font-bold text-slate-950 m-0 tracking-normal">สแกนรับ-จ่ายไว</h2>
        <p class="text-sm text-slate-700 leading-relaxed m-0 tracking-normal">รองรับเครื่องยิงบาร์โค้ดมาตรฐานและกล้องมือถือ ไม่ต้องลงไดรเวอร์เพิ่มเติม</p>
      </article>
      <article class="min-w-0 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-2">
        <span class="text-xs font-semibold text-teal-700 tracking-normal">02 · Smart Alert</span>
        <h2 class="text-lg font-bold text-slate-950 m-0 tracking-normal">แจ้งเตือนก่อนของหมด</h2>
        <p class="text-sm text-slate-700 leading-relaxed m-0 tracking-normal">คำนวณจุดสั่งซื้อใหม่จากยอดขายจริง 30 วันล่าสุด พร้อมส่งสรุปอัตโนมัติทุกเช้า</p>
      </article>
      <article class="min-w-0 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-2">
        <span class="text-xs font-semibold text-teal-700 tracking-normal">03 · Multi-Branch</span>
        <h2 class="text-lg font-bold text-slate-950 m-0 tracking-normal">แยกสิทธิ์หลายสาขา</h2>
        <p class="text-sm text-slate-700 leading-relaxed m-0 tracking-normal">กำหนดสิทธิ์พนักงานคลัง บัญชี และผู้จัดการได้อย่างชัดเจน ตรวจสอบประวัติย้อนหลังได้ครบ</p>
      </article>
    </section>

    <section id="pricing" class="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h2 class="text-xl font-bold text-slate-950 m-0 tracking-normal">พร้อมยกระดับคลังสินค้าของคุณแล้วหรือยัง?</h2>
        <p class="text-sm text-slate-700 m-0 tracking-normal">ทดลองใช้ฟรี 14 วัน ไม่มีค่าติดตั้ง ไม่ผูกบัตรเครดิต</p>
      </div>
      <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors tracking-normal">นัดหมายสาธิตระบบ</button>
    </section>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-pricing',
    title: 'Pricing & Matrix',
    subtitle: 'Dark 3-tier pricing cards with amber highlight and comparison table',
    category: 'dark',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#f59e0b',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Pricing and Comparison Matrix schematic">
  <rect width="240" height="150" rx="8" fill="#0c0c0e"/>
  <rect x="70" y="12" width="100" height="7" rx="2" fill="#f4f4f5"/>
  <rect x="86" y="23" width="68" height="4" rx="2" fill="#a1a1aa"/>
  <rect x="14" y="36" width="66" height="62" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="87" y="32" width="66" height="66" rx="6" fill="#18181b" stroke="#f59e0b" stroke-width="1.5"/>
  <rect x="160" y="36" width="66" height="62" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="22" y="45" width="28" height="4" rx="1.5" fill="#d4d4d8"/>
  <rect x="95" y="41" width="32" height="6" rx="3" fill="#f59e0b"/>
  <rect x="168" y="45" width="32" height="4" rx="1.5" fill="#d4d4d8"/>
  <rect x="22" y="56" width="36" height="8" rx="2" fill="#ffffff"/>
  <rect x="95" y="55" width="40" height="8" rx="2" fill="#ffffff"/>
  <rect x="168" y="56" width="36" height="8" rx="2" fill="#ffffff"/>
  <rect x="22" y="80" width="50" height="10" rx="4" fill="#27272a"/>
  <rect x="95" y="80" width="50" height="10" rx="4" fill="#f59e0b"/>
  <rect x="168" y="80" width="50" height="10" rx="4" fill="#27272a"/>
  <rect x="14" y="106" width="212" height="32" rx="5" fill="#18181b" stroke="#27272a"/>
  <line x1="14" y1="118" x2="226" y2="118" stroke="#27272a"/>
  <line x1="14" y1="128" x2="226" y2="128" stroke="#27272a"/>
  <rect x="22" y="110" width="52" height="4" rx="1.5" fill="#a1a1aa"/>
  <rect x="22" y="121" width="60" height="3" rx="1.5" fill="#d4d4d8"/>
  <rect x="22" y="131" width="46" height="3" rx="1.5" fill="#d4d4d8"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pricing — MetricGrid</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
  <main class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col gap-10">
    <header class="text-center flex flex-col items-center gap-3">
      <span class="px-3 py-1 rounded-full bg-zinc-900 border border-amber-500/40 text-amber-400 text-xs font-medium">Transparent Pricing</span>
      <h1 class="text-3xl sm:text-5xl font-bold text-white m-0">Predictable plans for every stage.</h1>
      <p class="text-base text-zinc-300 m-0 max-w-xl">No seat traps or hidden overages. Upgrade, pause, or export your workspace anytime.</p>
    </header>

    <section class="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
      <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-4">
          <h2 class="text-lg font-semibold text-white m-0">Starter</h2>
          <p class="text-4xl font-bold text-white tabular-nums m-0">$0<span class="text-sm font-normal text-zinc-400"> / month</span></p>
          <p class="text-sm text-zinc-300 m-0">Solo builders testing production workflows locally.</p>
          <ul class="list-none p-0 m-0 flex flex-col gap-2 text-sm text-zinc-200">
            <li>Up to 3 active projects</li>
            <li>Static HTML &amp; CSS export</li>
            <li>Community support</li>
          </ul>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-zinc-800 border border-zinc-700 text-white text-sm font-semibold hover:bg-zinc-700 transition-colors">Start Free</button>
      </article>

      <article class="min-w-0 bg-zinc-900 border-2 border-amber-400 rounded-2xl p-6 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold text-white m-0">Pro</h2>
            <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-zinc-950 text-xs font-semibold">Popular</span>
          </div>
          <p class="text-4xl font-bold text-white tabular-nums m-0">$29<span class="text-sm font-normal text-zinc-400"> / month</span></p>
          <p class="text-sm text-zinc-300 m-0">Full studio tooling with team review and unlimited exports.</p>
          <ul class="list-none p-0 m-0 flex flex-col gap-2 text-sm text-zinc-100">
            <li>Unlimited projects &amp; revisions</li>
            <li>React + Vite + Tailwind v4 export</li>
            <li>WCAG &amp; motion craft audits</li>
            <li>Priority email support</li>
          </ul>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-amber-400 text-zinc-950 text-sm font-semibold hover:bg-amber-300 transition-colors">Choose Pro</button>
      </article>

      <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-4">
          <h2 class="text-lg font-semibold text-white m-0">Enterprise</h2>
          <p class="text-4xl font-bold text-white tabular-nums m-0">$99<span class="text-sm font-normal text-zinc-400"> / month</span></p>
          <p class="text-sm text-zinc-300 m-0">Governance, SSO, and self-hosted daemon runners for orgs.</p>
          <ul class="list-none p-0 m-0 flex flex-col gap-2 text-sm text-zinc-200">
            <li>SAML SSO &amp; audit logs</li>
            <li>Custom design token gates</li>
            <li>Dedicated onboarding SLA</li>
          </ul>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-zinc-800 border border-zinc-700 text-white text-sm font-semibold hover:bg-zinc-700 transition-colors">Contact Sales</button>
      </article>
    </section>

    <section class="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
      <table class="w-full min-w-[540px] text-left border-collapse">
        <thead>
          <tr class="border-b border-zinc-800 text-xs uppercase text-zinc-400">
            <th class="p-4 font-semibold">Capability</th>
            <th class="p-4 font-semibold">Starter</th>
            <th class="p-4 font-semibold text-amber-400">Pro</th>
            <th class="p-4 font-semibold">Enterprise</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-zinc-800 text-sm text-zinc-200">
          <tr><td class="p-4 font-medium text-white">Local Folder Sync</td><td class="p-4">Yes</td><td class="p-4">Yes</td><td class="p-4">Yes</td></tr>
          <tr><td class="p-4 font-medium text-white">Offline ZIP Bundle</td><td class="p-4">HTML</td><td class="p-4">HTML + React</td><td class="p-4">HTML + React + CI</td></tr>
          <tr><td class="p-4 font-medium text-white">Audit History Retention</td><td class="p-4">7 days</td><td class="p-4">90 days</td><td class="p-4">Unlimited</td></tr>
        </tbody>
      </table>
    </section>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-portfolio',
    title: 'Case Study Portfolio',
    subtitle: 'Monochrome charcoal studio grid with cyan metadata tags',
    category: 'dark',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#22d3ee',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Case Study Portfolio schematic">
  <rect width="240" height="150" rx="8" fill="#0a0a0b"/>
  <rect x="16" y="14" width="60" height="5" rx="2" fill="#f4f4f5"/>
  <rect x="180" y="12" width="44" height="10" rx="3" fill="#22d3ee"/>
  <rect x="16" y="34" width="150" height="9" rx="2" fill="#ffffff"/>
  <rect x="16" y="47" width="118" height="9" rx="2" fill="#71717a"/>
  <rect x="16" y="68" width="118" height="32" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="142" y="68" width="82" height="32" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="16" y="108" width="82" height="30" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="106" y="108" width="118" height="30" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="24" y="76" width="24" height="4" rx="1.5" fill="#22d3ee"/>
  <rect x="150" y="76" width="22" height="4" rx="1.5" fill="#22d3ee"/>
  <rect x="24" y="116" width="22" height="4" rx="1.5" fill="#22d3ee"/>
  <rect x="114" y="116" width="26" height="4" rx="1.5" fill="#22d3ee"/>
  <rect x="24" y="85" width="70" height="5" rx="2" fill="#f4f4f5"/>
  <rect x="150" y="85" width="52" height="5" rx="2" fill="#f4f4f5"/>
  <rect x="24" y="125" width="48" height="5" rx="2" fill="#f4f4f5"/>
  <rect x="114" y="125" width="72" height="5" rx="2" fill="#f4f4f5"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kira Tan — Design Engineer</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
  <main class="max-w-6xl mx-auto px-4 sm:px-8 py-8 flex flex-col gap-12">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <a href="#top" class="inline-flex items-center min-h-11 font-semibold text-base text-white no-underline">Kira Tan</a>
      <nav aria-label="Portfolio navigation" class="flex flex-wrap items-center gap-3">
        <a href="#work" class="inline-flex items-center min-h-11 px-3 text-sm text-neutral-300 hover:text-white transition-colors">Work</a>
        <a href="#contact" class="inline-flex items-center justify-center min-h-11 px-5 rounded-md bg-cyan-400 text-neutral-950 text-sm font-semibold hover:bg-cyan-300 transition-colors">Book a Call</a>
      </nav>
    </header>

    <section id="top" class="flex flex-col gap-4 max-w-3xl">
      <p class="text-xs font-medium uppercase tracking-wide text-cyan-400 m-0">Bangkok · Remote Worldwide</p>
      <h1 class="text-3xl sm:text-5xl font-bold text-white leading-tight m-0">Interfaces built with engineering discipline and editorial restraint.</h1>
      <p class="text-base sm:text-lg text-neutral-300 leading-relaxed m-0">I design and ship design systems, developer tools, and fast marketing sites with zero visual fluff.</p>
    </section>

    <section id="work" class="grid grid-cols-1 md:grid-cols-12 gap-5">
      <article class="md:col-span-7 min-w-0 bg-neutral-900 border border-neutral-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-cyan-400 tabular-nums">2025 · Design System</span>
          <h2 class="text-2xl font-bold text-white m-0">Harbor Token Architecture</h2>
          <p class="text-sm text-neutral-300 leading-relaxed m-0">Unified 14 product surfaces under a single WCAG-AA CSS token pipeline, cutting UI regressions by 62%.</p>
        </div>
        <a href="#contact" class="w-fit inline-flex items-center min-h-11 px-4 rounded-md bg-neutral-800 border border-neutral-700 text-sm text-white hover:bg-neutral-700 transition-colors">Read Case Study</a>
      </article>

      <article class="md:col-span-5 min-w-0 bg-neutral-900 border border-neutral-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-cyan-400 tabular-nums">2024 · Developer Tool</span>
          <h2 class="text-2xl font-bold text-white m-0">TraceBench CLI</h2>
          <p class="text-sm text-neutral-300 leading-relaxed m-0">Flame-graph viewer and diff explorer built for sub-16ms frame inspection.</p>
        </div>
        <a href="#contact" class="w-fit inline-flex items-center min-h-11 px-4 rounded-md bg-neutral-800 border border-neutral-700 text-sm text-white hover:bg-neutral-700 transition-colors">View Outcome</a>
      </article>

      <article class="md:col-span-5 min-w-0 bg-neutral-900 border border-neutral-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-cyan-400 tabular-nums">2024 · Fintech</span>
          <h2 class="text-2xl font-bold text-white m-0">ClearLedger Checkout</h2>
          <p class="text-sm text-neutral-300 leading-relaxed m-0">Mobile-first payment flow raising completion rate from 71% to 88%.</p>
        </div>
        <a href="#contact" class="w-fit inline-flex items-center min-h-11 px-4 rounded-md bg-neutral-800 border border-neutral-700 text-sm text-white hover:bg-neutral-700 transition-colors">View Outcome</a>
      </article>

      <article class="md:col-span-7 min-w-0 bg-neutral-900 border border-neutral-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-cyan-400 tabular-nums">2023 · Commerce</span>
          <h2 class="text-2xl font-bold text-white m-0">Fieldnote Storefront</h2>
          <p class="text-sm text-neutral-300 leading-relaxed m-0">Zero-JS static storefront achieving 99 Lighthouse performance on mid-range phones.</p>
        </div>
        <a href="#contact" class="w-fit inline-flex items-center min-h-11 px-4 rounded-md bg-neutral-800 border border-neutral-700 text-sm text-white hover:bg-neutral-700 transition-colors">Read Case Study</a>
      </article>
    </section>

    <footer id="contact" class="pt-8 border-t border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-xl font-bold text-white m-0">Available for Q2 advisory engagements.</h2>
        <p class="text-sm text-neutral-400 m-0">hello@kiratan.studio</p>
      </div>
      <a href="#top" class="inline-flex items-center justify-center min-h-11 px-5 rounded-md bg-cyan-400 text-neutral-950 text-sm font-semibold hover:bg-cyan-300 transition-colors">Send Project Brief</a>
    </footer>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-waitlist',
    title: 'Launch Waitlist',
    subtitle: 'Centered light launch page with forest accent and email capture',
    category: 'light',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#15803d',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Product Launch Waitlist schematic">
  <rect width="240" height="150" rx="8" fill="#fafafa"/>
  <rect x="0" y="0" width="240" height="18" rx="8" fill="#14532d"/>
  <rect x="82" y="7" width="76" height="4" rx="2" fill="#dcfce7"/>
  <rect x="34" y="30" width="172" height="72" rx="10" fill="#ffffff" stroke="#e4e4e7"/>
  <rect x="92" y="42" width="56" height="7" rx="3.5" fill="#dcfce7"/>
  <rect x="58" y="55" width="124" height="8" rx="2" fill="#18181b"/>
  <rect x="74" y="67" width="92" height="4" rx="2" fill="#52525b"/>
  <rect x="50" y="79" width="94" height="14" rx="4" fill="#fafafa" stroke="#d4d4d8"/>
  <rect x="148" y="79" width="42" height="14" rx="4" fill="#15803d"/>
  <rect x="34" y="114" width="52" height="24" rx="5" fill="#ffffff" stroke="#e4e4e7"/>
  <rect x="94" y="114" width="52" height="24" rx="5" fill="#ffffff" stroke="#e4e4e7"/>
  <rect x="154" y="114" width="52" height="24" rx="5" fill="#ffffff" stroke="#e4e4e7"/>
  <circle cx="44" cy="126" r="3" fill="#15803d"/>
  <circle cx="104" cy="126" r="3" fill="#a1a1aa"/>
  <circle cx="164" cy="126" r="3" fill="#a1a1aa"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Canopy — Private Beta Waitlist</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-zinc-50 text-zinc-900 antialiased flex flex-col">
  <div class="bg-green-900 text-green-50 text-center text-xs sm:text-sm py-2.5 px-4 font-medium">
    Private beta Cohort 03 opens May 15 — 240 seats remaining
  </div>

  <main class="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col gap-8 justify-center">
    <section class="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-12 text-center flex flex-col items-center gap-5">
      <span class="px-3 py-1 rounded-full bg-green-50 border border-green-200 text-green-800 text-xs font-semibold">Canopy v1.0</span>
      <h1 class="text-3xl sm:text-5xl font-bold text-zinc-950 leading-tight m-0 max-w-2xl">Local-first notes that sync without a cloud lock-in.</h1>
      <p class="text-base text-zinc-700 leading-relaxed m-0 max-w-xl">Plain Markdown on disk, end-to-end encrypted relay when you want sync, and zero subscription creep for personal vaults.</p>

      <form action="#" method="post" class="w-full max-w-lg flex flex-col sm:flex-row items-stretch gap-3 pt-2">
        <label for="waitlist-email" class="sr-only">Work or personal email</label>
        <input id="waitlist-email" name="email" type="email" required placeholder="you@domain.com" class="flex-1 min-w-0 min-h-11 px-4 rounded-lg bg-zinc-50 border border-zinc-300 text-zinc-950 text-sm" />
        <button type="submit" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 transition-colors">Join Waitlist</button>
      </form>
      <p class="text-xs text-zinc-600 m-0">One invite email when your slot opens. Unsubscribe in one click.</p>
    </section>

    <section class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <article class="min-w-0 bg-white border border-zinc-200 rounded-xl p-5 flex flex-col gap-1.5">
        <span class="text-xs font-semibold text-green-800 uppercase">Step 01</span>
        <h2 class="text-base font-bold text-zinc-950 m-0">Beta Invite</h2>
        <p class="text-sm text-zinc-700 m-0">Rolling invites sent every Monday in signup order.</p>
      </article>
      <article class="min-w-0 bg-white border border-zinc-200 rounded-xl p-5 flex flex-col gap-1.5">
        <span class="text-xs font-semibold text-zinc-600 uppercase">Step 02</span>
        <h2 class="text-base font-bold text-zinc-950 m-0">Vault Import</h2>
        <p class="text-sm text-zinc-700 m-0">One-click import from Obsidian, Logseq, or Notion Markdown.</p>
      </article>
      <article class="min-w-0 bg-white border border-zinc-200 rounded-xl p-5 flex flex-col gap-1.5">
        <span class="text-xs font-semibold text-zinc-600 uppercase">Step 03</span>
        <h2 class="text-base font-bold text-zinc-950 m-0">Founding Rate</h2>
        <p class="text-sm text-zinc-700 m-0">Early members keep 40% off sync plans permanently.</p>
      </article>
    </section>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-storefront',
    title: 'Minimal Storefront',
    subtitle: 'Warm sand catalog grid with filter chips and crisp pricing',
    category: 'light',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#b91c1c',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Minimal E-Commerce Storefront schematic">
  <rect width="240" height="150" rx="8" fill="#f5f5f4"/>
  <rect x="0" y="0" width="240" height="22" rx="8" fill="#ffffff"/>
  <rect x="14" y="8" width="46" height="5" rx="2" fill="#1c1917"/>
  <rect x="190" y="5" width="36" height="12" rx="4" fill="#1c1917"/>
  <rect x="14" y="30" width="32" height="10" rx="5" fill="#b91c1c"/>
  <rect x="52" y="30" width="34" height="10" rx="5" fill="#ffffff" stroke="#d6d3d1"/>
  <rect x="92" y="30" width="34" height="10" rx="5" fill="#ffffff" stroke="#d6d3d1"/>
  <rect x="14" y="48" width="49" height="72" rx="6" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="68" y="48" width="49" height="72" rx="6" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="122" y="48" width="49" height="72" rx="6" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="176" y="48" width="49" height="72" rx="6" fill="#ffffff" stroke="#e7e5e4"/>
  <rect x="19" y="53" width="39" height="36" rx="4" fill="#e7e5e4"/>
  <rect x="73" y="53" width="39" height="36" rx="4" fill="#d6d3d1"/>
  <rect x="127" y="53" width="39" height="36" rx="4" fill="#fecaca"/>
  <rect x="181" y="53" width="39" height="36" rx="4" fill="#e5e5e5"/>
  <rect x="19" y="94" width="30" height="4" rx="1.5" fill="#1c1917"/>
  <rect x="73" y="94" width="28" height="4" rx="1.5" fill="#1c1917"/>
  <rect x="127" y="94" width="32" height="4" rx="1.5" fill="#1c1917"/>
  <rect x="181" y="94" width="26" height="4" rx="1.5" fill="#1c1917"/>
  <rect x="19" y="105" width="39" height="10" rx="3" fill="#1c1917"/>
  <rect x="73" y="105" width="39" height="10" rx="3" fill="#1c1917"/>
  <rect x="127" y="105" width="39" height="10" rx="3" fill="#1c1917"/>
  <rect x="181" y="105" width="39" height="10" rx="3" fill="#1c1917"/>
  <rect x="14" y="128" width="212" height="14" rx="4" fill="#e7e5e4"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kiln &amp; Grain — Everyday Objects</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-stone-100 text-stone-900 antialiased">
  <header class="bg-white border-b border-stone-200">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
      <a href="#catalog" class="inline-flex items-center min-h-11 font-bold text-lg text-stone-950 no-underline">Kiln &amp; Grain</a>
      <nav aria-label="Shop navigation" class="flex items-center gap-3">
        <a href="#catalog" class="inline-flex items-center min-h-11 px-3 text-sm font-medium text-stone-700 hover:text-stone-950 transition-colors">Shop</a>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-4 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors tabular-nums">Bag (2)</button>
      </nav>
    </div>
  </header>

  <main id="catalog" class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
    <section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl sm:text-4xl font-bold text-stone-950 m-0">Autumn Bench Collection</h1>
        <p class="text-sm sm:text-base text-stone-700 m-0 mt-1">Small-batch stoneware and brushed aluminum desk goods.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="inline-flex items-center min-h-11 px-4 rounded-full bg-red-700 text-white text-sm font-semibold">All</button>
        <button type="button" class="inline-flex items-center min-h-11 px-4 rounded-full bg-white border border-stone-300 text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors">Ceramics</button>
        <button type="button" class="inline-flex items-center min-h-11 px-4 rounded-full bg-white border border-stone-300 text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors">Lighting</button>
      </div>
    </section>

    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      <article class="min-w-0 bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-3">
        <div class="h-44 rounded-lg bg-stone-200 flex items-center justify-center text-xs font-semibold uppercase text-stone-700">Matte Mug</div>
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-stone-950 m-0">Pour-Over Cup</h2>
          <span class="text-sm font-bold text-stone-900 tabular-nums">$34</span>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Add to Bag</button>
      </article>

      <article class="min-w-0 bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-3">
        <div class="h-44 rounded-lg bg-stone-300 flex items-center justify-center text-xs font-semibold uppercase text-stone-800">Desk Tray</div>
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-stone-950 m-0">Slate Catchall</h2>
          <span class="text-sm font-bold text-stone-900 tabular-nums">$48</span>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Add to Bag</button>
      </article>

      <article class="min-w-0 bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-3">
        <div class="h-44 rounded-lg bg-red-100 flex items-center justify-center text-xs font-semibold uppercase text-red-900">Limited Run</div>
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-stone-950 m-0">Task Lamp 02</h2>
          <span class="text-sm font-bold text-stone-900 tabular-nums">$129</span>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Add to Bag</button>
      </article>

      <article class="min-w-0 bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-3">
        <div class="h-44 rounded-lg bg-neutral-200 flex items-center justify-center text-xs font-semibold uppercase text-neutral-800">Brushed Steel</div>
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-stone-950 m-0">Pen Cylinder</h2>
          <span class="text-sm font-bold text-stone-900 tabular-nums">$42</span>
        </div>
        <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Add to Bag</button>
      </article>
    </section>

    <footer class="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white border border-stone-200 rounded-xl p-5 text-sm text-stone-700">
      <div><strong class="text-stone-950">Free Shipping</strong> on orders over $75</div>
      <div><strong class="text-stone-950">30-Day Returns</strong> no restocking fee</div>
      <div><strong class="text-stone-950">2-Year Care</strong> studio repair guarantee</div>
    </footer>
  </main>
</body>
</html>
`,
    },
  },
  {
    id: 'html-dashboard',
    title: 'Ops Dashboard Shell',
    subtitle: 'Dark sidebar shell, KPI stat strip, bar chart, and deploy table',
    category: 'dark',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#38bdf8',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Ops Analytics Dashboard schematic">
  <rect width="240" height="150" rx="8" fill="#09090b"/>
  <rect x="0" y="0" width="52" height="150" rx="8" fill="#18181b"/>
  <line x1="52" y1="0" x2="52" y2="150" stroke="#27272a"/>
  <rect x="10" y="14" width="32" height="6" rx="2" fill="#38bdf8"/>
  <rect x="10" y="32" width="32" height="10" rx="3" fill="#27272a"/>
  <rect x="10" y="48" width="28" height="4" rx="2" fill="#71717a"/>
  <rect x="10" y="60" width="26" height="4" rx="2" fill="#71717a"/>
  <rect x="10" y="72" width="30" height="4" rx="2" fill="#71717a"/>
  <rect x="64" y="12" width="60" height="6" rx="2" fill="#f4f4f5"/>
  <rect x="184" y="10" width="44" height="12" rx="4" fill="#38bdf8"/>
  <rect x="64" y="28" width="38" height="24" rx="5" fill="#18181b" stroke="#27272a"/>
  <rect x="106" y="28" width="38" height="24" rx="5" fill="#18181b" stroke="#27272a"/>
  <rect x="148" y="28" width="38" height="24" rx="5" fill="#18181b" stroke="#27272a"/>
  <rect x="190" y="28" width="38" height="24" rx="5" fill="#18181b" stroke="#27272a"/>
  <rect x="64" y="60" width="164" height="42" rx="6" fill="#18181b" stroke="#27272a"/>
  <rect x="78" y="80" width="14" height="14" rx="2" fill="#38bdf8"/>
  <rect x="98" y="72" width="14" height="22" rx="2" fill="#38bdf8"/>
  <rect x="118" y="76" width="14" height="18" rx="2" fill="#34d399"/>
  <rect x="138" y="68" width="14" height="26" rx="2" fill="#38bdf8"/>
  <rect x="158" y="74" width="14" height="20" rx="2" fill="#34d399"/>
  <rect x="178" y="66" width="14" height="28" rx="2" fill="#38bdf8"/>
  <rect x="198" y="78" width="14" height="16" rx="2" fill="#38bdf8"/>
  <rect x="64" y="110" width="164" height="28" rx="6" fill="#18181b" stroke="#27272a"/>
  <line x1="64" y1="122" x2="228" y2="122" stroke="#27272a"/>
  <rect x="72" y="114" width="44" height="4" rx="1.5" fill="#a1a1aa"/>
  <rect x="72" y="128" width="58" height="4" rx="1.5" fill="#f4f4f5"/>
  <rect x="196" y="127" width="22" height="6" rx="3" fill="#34d399"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PulseOps — Runtime Console</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
  <div class="min-h-screen grid grid-cols-1 md:grid-cols-[220px_1fr]">
    <aside class="bg-zinc-900 border-b md:border-b-0 md:border-r border-zinc-800 p-4 flex flex-col gap-4">
      <div class="flex items-center gap-2.5 px-2">
        <span class="w-3 h-3 rounded-sm bg-sky-400"></span>
        <span class="font-bold text-base text-white">PulseOps</span>
      </div>
      <nav aria-label="Console navigation" class="flex flex-row md:flex-col flex-wrap gap-1">
        <a href="#overview" class="inline-flex items-center min-h-11 px-3 rounded-lg bg-zinc-800 text-white text-sm font-medium">Overview</a>
        <a href="#throughput" class="inline-flex items-center min-h-11 px-3 rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white text-sm transition-colors">Throughput</a>
        <a href="#deploys" class="inline-flex items-center min-h-11 px-3 rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white text-sm transition-colors">Deployments</a>
      </nav>
    </aside>

    <main id="overview" class="min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-white m-0">Production Overview</h1>
          <p class="text-sm text-zinc-400 m-0">Region: ap-southeast-1 · Last 24 hours</p>
        </div>
        <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-sky-400 text-zinc-950 text-sm font-semibold hover:bg-sky-300 transition-colors">Trigger Deploy</button>
      </header>

      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col gap-1">
          <span class="text-xs font-medium text-zinc-400">Uptime</span>
          <span class="text-2xl font-bold text-white tabular-nums">99.98%</span>
          <span class="text-xs font-medium text-emerald-400">+0.02% vs prior</span>
        </article>
        <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col gap-1">
          <span class="text-xs font-medium text-zinc-400">p95 Latency</span>
          <span class="text-2xl font-bold text-white tabular-nums">42 ms</span>
          <span class="text-xs font-medium text-emerald-400">-9 ms faster</span>
        </article>
        <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col gap-1">
          <span class="text-xs font-medium text-zinc-400">Requests / min</span>
          <span class="text-2xl font-bold text-white tabular-nums">18.4k</span>
          <span class="text-xs font-medium text-sky-400">Steady load</span>
        </article>
        <article class="min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col gap-1">
          <span class="text-xs font-medium text-zinc-400">Error Rate</span>
          <span class="text-2xl font-bold text-white tabular-nums">0.04%</span>
          <span class="text-xs font-medium text-emerald-400">Within SLO</span>
        </article>
      </section>

      <section id="throughput" class="bg-zinc-900 border border-zinc-800 rounded-xl p-6 flex flex-col gap-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-semibold text-white m-0">Hourly Request Volume</h2>
          <span class="text-xs text-zinc-400 tabular-nums">Peak 24.1k rpm</span>
        </div>
        <div class="grid grid-cols-7 gap-2 sm:gap-3 items-end h-32 pt-2">
          <div class="bg-sky-400 rounded-t-md h-14"></div>
          <div class="bg-sky-400 rounded-t-md h-24"></div>
          <div class="bg-emerald-400 rounded-t-md h-20"></div>
          <div class="bg-sky-400 rounded-t-md h-28"></div>
          <div class="bg-emerald-400 rounded-t-md h-20"></div>
          <div class="bg-sky-400 rounded-t-md h-32"></div>
          <div class="bg-sky-400 rounded-t-md h-16"></div>
        </div>
      </section>

      <section id="deploys" class="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
        <table class="w-full min-w-[520px] text-left border-collapse">
          <thead>
            <tr class="border-b border-zinc-800 text-xs uppercase text-zinc-400">
              <th class="p-4 font-semibold">Release</th>
              <th class="p-4 font-semibold">Environment</th>
              <th class="p-4 font-semibold">Duration</th>
              <th class="p-4 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-800 text-sm">
            <tr>
              <td class="p-4 font-mono text-white">v2.3.1 · 9f4c2a1</td>
              <td class="p-4 text-zinc-300">production</td>
              <td class="p-4 text-zinc-300 tabular-nums">1m 14s</td>
              <td class="p-4"><span class="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-medium">Healthy</span></td>
            </tr>
            <tr>
              <td class="p-4 font-mono text-white">v2.3.0 · 4b85bb7</td>
              <td class="p-4 text-zinc-300">staging</td>
              <td class="p-4 text-zinc-300 tabular-nums">58s</td>
              <td class="p-4"><span class="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 text-xs font-medium">Verified</span></td>
            </tr>
          </tbody>
        </table>
      </section>
    </main>
  </div>
</body>
</html>
`,
    },
  },
  {
    id: 'html-docs',
    title: 'Docs & Link Hub',
    subtitle: 'Crisp light documentation layout with sidebar and code quickstart',
    category: 'light',
    entryFile: 'index.html',
    kind: 'html',
    accent: '#0e7490',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="Technical Docs and Link Hub schematic">
  <rect width="240" height="150" rx="8" fill="#ffffff"/>
  <rect x="0" y="0" width="240" height="22" rx="8" fill="#f8fafc"/>
  <line x1="0" y1="22" x2="240" y2="22" stroke="#e2e8f0"/>
  <rect x="14" y="8" width="40" height="5" rx="2" fill="#0f172a"/>
  <rect x="130" y="6" width="96" height="10" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
  <rect x="0" y="22" width="58" height="128" fill="#f8fafc"/>
  <line x1="58" y1="22" x2="58" y2="150" stroke="#e2e8f0"/>
  <rect x="10" y="34" width="38" height="5" rx="2" fill="#0e7490"/>
  <rect x="10" y="46" width="32" height="4" rx="2" fill="#64748b"/>
  <rect x="10" y="57" width="36" height="4" rx="2" fill="#64748b"/>
  <rect x="10" y="68" width="28" height="4" rx="2" fill="#64748b"/>
  <rect x="72" y="34" width="96" height="8" rx="2" fill="#0f172a"/>
  <rect x="72" y="48" width="144" height="4" rx="2" fill="#475569"/>
  <rect x="72" y="56" width="128" height="4" rx="2" fill="#475569"/>
  <rect x="72" y="68" width="152" height="32" rx="5" fill="#0f172a"/>
  <rect x="82" y="78" width="84" height="4" rx="1.5" fill="#67e8f9"/>
  <rect x="82" y="86" width="60" height="4" rx="1.5" fill="#cbd5e1"/>
  <rect x="72" y="108" width="152" height="18" rx="4" fill="#ecfeff" stroke="#a5f3fc"/>
  <rect x="72" y="132" width="60" height="10" rx="3" fill="#f1f5f9" stroke="#cbd5e1"/>
  <rect x="164" y="132" width="60" height="10" rx="3" fill="#0e7490"/>
</svg>`,
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SDK Docs — Quickstart Guide</title>
${REDUCED_MOTION_STYLE}
</head>
<body class="min-h-screen bg-white text-slate-900 antialiased">
  <header class="bg-slate-50 border-b border-slate-200">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
      <a href="#intro" class="inline-flex items-center gap-2 min-h-11 font-bold text-base text-slate-950 no-underline">
        <span class="w-2.5 h-2.5 rounded-full bg-cyan-700"></span>
        <span>Harbor Docs</span>
      </a>
      <label for="docs-search" class="sr-only">Search documentation</label>
      <input id="docs-search" type="search" placeholder="Search guides, API, CLI..." class="w-full sm:w-72 min-h-11 px-3.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900" />
    </div>
  </header>

  <div class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-[220px_1fr]">
    <aside class="bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-4 flex flex-col gap-1">
      <p class="text-xs font-semibold uppercase text-slate-600 px-3 m-0 mb-1">Getting Started</p>
      <a href="#intro" class="inline-flex items-center min-h-11 px-3 rounded-lg bg-cyan-50 text-cyan-900 text-sm font-semibold">Quickstart</a>
      <a href="#tokens" class="inline-flex items-center min-h-11 px-3 rounded-lg text-slate-700 hover:bg-slate-100 text-sm transition-colors">Authentication</a>
      <a href="#webhooks" class="inline-flex items-center min-h-11 px-3 rounded-lg text-slate-700 hover:bg-slate-100 text-sm transition-colors">Webhooks</a>
      <a href="#links" class="inline-flex items-center min-h-11 px-3 rounded-lg text-slate-700 hover:bg-slate-100 text-sm transition-colors">Reference Links</a>
    </aside>

    <main id="intro" class="min-w-0 p-6 sm:p-10 flex flex-col gap-6 max-w-3xl">
      <header class="flex flex-col gap-2">
        <span class="text-xs font-semibold uppercase text-cyan-700">Guide · 3 min read</span>
        <h1 class="text-3xl font-bold text-slate-950 m-0">Quickstart</h1>
        <p class="text-base text-slate-700 leading-relaxed m-0">Install the CLI, authenticate once with your workspace key, and ship your first verified build in under two minutes.</p>
      </header>

      <pre class="bg-slate-950 text-slate-100 p-5 rounded-xl overflow-x-auto text-sm leading-relaxed m-0"><code>npm install -g @harbor/cli
harbor init my-project
harbor dev --port 5180</code></pre>

      <aside id="tokens" class="bg-cyan-50 border border-cyan-200 rounded-xl p-5 flex flex-col gap-1">
        <strong class="text-sm text-cyan-950">Security Note</strong>
        <p class="text-sm text-cyan-900 m-0">Store API tokens inside environment variables. Never commit bearer keys to source control.</p>
      </aside>

      <section id="links" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a href="#webhooks" class="min-h-11 p-4 rounded-xl border border-slate-200 hover:border-cyan-700 text-slate-950 no-underline flex flex-col gap-1 transition-colors">
          <span class="font-semibold text-sm">REST API Reference</span>
          <span class="text-xs text-slate-600">Endpoints, rate limits, and error codes</span>
        </a>
        <a href="#tokens" class="min-h-11 p-4 rounded-xl border border-slate-200 hover:border-cyan-700 text-slate-950 no-underline flex flex-col gap-1 transition-colors">
          <span class="font-semibold text-sm">CLI Command Catalog</span>
          <span class="text-xs text-slate-600">Flags, CI pipelines, and exit statuses</span>
        </a>
      </section>

      <nav aria-label="Pagination" class="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-200">
        <a href="#intro" class="inline-flex items-center min-h-11 px-4 rounded-lg bg-slate-100 border border-slate-300 text-sm font-medium text-slate-900 hover:bg-slate-200 transition-colors">Previous: Overview</a>
        <a href="#webhooks" class="inline-flex items-center min-h-11 px-4 rounded-lg bg-cyan-700 text-white text-sm font-semibold hover:bg-cyan-800 transition-colors">Next: Authentication</a>
      </nav>
    </main>
  </div>
</body>
</html>
`,
    },
  },
  {
    id: 'react-card',
    title: 'React + Tailwind v4',
    subtitle: 'Vite TSX starter with @theme design tokens in src/theme.css',
    category: 'react',
    entryFile: 'src/App.tsx',
    kind: 'react',
    accent: '#a3e635',
    schematicSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" role="img" aria-label="React Vite Tailwind v4 Starter schematic">
  <rect width="240" height="150" rx="8" fill="#09090b"/>
  <rect x="14" y="14" width="62" height="122" rx="6" fill="#111113" stroke="#27272a"/>
  <rect x="22" y="24" width="42" height="4" rx="1.5" fill="#71717a"/>
  <rect x="22" y="36" width="46" height="8" rx="3" fill="#27272a"/>
  <rect x="26" y="39" width="32" height="2.5" rx="1" fill="#a3e635"/>
  <rect x="22" y="50" width="38" height="4" rx="1.5" fill="#38bdf8"/>
  <rect x="22" y="60" width="34" height="4" rx="1.5" fill="#a1a1aa"/>
  <rect x="22" y="70" width="40" height="4" rx="1.5" fill="#a1a1aa"/>
  <rect x="88" y="22" width="138" height="106" rx="10" fill="#18181b" stroke="#27272a"/>
  <rect x="102" y="36" width="52" height="8" rx="4" fill="#27272a"/>
  <rect x="102" y="52" width="96" height="8" rx="2" fill="#ffffff"/>
  <rect x="102" y="65" width="108" height="4" rx="2" fill="#a1a1aa"/>
  <rect x="102" y="73" width="84" height="4" rx="2" fill="#a1a1aa"/>
  <rect x="102" y="88" width="52" height="12" rx="4" fill="#a3e635"/>
  <rect x="160" y="88" width="48" height="12" rx="4" fill="#27272a" stroke="#3f3f46"/>
  <circle cx="108" cy="114" r="4" fill="#a3e635"/>
  <circle cx="120" cy="114" r="4" fill="#38bdf8"/>
  <circle cx="132" cy="114" r="4" fill="#f4f4f5"/>
</svg>`,
    files: {
      'package.json': `{
  "name": "meinter-react-starter",
  "private": true,
  "version": "0.2.0",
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
  <title>meInter React + Tailwind v4</title>
</head>
<body class="bg-zinc-950 text-zinc-100">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
`,
      'src/theme.css': `@import "tailwindcss";

@theme {
  --color-canvas: #09090b;
  --color-surface: #18181b;
  --color-border-hairline: #27272a;
  --color-ink: #f4f4f5;
  --color-ink-muted: #a1a1aa;
  --color-accent: #a3e635;
  --font-sans: "IBM Plex Sans Thai", "Plus Jakarta Sans", system-ui, sans-serif;
  --radius-card: 1rem;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`,
      'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
      'src/App.tsx': `interface FeatureCardProps {
  title: string;
  description: string;
  ctaLabel: string;
}

export function FeatureCard({ title, description, ctaLabel }: FeatureCardProps) {
  return (
    <section className="max-w-xl mx-auto flex flex-col gap-5 p-6 sm:p-8 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border-hairline)]">
      <span className="w-fit px-3 py-1 rounded-full bg-zinc-800 text-[var(--color-accent)] text-xs font-medium">
        React + Tailwind v4
      </span>
      <h1 className="text-3xl font-bold text-white m-0">{title}</h1>
      <p className="text-base text-zinc-300 leading-relaxed m-0">{description}</p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          className="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-[var(--color-accent)] text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition-colors"
        >
          {ctaLabel}
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-zinc-800 text-zinc-100 font-medium text-sm border border-zinc-700 hover:bg-zinc-700 transition-colors"
        >
          Edit Tokens
        </button>
      </div>
    </section>
  );
}

export default function App() {
  return (
    <main className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)] px-4 sm:px-8 py-12">
      <FeatureCard
        title="Precision UI Component"
        description="Edit Tailwind classes, @theme tokens, and JSX props directly on real TSX source lines using surgical range patches."
        ctaLabel="Primary Action"
      />
    </main>
  );
}
`,
    },
  },
];

export const SECTION_LIBRARY: readonly SectionLibraryItem[] = [
  // Navbar (3)
  {
    id: 'nav-dark-minimal',
    label: 'Minimal Dark Navbar',
    description: 'Single-row dark bar with brand mark, links, and primary CTA',
    category: 'Navbar',
    html: `<header class="w-full px-4 sm:px-6 lg:px-8 py-3 bg-zinc-900 border-b border-zinc-800">
  <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
    <a href="#top" class="inline-flex items-center gap-2 min-h-11 font-bold text-white no-underline">Brand</a>
    <nav aria-label="Primary" class="flex flex-wrap items-center gap-2 sm:gap-4">
      <a href="#features" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Features</a>
      <a href="#pricing" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Pricing</a>
      <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors">Get Started</button>
    </nav>
  </div>
</header>`,
    jsx: `<header className="w-full px-4 sm:px-6 lg:px-8 py-3 bg-zinc-900 border-b border-zinc-800">
  <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
    <a href="#top" className="inline-flex items-center gap-2 min-h-11 font-bold text-white no-underline">Brand</a>
    <nav aria-label="Primary" className="flex flex-wrap items-center gap-2 sm:gap-4">
      <a href="#features" className="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Features</a>
      <a href="#pricing" className="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Pricing</a>
      <button type="button" className="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors">Get Started</button>
    </nav>
  </div>
</header>`,
  },
  {
    id: 'nav-light-editorial',
    label: 'Editorial Light Navbar',
    description: 'Crisp paper header with hairline bottom divider and dual CTAs',
    category: 'Navbar',
    html: `<header class="w-full px-4 sm:px-6 lg:px-8 py-3 bg-white border-b border-stone-200">
  <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
    <a href="#top" class="inline-flex items-center gap-2 min-h-11 font-bold text-stone-950 no-underline">FolioPress</a>
    <nav aria-label="Main" class="flex flex-wrap items-center gap-2 sm:gap-4">
      <a href="#docs" class="inline-flex items-center min-h-11 px-3 text-sm font-medium text-stone-700 hover:text-stone-950 transition-colors">Docs</a>
      <a href="#login" class="inline-flex items-center min-h-11 px-4 rounded-md border border-stone-300 text-sm font-medium text-stone-900 hover:bg-stone-100 transition-colors">Sign In</a>
      <button type="button" class="inline-flex items-center justify-center min-h-11 px-5 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Start Free</button>
    </nav>
  </div>
</header>`,
    jsx: `<header className="w-full px-4 sm:px-6 lg:px-8 py-3 bg-white border-b border-stone-200">
  <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
    <a href="#top" className="inline-flex items-center gap-2 min-h-11 font-bold text-stone-950 no-underline">FolioPress</a>
    <nav aria-label="Main" className="flex flex-wrap items-center gap-2 sm:gap-4">
      <a href="#docs" className="inline-flex items-center min-h-11 px-3 text-sm font-medium text-stone-700 hover:text-stone-950 transition-colors">Docs</a>
      <a href="#login" className="inline-flex items-center min-h-11 px-4 rounded-md border border-stone-300 text-sm font-medium text-stone-900 hover:bg-stone-100 transition-colors">Sign In</a>
      <button type="button" className="inline-flex items-center justify-center min-h-11 px-5 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Start Free</button>
    </nav>
  </div>
</header>`,
  },
  {
    id: 'nav-search-hub',
    label: 'Navbar with Search',
    description: 'Documentation-ready header with responsive search input',
    category: 'Navbar',
    html: `<header class="w-full px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200">
  <div class="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <a href="#top" class="inline-flex items-center gap-2 min-h-11 font-bold text-slate-950 no-underline">Harbor Docs</a>
    <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
      <input type="search" aria-label="Search docs" placeholder="Search guides..." class="flex-1 sm:w-64 min-w-0 min-h-11 px-3.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900" />
      <a href="#api" class="inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-cyan-700 text-white text-sm font-semibold hover:bg-cyan-800 transition-colors">API Ref</a>
    </div>
  </div>
</header>`,
    jsx: `<header className="w-full px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200">
  <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <a href="#top" className="inline-flex items-center gap-2 min-h-11 font-bold text-slate-950 no-underline">Harbor Docs</a>
    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
      <input type="search" aria-label="Search docs" placeholder="Search guides..." className="flex-1 sm:w-64 min-w-0 min-h-11 px-3.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900" />
      <a href="#api" className="inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-cyan-700 text-white text-sm font-semibold hover:bg-cyan-800 transition-colors">API Ref</a>
    </div>
  </div>
</header>`,
  },

  // Hero (4)
  {
    id: 'hero-dark-split',
    label: 'Split Hero (Dark)',
    description: 'Asymmetric dark hero with action buttons and summary card',
    category: 'Hero',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-10 rounded-2xl bg-zinc-900 border border-zinc-800">
  <div class="lg:col-span-7 min-w-0 flex flex-col gap-4">
    <span class="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">Release v2.3</span>
    <h1 class="text-3xl sm:text-5xl font-bold text-white leading-tight m-0">Ship clean UI without fighting your build.</h1>
    <p class="text-base text-zinc-300 leading-relaxed m-0">Edit layouts visually and commit clean Tailwind utilities straight back to source.</p>
    <div class="flex flex-wrap items-center gap-3 pt-2">
      <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition-colors">Start Building</button>
      <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 font-medium text-sm hover:bg-zinc-700 transition-colors">View Docs</button>
    </div>
  </div>
  <aside class="lg:col-span-5 min-w-0 rounded-xl bg-zinc-950 border border-zinc-800 p-6 flex flex-col justify-center gap-3">
    <span class="text-xs font-medium text-zinc-400">Audit Score</span>
    <span class="text-4xl font-bold text-lime-400 tabular-nums">100 / 100</span>
    <p class="text-sm text-zinc-300 m-0">Zero warnings across 390px, 768px, and 1280px viewports.</p>
  </aside>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-10 rounded-2xl bg-zinc-900 border border-zinc-800">
  <div className="lg:col-span-7 min-w-0 flex flex-col gap-4">
    <span className="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">Release v2.3</span>
    <h1 className="text-3xl sm:text-5xl font-bold text-white leading-tight m-0">Ship clean UI without fighting your build.</h1>
    <p className="text-base text-zinc-300 leading-relaxed m-0">Edit layouts visually and commit clean Tailwind utilities straight back to source.</p>
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <button type="button" className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition-colors">Start Building</button>
      <button type="button" className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 font-medium text-sm hover:bg-zinc-700 transition-colors">View Docs</button>
    </div>
  </div>
  <aside className="lg:col-span-5 min-w-0 rounded-xl bg-zinc-950 border border-zinc-800 p-6 flex flex-col justify-center gap-3">
    <span className="text-xs font-medium text-zinc-400">Audit Score</span>
    <span className="text-4xl font-bold text-lime-400 tabular-nums">100 / 100</span>
    <p className="text-sm text-zinc-300 m-0">Zero warnings across 390px, 768px, and 1280px viewports.</p>
  </aside>
</section>`,
  },
  {
    id: 'hero-light-centered',
    label: 'Centered Hero (Light)',
    description: 'High-contrast centered editorial headline with dual actions',
    category: 'Hero',
    html: `<section class="max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-16 text-center flex flex-col items-center gap-5 bg-white border border-stone-200 rounded-2xl">
  <span class="px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold">Editorial Launch</span>
  <h1 class="text-3xl sm:text-5xl font-bold text-stone-950 leading-tight m-0 max-w-2xl">Clarity beats clutter on every screen size.</h1>
  <p class="text-base sm:text-lg text-stone-700 leading-relaxed m-0 max-w-xl">A calm foundation built with verified WCAG AA contrast and predictable spacing rhythm.</p>
  <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
    <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Get Started</button>
    <a href="#learn" class="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-100 border border-stone-300 text-stone-900 text-sm font-medium hover:bg-stone-200 transition-colors">Read Spec</a>
  </div>
</section>`,
    jsx: `<section className="max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-16 text-center flex flex-col items-center gap-5 bg-white border border-stone-200 rounded-2xl">
  <span className="px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold">Editorial Launch</span>
  <h1 className="text-3xl sm:text-5xl font-bold text-stone-950 leading-tight m-0 max-w-2xl">Clarity beats clutter on every screen size.</h1>
  <p className="text-base sm:text-lg text-stone-700 leading-relaxed m-0 max-w-xl">A calm foundation built with verified WCAG AA contrast and predictable spacing rhythm.</p>
  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
    <button type="button" className="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Get Started</button>
    <a href="#learn" className="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-100 border border-stone-300 text-stone-900 text-sm font-medium hover:bg-stone-200 transition-colors">Read Spec</a>
  </div>
</section>`,
  },
  {
    id: 'hero-cli-launch',
    label: 'Developer CLI Hero',
    description: 'Code-first headline paired with terminal install snippet',
    category: 'Hero',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-center p-6 sm:p-10 rounded-2xl bg-zinc-950 border border-zinc-800">
  <div class="min-w-0 flex flex-col gap-4">
    <h1 class="text-3xl sm:text-4xl font-bold text-white leading-tight m-0">Zero-config local dev server for UI teams.</h1>
    <p class="text-base text-zinc-300 m-0">Attach to any Vite, Next.js, or static HTML folder with instant two-way file sync.</p>
    <button type="button" class="w-fit inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-sky-400 text-zinc-950 text-sm font-semibold hover:bg-sky-300 transition-colors">Install CLI</button>
  </div>
  <pre class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 text-sky-300 text-sm overflow-x-auto m-0"><code>npm run daemon
# Listening on http://127.0.0.1:4173</code></pre>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-center p-6 sm:p-10 rounded-2xl bg-zinc-950 border border-zinc-800">
  <div className="min-w-0 flex flex-col gap-4">
    <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight m-0">Zero-config local dev server for UI teams.</h1>
    <p className="text-base text-zinc-300 m-0">Attach to any Vite, Next.js, or static HTML folder with instant two-way file sync.</p>
    <button type="button" className="w-fit inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-sky-400 text-zinc-950 text-sm font-semibold hover:bg-sky-300 transition-colors">Install CLI</button>
  </div>
  <pre className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 text-sky-300 text-sm overflow-x-auto m-0"><code>npm run daemon\n# Listening on http://127.0.0.1:4173</code></pre>
</section>`,
  },
  {
    id: 'hero-announcement-cta',
    label: 'Editorial Banner Hero',
    description: 'Compact horizontal hero banner with single-line emphasis and button',
    category: 'Hero',
    html: `<section class="max-w-6xl mx-auto p-6 sm:p-10 rounded-2xl bg-emerald-950 border border-emerald-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
  <div class="min-w-0 flex flex-col gap-2">
    <span class="text-xs font-semibold uppercase text-emerald-300">Spring Release</span>
    <h1 class="text-2xl sm:text-4xl font-bold text-white m-0">Ready to ship faster with fewer regressions?</h1>
    <p class="text-sm sm:text-base text-emerald-100 m-0">Try the complete workflow locally in under sixty seconds.</p>
  </div>
  <button type="button" class="shrink-0 inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-emerald-400 text-zinc-950 text-sm font-semibold hover:bg-emerald-300 transition-colors">Launch Studio</button>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto p-6 sm:p-10 rounded-2xl bg-emerald-950 border border-emerald-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
  <div className="min-w-0 flex flex-col gap-2">
    <span className="text-xs font-semibold uppercase text-emerald-300">Spring Release</span>
    <h1 className="text-2xl sm:text-4xl font-bold text-white m-0">Ready to ship faster with fewer regressions?</h1>
    <p className="text-sm sm:text-base text-emerald-100 m-0">Try the complete workflow locally in under sixty seconds.</p>
  </div>
  <button type="button" className="shrink-0 inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-emerald-400 text-zinc-950 text-sm font-semibold hover:bg-emerald-300 transition-colors">Launch Studio</button>
</section>`,
  },

  // Features (4)
  {
    id: 'features-bento-3',
    label: '3-Column Feature Grid',
    description: 'Balanced dark 3-card row with crisp hairline borders',
    category: 'Features',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
  <article class="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span class="text-xs font-semibold text-lime-400 tabular-nums">01</span>
    <h2 class="text-lg font-bold text-white m-0">Deterministic Diffs</h2>
    <p class="text-sm text-zinc-300 leading-relaxed m-0">Every click writes clean, minimal line changes you can review in Git.</p>
  </article>
  <article class="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span class="text-xs font-semibold text-lime-400 tabular-nums">02</span>
    <h2 class="text-lg font-bold text-white m-0">Responsive Guardrails</h2>
    <p class="text-sm text-zinc-300 leading-relaxed m-0">Inspect mobile, tablet, and desktop breakpoints side by side.</p>
  </article>
  <article class="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span class="text-xs font-semibold text-lime-400 tabular-nums">03</span>
    <h2 class="text-lg font-bold text-white m-0">Zero Runtime Bloat</h2>
    <p class="text-sm text-zinc-300 leading-relaxed m-0">Exports plain semantic HTML, CSS, or Vite React without editor markers.</p>
  </article>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
  <article className="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span className="text-xs font-semibold text-lime-400 tabular-nums">01</span>
    <h2 className="text-lg font-bold text-white m-0">Deterministic Diffs</h2>
    <p className="text-sm text-zinc-300 leading-relaxed m-0">Every click writes clean, minimal line changes you can review in Git.</p>
  </article>
  <article className="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span className="text-xs font-semibold text-lime-400 tabular-nums">02</span>
    <h2 className="text-lg font-bold text-white m-0">Responsive Guardrails</h2>
    <p className="text-sm text-zinc-300 leading-relaxed m-0">Inspect mobile, tablet, and desktop breakpoints side by side.</p>
  </article>
  <article className="min-w-0 p-6 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
    <span className="text-xs font-semibold text-lime-400 tabular-nums">03</span>
    <h2 className="text-lg font-bold text-white m-0">Zero Runtime Bloat</h2>
    <p className="text-sm text-zinc-300 leading-relaxed m-0">Exports plain semantic HTML, CSS, or Vite React without editor markers.</p>
  </article>
</section>`,
  },
  {
    id: 'features-bento-asymmetric',
    label: 'Asymmetric Bento Grid',
    description: '12-column bento pairing a hero feature with compact supporting cards',
    category: 'Features',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-4">
  <article class="md:col-span-7 min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-3">
    <span class="text-xs font-semibold text-sky-400 uppercase">Core Engine</span>
    <h2 class="text-2xl font-bold text-white m-0">AST-backed class &amp; prop editing</h2>
    <p class="text-sm sm:text-base text-zinc-300 leading-relaxed m-0">Modify Tailwind classes, CSS @theme tokens, and JSX props directly inside your real workspace with instant Undo/Redo.</p>
  </article>
  <article class="md:col-span-5 min-w-0 p-6 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-3">
    <span class="text-xs font-semibold text-emerald-400 uppercase">Quality</span>
    <h2 class="text-xl font-bold text-white m-0">Live WCAG Contrast</h2>
    <p class="text-sm text-zinc-300 leading-relaxed m-0">Flags low-contrast text, tight touch targets, and Thai letter-spacing issues automatically.</p>
  </article>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-4">
  <article className="md:col-span-7 min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-3">
    <span className="text-xs font-semibold text-sky-400 uppercase">Core Engine</span>
    <h2 className="text-2xl font-bold text-white m-0">AST-backed class &amp; prop editing</h2>
    <p className="text-sm sm:text-base text-zinc-300 leading-relaxed m-0">Modify Tailwind classes, CSS @theme tokens, and JSX props directly inside your real workspace with instant Undo/Redo.</p>
  </article>
  <article className="md:col-span-5 min-w-0 p-6 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-3">
    <span className="text-xs font-semibold text-emerald-400 uppercase">Quality</span>
    <h2 className="text-xl font-bold text-white m-0">Live WCAG Contrast</h2>
    <p className="text-sm text-zinc-300 leading-relaxed m-0">Flags low-contrast text, tight touch targets, and Thai letter-spacing issues automatically.</p>
  </article>
</section>`,
  },
  {
    id: 'features-light-editorial',
    label: 'Light 2-Column Features',
    description: 'Clean white editorial cards with numbered terracotta headers',
    category: 'Features',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <article class="min-w-0 p-6 sm:p-8 rounded-xl bg-white border border-stone-200 flex flex-col gap-2">
    <span class="text-xs font-semibold text-orange-700 tabular-nums">01</span>
    <h2 class="text-xl font-bold text-stone-950 m-0">Structured Proposals</h2>
    <p class="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Keep context, alternatives, and decision dates side by side for quick team review.</p>
  </article>
  <article class="min-w-0 p-6 sm:p-8 rounded-xl bg-white border border-stone-200 flex flex-col gap-2">
    <span class="text-xs font-semibold text-orange-700 tabular-nums">02</span>
    <h2 class="text-xl font-bold text-stone-950 m-0">Traceable History</h2>
    <p class="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Every revision stays diffable without cluttering Slack threads or meetings.</p>
  </article>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <article className="min-w-0 p-6 sm:p-8 rounded-xl bg-white border border-stone-200 flex flex-col gap-2">
    <span className="text-xs font-semibold text-orange-700 tabular-nums">01</span>
    <h2 className="text-xl font-bold text-stone-950 m-0">Structured Proposals</h2>
    <p className="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Keep context, alternatives, and decision dates side by side for quick team review.</p>
  </article>
  <article className="min-w-0 p-6 sm:p-8 rounded-xl bg-white border border-stone-200 flex flex-col gap-2">
    <span className="text-xs font-semibold text-orange-700 tabular-nums">02</span>
    <h2 className="text-xl font-bold text-stone-950 m-0">Traceable History</h2>
    <p className="text-sm sm:text-base text-stone-700 leading-relaxed m-0">Every revision stays diffable without cluttering Slack threads or meetings.</p>
  </article>
</section>`,
  },
  {
    id: 'features-checklist-4',
    label: '4-Card Capability Strip',
    description: 'Compact 4-column responsive feature strip with crisp alignment',
    category: 'Features',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
  <article class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 class="text-base font-semibold text-white m-0">Keyboard First</h3>
    <p class="text-sm text-zinc-300 m-0">Shortcuts for nudge, undo, split view, and code drawer.</p>
  </article>
  <article class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 class="text-base font-semibold text-white m-0">Offline Ready</h3>
    <p class="text-sm text-zinc-300 m-0">Bundle standalone HTML ZIP exports with zero CDN dependency.</p>
  </article>
  <article class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 class="text-base font-semibold text-white m-0">Token Driven</h3>
    <p class="text-sm text-zinc-300 m-0">Edit Tailwind v4 @theme variables with live stage updates.</p>
  </article>
  <article class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 class="text-base font-semibold text-white m-0">Safe Motion</h3>
    <p class="text-sm text-zinc-300 m-0">Reduced-motion media rules baked into every template.</p>
  </article>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
  <article className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 className="text-base font-semibold text-white m-0">Keyboard First</h3>
    <p className="text-sm text-zinc-300 m-0">Shortcuts for nudge, undo, split view, and code drawer.</p>
  </article>
  <article className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 className="text-base font-semibold text-white m-0">Offline Ready</h3>
    <p className="text-sm text-zinc-300 m-0">Bundle standalone HTML ZIP exports with zero CDN dependency.</p>
  </article>
  <article className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 className="text-base font-semibold text-white m-0">Token Driven</h3>
    <p className="text-sm text-zinc-300 m-0">Edit Tailwind v4 @theme variables with live stage updates.</p>
  </article>
  <article className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1.5">
    <h3 className="text-base font-semibold text-white m-0">Safe Motion</h3>
    <p className="text-sm text-zinc-300 m-0">Reduced-motion media rules baked into every template.</p>
  </article>
</section>`,
  },

  // Pricing (2)
  {
    id: 'pricing-2-tier',
    label: '2-Tier Pricing Cards',
    description: 'Side-by-side Free vs Pro plan cards with clear CTAs',
    category: 'Pricing',
    html: `<section class="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <article class="min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-6">
    <div class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold text-white m-0">Hobby</h2>
      <p class="text-4xl font-bold text-white tabular-nums m-0">$0<span class="text-sm font-normal text-zinc-400"> / mo</span></p>
      <p class="text-sm text-zinc-300 m-0">Everything needed to build and export static sites locally.</p>
    </div>
    <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-zinc-800 border border-zinc-700 text-white text-sm font-semibold hover:bg-zinc-700 transition-colors">Start Free</button>
  </article>
  <article class="min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border-2 border-amber-400 flex flex-col justify-between gap-6">
    <div class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold text-amber-400 m-0">Studio Pro</h2>
      <p class="text-4xl font-bold text-white tabular-nums m-0">$29<span class="text-sm font-normal text-zinc-400"> / mo</span></p>
      <p class="text-sm text-zinc-300 m-0">Unlimited projects, React Vite export, and audit history.</p>
    </div>
    <button type="button" class="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-amber-400 text-zinc-950 text-sm font-semibold hover:bg-amber-300 transition-colors">Upgrade to Pro</button>
  </article>
</section>`,
    jsx: `<section className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <article className="min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-6">
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-white m-0">Hobby</h2>
      <p className="text-4xl font-bold text-white tabular-nums m-0">$0<span className="text-sm font-normal text-zinc-400"> / mo</span></p>
      <p className="text-sm text-zinc-300 m-0">Everything needed to build and export static sites locally.</p>
    </div>
    <button type="button" className="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-zinc-800 border border-zinc-700 text-white text-sm font-semibold hover:bg-zinc-700 transition-colors">Start Free</button>
  </article>
  <article className="min-w-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border-2 border-amber-400 flex flex-col justify-between gap-6">
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-amber-400 m-0">Studio Pro</h2>
      <p className="text-4xl font-bold text-white tabular-nums m-0">$29<span className="text-sm font-normal text-zinc-400"> / mo</span></p>
      <p className="text-sm text-zinc-300 m-0">Unlimited projects, React Vite export, and audit history.</p>
    </div>
    <button type="button" className="w-full inline-flex items-center justify-center min-h-11 px-4 rounded-lg bg-amber-400 text-zinc-950 text-sm font-semibold hover:bg-amber-300 transition-colors">Upgrade to Pro</button>
  </article>
</section>`,
  },
  {
    id: 'pricing-compare-bar',
    label: 'Light Single-Plan Callout',
    description: 'Clean horizontal pricing banner ideal for open-source or solo products',
    category: 'Pricing',
    html: `<section class="max-w-5xl mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
  <div class="min-w-0 flex flex-col gap-1">
    <span class="text-xs font-semibold uppercase text-orange-700">One Simple License</span>
    <h2 class="text-2xl font-bold text-stone-950 m-0">Own the desktop studio forever.</h2>
    <p class="text-sm text-stone-700 m-0">Includes lifetime minor updates, offline mode, and commercial use.</p>
  </div>
  <div class="flex flex-wrap items-center gap-4 shrink-0">
    <span class="text-3xl font-bold text-stone-950 tabular-nums">$79</span>
    <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Buy License</button>
  </div>
</section>`,
    jsx: `<section className="max-w-5xl mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
  <div className="min-w-0 flex flex-col gap-1">
    <span className="text-xs font-semibold uppercase text-orange-700">One Simple License</span>
    <h2 className="text-2xl font-bold text-stone-950 m-0">Own the desktop studio forever.</h2>
    <p className="text-sm text-stone-700 m-0">Includes lifetime minor updates, offline mode, and commercial use.</p>
  </div>
  <div className="flex flex-wrap items-center gap-4 shrink-0">
    <span className="text-3xl font-bold text-stone-950 tabular-nums">$79</span>
    <button type="button" className="inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Buy License</button>
  </div>
</section>`,
  },

  // Stats (2)
  {
    id: 'stats-kpi-4',
    label: '4-Column KPI Row',
    description: 'Tabular-nums operational metric tiles on dark hairline cards',
    category: 'Stats',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4">
  <div class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span class="text-xs text-zinc-400">Uptime</span>
    <span class="text-2xl sm:text-3xl font-bold text-white tabular-nums">99.98%</span>
  </div>
  <div class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span class="text-xs text-zinc-400">Median Latency</span>
    <span class="text-2xl sm:text-3xl font-bold text-white tabular-nums">18 ms</span>
  </div>
  <div class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span class="text-xs text-zinc-400">Daily Builds</span>
    <span class="text-2xl sm:text-3xl font-bold text-lime-400 tabular-nums">4,820</span>
  </div>
  <div class="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span class="text-xs text-zinc-400">Error Rate</span>
    <span class="text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums">0.03%</span>
  </div>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4">
  <div className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span className="text-xs text-zinc-400">Uptime</span>
    <span className="text-2xl sm:text-3xl font-bold text-white tabular-nums">99.98%</span>
  </div>
  <div className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span className="text-xs text-zinc-400">Median Latency</span>
    <span className="text-2xl sm:text-3xl font-bold text-white tabular-nums">18 ms</span>
  </div>
  <div className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span className="text-xs text-zinc-400">Daily Builds</span>
    <span className="text-2xl sm:text-3xl font-bold text-lime-400 tabular-nums">4,820</span>
  </div>
  <div className="min-w-0 p-5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col gap-1">
    <span className="text-xs text-zinc-400">Error Rate</span>
    <span className="text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums">0.03%</span>
  </div>
</section>`,
  },
  {
    id: 'stats-light-band',
    label: 'Light Metric Band',
    description: 'Three crisp editorial metrics separated by hairline dividers',
    category: 'Stats',
    html: `<section class="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 bg-white border border-stone-200 rounded-2xl">
  <div class="p-6 text-center flex flex-col gap-1">
    <span class="text-3xl font-bold text-stone-950 tabular-nums">140+</span>
    <span class="text-sm text-stone-700">Teams shipping weekly</span>
  </div>
  <div class="p-6 text-center flex flex-col gap-1">
    <span class="text-3xl font-bold text-stone-950 tabular-nums">0.4s</span>
    <span class="text-sm text-stone-700">Cold preview load time</span>
  </div>
  <div class="p-6 text-center flex flex-col gap-1">
    <span class="text-3xl font-bold text-orange-700 tabular-nums">100</span>
    <span class="text-sm text-stone-700">Default audit score</span>
  </div>
</section>`,
    jsx: `<section className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 bg-white border border-stone-200 rounded-2xl">
  <div className="p-6 text-center flex flex-col gap-1">
    <span className="text-3xl font-bold text-stone-950 tabular-nums">140+</span>
    <span className="text-sm text-stone-700">Teams shipping weekly</span>
  </div>
  <div className="p-6 text-center flex flex-col gap-1">
    <span className="text-3xl font-bold text-stone-950 tabular-nums">0.4s</span>
    <span className="text-sm text-stone-700">Cold preview load time</span>
  </div>
  <div className="p-6 text-center flex flex-col gap-1">
    <span className="text-3xl font-bold text-orange-700 tabular-nums">100</span>
    <span className="text-sm text-stone-700">Default audit score</span>
  </div>
</section>`,
  },

  // Testimonials (2)
  {
    id: 'testimonials-dark-pair',
    label: 'Dual Quote Cards (Dark)',
    description: 'Two concise practitioner testimonials without decorative stars',
    category: 'Testimonials',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <blockquote class="min-w-0 m-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-4">
    <p class="text-base text-zinc-100 leading-relaxed m-0">"Finally a visual builder whose diffs I can approve in a pull request without rewriting every line."</p>
    <footer class="text-sm text-zinc-400">Daniel Park · Staff Frontend, RelayHQ</footer>
  </blockquote>
  <blockquote class="min-w-0 m-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-4">
    <p class="text-base text-zinc-100 leading-relaxed m-0">"The live contrast and touch-target audit caught three mobile bugs before QA even opened the staging link."</p>
    <footer class="text-sm text-zinc-400">Suda P. · Product Designer, Northbeam</footer>
  </blockquote>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
  <blockquote className="min-w-0 m-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-4">
    <p className="text-base text-zinc-100 leading-relaxed m-0">"Finally a visual builder whose diffs I can approve in a pull request without rewriting every line."</p>
    <footer className="text-sm text-zinc-400">Daniel Park · Staff Frontend, RelayHQ</footer>
  </blockquote>
  <blockquote className="min-w-0 m-0 p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-4">
    <p className="text-base text-zinc-100 leading-relaxed m-0">"The live contrast and touch-target audit caught three mobile bugs before QA even opened the staging link."</p>
    <footer className="text-sm text-zinc-400">Suda P. · Product Designer, Northbeam</footer>
  </blockquote>
</section>`,
  },
  {
    id: 'testimonials-light-featured',
    label: 'Featured Pull Quote (Light)',
    description: 'Editorial left-ruled quotation block for case studies',
    category: 'Testimonials',
    html: `<blockquote class="max-w-4xl mx-auto m-0 p-6 sm:p-10 rounded-r-xl bg-stone-50 border-l-4 border-orange-700 flex flex-col gap-3">
  <p class="text-xl sm:text-2xl font-medium text-stone-950 leading-relaxed m-0">"We replaced four handoff meetings a week with direct edits and short pull requests."</p>
  <footer class="text-sm font-medium text-stone-700">Mina Takahashi · Head of Design Systems, Harbor</footer>
</blockquote>`,
    jsx: `<blockquote className="max-w-4xl mx-auto m-0 p-6 sm:p-10 rounded-r-xl bg-stone-50 border-l-4 border-orange-700 flex flex-col gap-3">
  <p className="text-xl sm:text-2xl font-medium text-stone-950 leading-relaxed m-0">"We replaced four handoff meetings a week with direct edits and short pull requests."</p>
  <footer className="text-sm font-medium text-stone-700">Mina Takahashi · Head of Design Systems, Harbor</footer>
</blockquote>`,
  },

  // FAQ (2)
  {
    id: 'faq-dark-accordion',
    label: 'Interactive FAQ Accordion (Dark)',
    description: 'Zero-JS native <details> accordion with 44px summary targets',
    category: 'FAQ',
    html: `<section class="max-w-4xl mx-auto flex flex-col gap-3">
  <h2 class="text-2xl font-bold text-white m-0 mb-1">Frequently asked questions</h2>
  <details class="bg-zinc-900 border border-zinc-800 rounded-xl px-5">
    <summary class="min-h-11 py-3 flex items-center justify-between font-semibold text-sm sm:text-base text-white cursor-pointer">Does it leave editor attributes in exported code?</summary>
    <p class="text-sm text-zinc-300 leading-relaxed pb-4 m-0">Never. Runtime instrumentation is injected only inside the sandboxed preview iframe and stripped from source and ZIP exports.</p>
  </details>
  <details class="bg-zinc-900 border border-zinc-800 rounded-xl px-5">
    <summary class="min-h-11 py-3 flex items-center justify-between font-semibold text-sm sm:text-base text-white cursor-pointer">Can I work fully offline without a CDN?</summary>
    <p class="text-sm text-zinc-300 leading-relaxed pb-4 m-0">Yes. Standalone Offline ZIP mode bundles styling directly inside your exported archive.</p>
  </details>
</section>`,
    jsx: `<section className="max-w-4xl mx-auto flex flex-col gap-3">
  <h2 className="text-2xl font-bold text-white m-0 mb-1">Frequently asked questions</h2>
  <details className="bg-zinc-900 border border-zinc-800 rounded-xl px-5">
    <summary className="min-h-11 py-3 flex items-center justify-between font-semibold text-sm sm:text-base text-white cursor-pointer">Does it leave editor attributes in exported code?</summary>
    <p className="text-sm text-zinc-300 leading-relaxed pb-4 m-0">Never. Runtime instrumentation is injected only inside the sandboxed preview iframe and stripped from source and ZIP exports.</p>
  </details>
  <details className="bg-zinc-900 border border-zinc-800 rounded-xl px-5">
    <summary className="min-h-11 py-3 flex items-center justify-between font-semibold text-sm sm:text-base text-white cursor-pointer">Can I work fully offline without a CDN?</summary>
    <p className="text-sm text-zinc-300 leading-relaxed pb-4 m-0">Yes. Standalone Offline ZIP mode bundles styling directly inside your exported archive.</p>
  </details>
</section>`,
  },
  {
    id: 'faq-light-grid',
    label: '2-Column FAQ Grid (Light)',
    description: 'Always-visible scannable Q&A grid for SaaS landing pages',
    category: 'FAQ',
    html: `<section class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 p-6 sm:p-8 bg-white border border-stone-200 rounded-2xl">
  <article class="min-w-0 flex flex-col gap-1.5">
    <h3 class="text-base font-bold text-stone-950 m-0">Can I import an existing folder?</h3>
    <p class="text-sm text-stone-700 leading-relaxed m-0">Open any local HTML, Vite, or React folder directly from the browser or desktop app.</p>
  </article>
  <article class="min-w-0 flex flex-col gap-1.5">
    <h3 class="text-base font-bold text-stone-950 m-0">How does Undo/Redo work?</h3>
    <p class="text-sm text-stone-700 leading-relaxed m-0">Every visual, token, and style-shuffle edit routes through a shared reversible command stack.</p>
  </article>
</section>`,
    jsx: `<section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 p-6 sm:p-8 bg-white border border-stone-200 rounded-2xl">
  <article className="min-w-0 flex flex-col gap-1.5">
    <h3 className="text-base font-bold text-stone-950 m-0">Can I import an existing folder?</h3>
    <p className="text-sm text-stone-700 leading-relaxed m-0">Open any local HTML, Vite, or React folder directly from the browser or desktop app.</p>
  </article>
  <article className="min-w-0 flex flex-col gap-1.5">
    <h3 className="text-base font-bold text-stone-950 m-0">How does Undo/Redo work?</h3>
    <p className="text-sm text-stone-700 leading-relaxed m-0">Every visual, token, and style-shuffle edit routes through a shared reversible command stack.</p>
  </article>
</section>`,
  },

  // Forms (2)
  {
    id: 'form-waitlist-inline',
    label: 'Inline Waitlist Form',
    description: 'Single-row email capture with responsive mobile stacking',
    category: 'Forms',
    html: `<section class="max-w-3xl mx-auto p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-4">
  <h2 class="text-xl sm:text-2xl font-bold text-white m-0">Join the next beta batch</h2>
  <p class="text-sm text-zinc-300 m-0">Receive release notes and early access invites directly in your inbox.</p>
  <form action="#" method="post" class="flex flex-col sm:flex-row gap-3 items-stretch">
    <input type="email" name="email" aria-label="Email address" required placeholder="you@company.com" class="flex-1 min-w-0 min-h-11 px-4 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm" />
    <button type="submit" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors">Request Access</button>
  </form>
</section>`,
    jsx: `<section className="max-w-3xl mx-auto p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-4">
  <h2 className="text-xl sm:text-2xl font-bold text-white m-0">Join the next beta batch</h2>
  <p className="text-sm text-zinc-300 m-0">Receive release notes and early access invites directly in your inbox.</p>
  <form action="#" method="post" className="flex flex-col sm:flex-row gap-3 items-stretch">
    <input type="email" name="email" aria-label="Email address" required placeholder="you@company.com" className="flex-1 min-w-0 min-h-11 px-4 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm" />
    <button type="submit" className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors">Request Access</button>
  </form>
</section>`,
  },
  {
    id: 'form-contact-light',
    label: 'Contact Inquiry Form (Light)',
    description: 'Accessible name, email, and message form with 44px controls',
    category: 'Forms',
    html: `<form action="#" method="post" class="max-w-2xl mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 flex flex-col gap-4">
  <h2 class="text-2xl font-bold text-stone-950 m-0">Send a brief</h2>
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <label class="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
      Name
      <input type="text" name="name" required placeholder="Alex Morgan" class="min-h-11 px-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm" />
    </label>
    <label class="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
      Email
      <input type="email" name="email" required placeholder="alex@team.com" class="min-h-11 px-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm" />
    </label>
  </div>
  <label class="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
    Project Scope
    <textarea name="message" rows="4" placeholder="Timeline, goals, and key pages..." class="p-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm"></textarea>
  </label>
  <button type="submit" class="w-fit inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Send Inquiry</button>
</form>`,
    jsx: `<form action="#" method="post" className="max-w-2xl mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 flex flex-col gap-4">
  <h2 className="text-2xl font-bold text-stone-950 m-0">Send a brief</h2>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <label className="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
      Name
      <input type="text" name="name" required placeholder="Alex Morgan" className="min-h-11 px-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm" />
    </label>
    <label className="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
      Email
      <input type="email" name="email" required placeholder="alex@team.com" className="min-h-11 px-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm" />
    </label>
  </div>
  <label className="flex flex-col gap-1.5 text-sm font-medium text-stone-800">
    Project Scope
    <textarea name="message" rows={4} placeholder="Timeline, goals, and key pages..." className="p-3.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-950 text-sm" />
  </label>
  <button type="submit" className="w-fit inline-flex items-center justify-center min-h-11 px-6 rounded-md bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors">Send Inquiry</button>
</form>`,
  },

  // Footer (2)
  {
    id: 'footer-dark-compact',
    label: 'Compact Dark Footer',
    description: 'Single-row responsive footer with brand copy and accessible links',
    category: 'Footer',
    html: `<footer class="w-full px-4 sm:px-6 lg:px-8 py-6 bg-zinc-950 border-t border-zinc-800">
  <div class="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
    <p class="text-sm text-zinc-400 m-0">Copyright 2026 Studio Kit. Built for fast shipping.</p>
    <nav aria-label="Footer" class="flex flex-wrap items-center gap-2">
      <a href="#privacy" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Privacy</a>
      <a href="#terms" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Terms</a>
      <a href="#status" class="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Status</a>
    </nav>
  </div>
</footer>`,
    jsx: `<footer className="w-full px-4 sm:px-6 lg:px-8 py-6 bg-zinc-950 border-t border-zinc-800">
  <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
    <p className="text-sm text-zinc-400 m-0">Copyright 2026 Studio Kit. Built for fast shipping.</p>
    <nav aria-label="Footer" className="flex flex-wrap items-center gap-2">
      <a href="#privacy" className="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Privacy</a>
      <a href="#terms" className="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Terms</a>
      <a href="#status" className="inline-flex items-center min-h-11 px-3 text-sm text-zinc-300 hover:text-white transition-colors">Status</a>
    </nav>
  </div>
</footer>`,
  },
  {
    id: 'footer-light-columns',
    label: 'Multi-Column Light Footer',
    description: '3-column editorial footer grid with balanced hierarchy',
    category: 'Footer',
    html: `<footer class="w-full px-4 sm:px-6 lg:px-8 py-10 bg-stone-50 border-t border-stone-200">
  <div class="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
    <div class="flex flex-col gap-2">
      <strong class="text-base text-stone-950">FolioPress</strong>
      <p class="text-sm text-stone-700 m-0">Calm software for structured teams.</p>
    </div>
    <nav aria-label="Product" class="flex flex-col items-start gap-1">
      <span class="text-xs font-semibold uppercase text-stone-600 px-2 mb-1">Product</span>
      <a href="#features" class="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Features</a>
      <a href="#pricing" class="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Pricing</a>
    </nav>
    <nav aria-label="Company" class="flex flex-col items-start gap-1">
      <span class="text-xs font-semibold uppercase text-stone-600 px-2 mb-1">Company</span>
      <a href="#changelog" class="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Changelog</a>
      <a href="#contact" class="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Contact</a>
    </nav>
  </div>
</footer>`,
    jsx: `<footer className="w-full px-4 sm:px-6 lg:px-8 py-10 bg-stone-50 border-t border-stone-200">
  <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
    <div className="flex flex-col gap-2">
      <strong className="text-base text-stone-950">FolioPress</strong>
      <p className="text-sm text-stone-700 m-0">Calm software for structured teams.</p>
    </div>
    <nav aria-label="Product" className="flex flex-col items-start gap-1">
      <span className="text-xs font-semibold uppercase text-stone-600 px-2 mb-1">Product</span>
      <a href="#features" className="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Features</a>
      <a href="#pricing" className="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Pricing</a>
    </nav>
    <nav aria-label="Company" className="flex flex-col items-start gap-1">
      <span className="text-xs font-semibold uppercase text-stone-600 px-2 mb-1">Company</span>
      <a href="#changelog" className="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Changelog</a>
      <a href="#contact" className="inline-flex items-center min-h-11 px-2 text-sm text-stone-800 hover:text-stone-950 transition-colors">Contact</a>
    </nav>
  </div>
</footer>`,
  },

  // Thai Copy (2)
  {
    id: 'thai-hero-card',
    label: 'Thai Hero Banner',
    description: 'Bilingual Thai-English hero locked to tracking-normal (letter-spacing: 0)',
    category: 'Thai Copy',
    html: `<section class="max-w-5xl mx-auto p-6 sm:p-10 rounded-2xl bg-white border border-slate-200 flex flex-col gap-4 tracking-normal">
  <span class="w-fit px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold tracking-normal">พร้อมใช้งานภาษาไทยเต็มรูปแบบ</span>
  <h2 class="text-2xl sm:text-4xl font-bold text-slate-950 leading-snug m-0 tracking-normal">ออกแบบหน้าเว็บภาษาไทยให้คมชัด วรรณยุกต์ไม่ซ้อน</h2>
  <p class="text-base text-slate-700 leading-relaxed m-0 max-w-2xl tracking-normal">ตั้งค่าระยะห่างตัวอักษรเป็นศูนย์อัตโนมัติ (letter-spacing: 0) และใช้ปุ่มขนาดมาตรฐานไม่น้อยกว่า 44px เพื่อรองรับมือถือทุกรุ่น</p>
  <div class="flex flex-wrap items-center gap-3 pt-1">
    <button type="button" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors tracking-normal">เริ่มต้นใช้งาน</button>
    <a href="#details" class="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-sm font-medium hover:bg-slate-200 transition-colors tracking-normal">ดูรายละเอียด</a>
  </div>
</section>`,
    jsx: `<section className="max-w-5xl mx-auto p-6 sm:p-10 rounded-2xl bg-white border border-slate-200 flex flex-col gap-4 tracking-normal">
  <span className="w-fit px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold tracking-normal">พร้อมใช้งานภาษาไทยเต็มรูปแบบ</span>
  <h2 className="text-2xl sm:text-4xl font-bold text-slate-950 leading-snug m-0 tracking-normal">ออกแบบหน้าเว็บภาษาไทยให้คมชัด วรรณยุกต์ไม่ซ้อน</h2>
  <p className="text-base text-slate-700 leading-relaxed m-0 max-w-2xl tracking-normal">ตั้งค่าระยะห่างตัวอักษรเป็นศูนย์อัตโนมัติ (letter-spacing: 0) และใช้ปุ่มขนาดมาตรฐานไม่น้อยกว่า 44px เพื่อรองรับมือถือทุกรุ่น</p>
  <div className="flex flex-wrap items-center gap-3 pt-1">
    <button type="button" className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors tracking-normal">เริ่มต้นใช้งาน</button>
    <a href="#details" className="inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-sm font-medium hover:bg-slate-200 transition-colors tracking-normal">ดูรายละเอียด</a>
  </div>
</section>`,
  },
  {
    id: 'thai-cta-strip',
    label: 'Thai Contact CTA Strip',
    description: 'High-contrast dark bilingual CTA band with tracking-normal lock',
    category: 'Thai Copy',
    html: `<section class="max-w-5xl mx-auto p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 tracking-normal">
  <div class="min-w-0 flex flex-col gap-1">
    <h3 class="text-xl font-bold text-white m-0 tracking-normal">ต้องการคำแนะนำก่อนเริ่มโปรเจกต์?</h3>
    <p class="text-sm text-zinc-300 m-0 tracking-normal">นัดคุยกับทีมวิศวกรเพื่อวางโครงสร้างและประเมินระยะเวลาฟรี 30 นาที</p>
  </div>
  <button type="button" class="shrink-0 inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors tracking-normal">นัดหมายพูดคุย</button>
</section>`,
    jsx: `<section className="max-w-5xl mx-auto p-6 sm:p-8 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 tracking-normal">
  <div className="min-w-0 flex flex-col gap-1">
    <h3 className="text-xl font-bold text-white m-0 tracking-normal">ต้องการคำแนะนำก่อนเริ่มโปรเจกต์?</h3>
    <p className="text-sm text-zinc-300 m-0 tracking-normal">นัดคุยกับทีมวิศวกรเพื่อวางโครงสร้างและประเมินระยะเวลาฟรี 30 นาที</p>
  </div>
  <button type="button" className="shrink-0 inline-flex items-center justify-center min-h-11 px-6 rounded-lg bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition-colors tracking-normal">นัดหมายพูดคุย</button>
</section>`,
  },
];

export function getLibraryTemplate(id: string): LibraryTemplateSpec | undefined {
  return LIBRARY_TEMPLATES.find((t) => t.id === id);
}

export function listTemplatesByCategory(
  category: TemplateCategory | 'all',
): readonly LibraryTemplateSpec[] {
  if (category === 'all') return LIBRARY_TEMPLATES;
  return LIBRARY_TEMPLATES.filter((t) => t.category === category);
}

export function listSectionsByCategory(
  category: SectionCategory | 'all',
): readonly SectionLibraryItem[] {
  if (category === 'all') return SECTION_LIBRARY;
  return SECTION_LIBRARY.filter((s) => s.category === category);
}
