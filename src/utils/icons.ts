import {
  createElement,
  Sun,
  Moon,
  Monitor,
  Save,
  Cloud,
  CloudOff,
  Sparkles,
  Plus,
  LogIn,
  LogOut,
  User,
  ShieldCheck,
  X,
  Volume2,
  Trash2,
  RotateCcw,
  Check,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  KeyRound,
  Mail,
  Lock,
  Copy,
  RefreshCw,
  Download,
  Upload,
  Search,
  Wifi,
  WifiOff,
  Clock,
  Layers,
  Lightbulb,
  Bookmark,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List,
  type IconNode
} from 'lucide';

export const ICONS = {
  sun: Sun,
  moon: Moon,
  monitor: Monitor,
  save: Save,
  cloud: Cloud,
  cloudOff: CloudOff,
  sparkles: Sparkles,
  plus: Plus,
  logIn: LogIn,
  logOut: LogOut,
  user: User,
  shieldCheck: ShieldCheck,
  x: X,
  volume2: Volume2,
  trash2: Trash2,
  rotateCcw: RotateCcw,
  check: Check,
  checkCircle2: CheckCircle2,
  alertCircle: AlertCircle,
  alertTriangle: AlertTriangle,
  info: Info,
  keyRound: KeyRound,
  mail: Mail,
  lock: Lock,
  copy: Copy,
  refreshCw: RefreshCw,
  download: Download,
  upload: Upload,
  search: Search,
  wifi: Wifi,
  wifiOff: WifiOff,
  clock: Clock,
  layers: Layers,
  lightbulb: Lightbulb,
  bookmark: Bookmark,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  layoutGrid: LayoutGrid,
  list: List
} as const satisfies Record<string, IconNode>;

import { escapeAttr } from './helpers';

export type IconName = keyof typeof ICONS;

/**
 * Render a crisp, accessible Lucide SVG icon as an HTML string.
 * Unified stroke-width 1.65 across the entire design system (Linear / Shadcn standard).
 * Works cleanly in both browser DOM and Node/Vitest environments.
 */
export function iconSvg(name: IconName, className = 'w-4 h-4'): string {
  const node = ICONS[name];
  if (typeof document !== 'undefined') {
    const svgEl = createElement(node);
    svgEl.setAttribute('class', className);
    svgEl.setAttribute('aria-hidden', 'true');
    svgEl.setAttribute('stroke-width', '1.65');
    return svgEl.outerHTML;
  }
  const [, , children = []] = node;
  const inner = children
    .map(([tag, attrs]) => {
      const attrStr = Object.entries(attrs)
        .map(([k, v]) => `${k}="${escapeAttr(String(v))}"`)
        .join(' ');
      return `<${tag} ${attrStr}></${tag}>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" class="${escapeAttr(className)}" aria-hidden="true">${inner}</svg>`;
}

/**
 * Hydrate all `[data-icon="<name>"]` placeholders in the DOM with Lucide SVGs.
 */
export function hydrateStaticIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const name = el.dataset.icon as IconName | undefined;
    if (!name || !(name in ICONS)) return;
    const cls = el.dataset.iconClass || 'w-4 h-4';
    el.innerHTML = iconSvg(name, cls);
  });
}
