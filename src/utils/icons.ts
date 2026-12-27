import {
  createElement,
  Sun,
  Moon,
  Save,
  Cloud,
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
  AlertCircle,
  KeyRound,
  Mail,
  Lock,
  Copy,
  RefreshCw,
  Download,
  Upload,
  Search,
  type IconNode
} from 'lucide';

export const ICONS = {
  sun: Sun,
  moon: Moon,
  save: Save,
  cloud: Cloud,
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
  alertCircle: AlertCircle,
  keyRound: KeyRound,
  mail: Mail,
  lock: Lock,
  copy: Copy,
  refreshCw: RefreshCw,
  download: Download,
  upload: Upload,
  search: Search
} as const satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/**
 * Render a crisp, accessible Lucide SVG icon as an HTML string.
 */
export function iconSvg(name: IconName, className = 'w-4 h-4'): string {
  const node = ICONS[name];
  const svgEl = createElement(node);
  svgEl.setAttribute('class', className);
  svgEl.setAttribute('aria-hidden', 'true');
  svgEl.setAttribute('stroke-width', '2');
  return svgEl.outerHTML;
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
