/**
 * Smart Tailwind class merger & property parser powered by `tailwind-merge`.
 * Pure TypeScript — safe in both Browser VFS and Node Daemon.
 */

import { twMerge } from 'tailwind-merge';

export type BreakpointPrefix = '' | 'sm:' | 'md:' | 'lg:' | 'xl:';

export const BREAKPOINT_PREFIXES: ReadonlyArray<{ id: BreakpointPrefix; label: string }> = [
  { id: '', label: 'Base' },
  { id: 'sm:', label: 'sm:' },
  { id: 'md:', label: 'md:' },
  { id: 'lg:', label: 'lg:' },
  { id: 'xl:', label: 'xl:' },
];

export interface ParsedClassProps {
  display: 'block' | 'flex' | 'inline-flex' | 'grid' | 'hidden' | 'other';
  flexDirection: 'row' | 'col';
  alignItems: string;
  justifyContent: string;
  gap: string;
  widthMode: 'fixed' | 'hug' | 'fill';
  heightMode: 'fixed' | 'hug' | 'fill';
  widthToken: string;
  heightToken: string;
  padding: { top: string; right: string; bottom: string; left: string };
  margin: { top: string; right: string; bottom: string; left: string };
  fontSize: string;
  fontWeight: string;
  fontFamily: string;
  leading: string;
  tracking: string;
  tabularNums: boolean;
  textAlign: string;
  textColor: string;
  bgColor: string;
  radius: string;
  border: string;
  borderWidth: string;
  borderColor: string;
  shadow: string;
  opacity: string;
}

export function splitClasses(raw: string): string[] {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Removes explicit tokens / regex matches and merges additions via `tailwind-merge`
 * so `p-2` -> `p-4` replaces cleanly instead of duplicating conflicting utilities.
 */
export function mergeClasses(
  existing: string,
  additions: readonly string[],
  removals: readonly (string | RegExp)[] = [],
): string {
  const filtered = splitClasses(existing).filter((cls) => {
    for (const rule of removals) {
      if (typeof rule === 'string') {
        if (cls === rule) return false;
      } else if (rule.test(cls)) {
        return false;
      }
    }
    return true;
  });

  const cleanAdditions = additions.flatMap((a) => splitClasses(a));
  return twMerge([...filtered, ...cleanAdditions].join(' ')).trim();
}

export function extractClassTokens(className: string, breakpoint: BreakpointPrefix = ''): ParsedClassProps {
  const allTokens = splitClasses(className);
  const tokens = breakpoint
    ? allTokens.filter((t) => t.startsWith(breakpoint)).map((t) => t.slice(breakpoint.length))
    : allTokens.filter((t) => !/^(?:sm|md|lg|xl|2xl):/.test(t));
  const props: ParsedClassProps = {
    display: 'other',
    flexDirection: 'row',
    alignItems: '',
    justifyContent: '',
    gap: '',
    widthMode: 'fixed',
    heightMode: 'fixed',
    widthToken: '',
    heightToken: '',
    padding: { top: '', right: '', bottom: '', left: '' },
    margin: { top: '', right: '', bottom: '', left: '' },
    fontSize: '',
    fontWeight: '',
    fontFamily: '',
    leading: '',
    tracking: '',
    tabularNums: false,
    textAlign: '',
    textColor: '',
    bgColor: '',
    radius: '',
    border: '',
    borderWidth: '',
    borderColor: '',
    shadow: '',
    opacity: '',
  };

  for (const t of tokens) {
    if (t === 'block' || t === 'flex' || t === 'inline-flex' || t === 'grid' || t === 'hidden') {
      props.display = t;
    } else if (t === 'flex-row') {
      props.flexDirection = 'row';
    } else if (t === 'flex-col') {
      props.flexDirection = 'col';
    } else if (t.startsWith('items-')) {
      props.alignItems = t;
    } else if (t.startsWith('justify-')) {
      props.justifyContent = t;
    } else if (/^gap-[\d.[\]pxrem-]+$/.test(t)) {
      props.gap = t;
    } else if (t === 'w-fit') {
      props.widthMode = 'hug';
      props.widthToken = t;
    } else if (t === 'w-full' || t === 'flex-1') {
      props.widthMode = 'fill';
      props.widthToken = t;
    } else if (/^w-.+/.test(t)) {
      props.widthMode = 'fixed';
      props.widthToken = t;
    } else if (t === 'h-fit') {
      props.heightMode = 'hug';
      props.heightToken = t;
    } else if (t === 'h-full') {
      props.heightMode = 'fill';
      props.heightToken = t;
    } else if (/^h-.+/.test(t)) {
      props.heightMode = 'fixed';
      props.heightToken = t;
    } else if (/^p-(.+)$/.test(t)) {
      const v = t.slice(2);
      props.padding = { top: v, right: v, bottom: v, left: v };
    } else if (/^px-(.+)$/.test(t)) {
      const v = t.slice(3);
      props.padding.left = v;
      props.padding.right = v;
    } else if (/^py-(.+)$/.test(t)) {
      const v = t.slice(3);
      props.padding.top = v;
      props.padding.bottom = v;
    } else if (/^pt-(.+)$/.test(t)) {
      props.padding.top = t.slice(3);
    } else if (/^pr-(.+)$/.test(t)) {
      props.padding.right = t.slice(3);
    } else if (/^pb-(.+)$/.test(t)) {
      props.padding.bottom = t.slice(3);
    } else if (/^pl-(.+)$/.test(t)) {
      props.padding.left = t.slice(3);
    } else if (/^m-(.+)$/.test(t)) {
      const v = t.slice(2);
      props.margin = { top: v, right: v, bottom: v, left: v };
    } else if (/^mx-(.+)$/.test(t)) {
      const v = t.slice(3);
      props.margin.left = v;
      props.margin.right = v;
    } else if (/^my-(.+)$/.test(t)) {
      const v = t.slice(3);
      props.margin.top = v;
      props.margin.bottom = v;
    } else if (/^mt-(.+)$/.test(t)) {
      props.margin.top = t.slice(3);
    } else if (/^mr-(.+)$/.test(t)) {
      props.margin.right = t.slice(3);
    } else if (/^mb-(.+)$/.test(t)) {
      props.margin.bottom = t.slice(3);
    } else if (/^ml-(.+)$/.test(t)) {
      props.margin.left = t.slice(3);
    } else if (/^text-(xs|sm|base|lg|[2-9]?xl)$/.test(t)) {
      props.fontSize = t;
    } else if (/^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.test(t)) {
      props.fontWeight = t;
    } else if (/^font-(sans|serif|mono|\[.+\])$/.test(t)) {
      props.fontFamily = t;
    } else if (/^leading-/.test(t)) {
      props.leading = t;
    } else if (/^tracking-/.test(t)) {
      props.tracking = t;
    } else if (t === 'tabular-nums') {
      props.tabularNums = true;
    } else if (/^text-(left|center|right|justify|start|end)$/.test(t)) {
      props.textAlign = t;
    } else if (/^text-/.test(t)) {
      props.textColor = t;
    } else if (/^bg-/.test(t)) {
      props.bgColor = t;
    } else if (t === 'rounded' || t.startsWith('rounded-')) {
      props.radius = t;
    } else if (t === 'border' || /^border-(0|2|4|8|none)$/.test(t)) {
      props.borderWidth = t;
      props.border = props.border ? `${props.border} ${t}` : t;
    } else if (/^border-(solid|dashed|dotted|[a-z]+-\d+|\[)/.test(t)) {
      props.borderColor = t;
      props.border = props.border ? `${props.border} ${t}` : t;
    } else if (t === 'shadow' || /^shadow-/.test(t)) {
      props.shadow = t;
    } else if (/^opacity-/.test(t)) {
      props.opacity = t;
    }
  }

  return props;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scopeRemovalRule(rule: string | RegExp, breakpoint: BreakpointPrefix): string | RegExp {
  if (!breakpoint) {
    if (typeof rule === 'string') return rule;
    const src = rule.source;
    return src.startsWith('^') ? new RegExp(`^${src.slice(1)}`, rule.flags) : rule;
  }
  const esc = escapeRegExp(breakpoint);
  if (typeof rule === 'string') return `${breakpoint}${rule}`;
  const src = rule.source;
  if (src.startsWith('^')) {
    return new RegExp(`^${esc}${src.slice(1)}`, rule.flags);
  }
  return new RegExp(`${esc}${src}`, rule.flags);
}

export function classUpdateForControl(
  controlKey: string,
  value: string,
  breakpoint: BreakpointPrefix = '',
): { add: string[]; remove: (string | RegExp)[] } {
  const base = classUpdateForBaseControl(controlKey, value);
  if (!breakpoint) return base;
  return {
    add: base.add.map((tok) => `${breakpoint}${tok}`),
    remove: base.remove.map((rule) => scopeRemovalRule(rule, breakpoint)),
  };
}

function classUpdateForBaseControl(
  controlKey: string,
  value: string,
): { add: string[]; remove: (string | RegExp)[] } {
  const v = value.trim();
  switch (controlKey) {
    case 'display':
      return {
        add: v ? [v] : [],
        remove: [/^(block|flex|inline-flex|grid|hidden|inline-block|inline)$/],
      };
    case 'flexDirection':
      return {
        add: v ? [`flex-${v}`] : [],
        remove: [/^flex-(row|col)(-reverse)?$/],
      };
    case 'alignItems':
      return { add: v ? [v] : [], remove: [/^items-/] };
    case 'justifyContent':
      return { add: v ? [v] : [], remove: [/^justify-/] };
    case 'gap':
      return { add: v ? [`gap-${v}`] : [], remove: [/^gap-/] };
    case 'widthMode':
      if (v === 'hug') return { add: ['w-fit'], remove: [/^w-/, 'flex-1'] };
      if (v === 'fill') return { add: ['w-full'], remove: [/^w-/] };
      return { add: [], remove: ['w-fit', 'w-full', 'flex-1'] };
    case 'heightMode':
      if (v === 'hug') return { add: ['h-fit'], remove: [/^h-/] };
      if (v === 'fill') return { add: ['h-full'], remove: [/^h-/] };
      return { add: [], remove: ['h-fit', 'h-full'] };
    case 'widthToken':
      return { add: v ? [v] : [], remove: [/^w-/] };
    case 'heightToken':
      return { add: v ? [v] : [], remove: [/^h-/] };
    case 'pt':
      return { add: v ? [`pt-${v}`] : [], remove: [/^pt-/] };
    case 'pr':
      return { add: v ? [`pr-${v}`] : [], remove: [/^pr-/] };
    case 'pb':
      return { add: v ? [`pb-${v}`] : [], remove: [/^pb-/] };
    case 'pl':
      return { add: v ? [`pl-${v}`] : [], remove: [/^pl-/] };
    case 'p':
      return { add: v ? [`p-${v}`] : [], remove: [/^p[xytrbl]?-/] };
    case 'mt':
      return { add: v ? [`mt-${v}`] : [], remove: [/^mt-/] };
    case 'mr':
      return { add: v ? [`mr-${v}`] : [], remove: [/^mr-/] };
    case 'mb':
      return { add: v ? [`mb-${v}`] : [], remove: [/^mb-/] };
    case 'ml':
      return { add: v ? [`ml-${v}`] : [], remove: [/^ml-/] };
    case 'm':
      return { add: v ? [`m-${v}`] : [], remove: [/^m[xytrbl]?-/] };
    case 'fontSize':
      return { add: v ? [v] : [], remove: [/^text-(xs|sm|base|lg|[2-9]?xl)$/] };
    case 'fontWeight':
      return { add: v ? [v] : [], remove: [/^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/] };
    case 'fontFamily':
      return { add: v ? [v] : [], remove: [/^font-(sans|serif|mono|\[.+\])$/] };
    case 'leading':
      return { add: v ? [v] : [], remove: [/^leading-/] };
    case 'tracking':
      return { add: v ? [v] : [], remove: [/^tracking-/] };
    case 'tabularNums':
      return v === 'on' ? { add: ['tabular-nums'], remove: [] } : { add: [], remove: ['tabular-nums'] };
    case 'textAlign':
      return { add: v ? [v] : [], remove: [/^text-(left|center|right|justify|start|end)$/] };
    case 'textColor':
      return { add: v ? [v] : [], remove: [/^text-(?!xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)/] };
    case 'bgColor':
      return { add: v ? [v] : [], remove: [/^bg-/] };
    case 'radius':
      return { add: v ? [v] : [], remove: [/^rounded($|-)/] };
    case 'borderWidth':
      return {
        add: v ? [v] : [],
        remove: [/^border($|-(0|2|4|8|none))$/],
      };
    case 'borderColor':
      return {
        add: v ? [v] : [],
        remove: [/^border-(?!0|2|4|8|none|solid|dashed|dotted)/],
      };
    case 'shadow':
      return { add: v ? [v] : [], remove: [/^shadow($|-)/] };
    case 'opacity':
      return { add: v ? [v] : [], remove: [/^opacity-/] };
    default:
      return { add: v ? [v] : [], remove: [] };
  }
}
