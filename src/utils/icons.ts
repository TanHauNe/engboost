import {
  createElement,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Flame,
  FlaskConical,
  Inbox,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Link,
  List,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Mic,
  Monitor,
  Moon,
  NotebookPen,
  Package,
  Pause,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Trophy,
  Unplug,
  Upload,
  User,
  Volume2,
  Wifi,
  WifiOff,
  Wrench,
  X,
  XCircle,
  Zap,
  type IconNode
} from 'lucide';
import { escapeAttr } from './helpers';

export const ICONS = {
  alertCircle: AlertCircle,
  alertTriangle: AlertTriangle,
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  bookmark: Bookmark,
  bookOpen: BookOpen,
  calendar: Calendar,
  check: Check,
  checkCircle2: CheckCircle2,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  chevronUp: ChevronUp,
  circle: Circle,
  clock: Clock,
  cloud: Cloud,
  cloudOff: CloudOff,
  copy: Copy,
  download: Download,
  eye: Eye,
  eyeOff: EyeOff,
  fileJson: FileJson,
  fileSpreadsheet: FileSpreadsheet,
  flame: Flame,
  flaskConical: FlaskConical,
  inbox: Inbox,
  info: Info,
  keyRound: KeyRound,
  layers: Layers,
  layoutDashboard: LayoutDashboard,
  layoutGrid: LayoutGrid,
  lightbulb: Lightbulb,
  link: Link,
  list: List,
  lock: Lock,
  logIn: LogIn,
  logOut: LogOut,
  mail: Mail,
  menu: Menu,
  mic: Mic,
  monitor: Monitor,
  moon: Moon,
  notebookPen: NotebookPen,
  package: Package,
  pause: Pause,
  penLine: PenLine,
  play: Play,
  plus: Plus,
  refreshCw: RefreshCw,
  rotateCcw: RotateCcw,
  save: Save,
  search: Search,
  settings: Settings,
  shieldCheck: ShieldCheck,
  shuffle: Shuffle,
  slidersHorizontal: SlidersHorizontal,
  sparkles: Sparkles,
  sun: Sun,
  target: Target,
  trash2: Trash2,
  trophy: Trophy,
  unplug: Unplug,
  upload: Upload,
  user: User,
  volume2: Volume2,
  wifi: Wifi,
  wifiOff: WifiOff,
  wrench: Wrench,
  x: X,
  xCircle: XCircle,
  zap: Zap
} as const satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/**
 * Render a crisp, accessible monochrome Lucide SVG icon as an HTML string.
 * Unified stroke-width 1.75 across the entire design system (Linear / shadcn/ui standard).
 */
export function iconSvg(name: IconName, className = 'w-4 h-4'): string {
  const node = ICONS[name];
  if (typeof document !== 'undefined') {
    const svgEl = createElement(node);
    svgEl.setAttribute('class', className);
    svgEl.setAttribute('aria-hidden', 'true');
    svgEl.setAttribute('stroke-width', '1.75');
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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${escapeAttr(className)}" aria-hidden="true">${inner}</svg>`;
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
