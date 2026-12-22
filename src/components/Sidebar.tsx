import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  ChevronRight,
  Compass,
  Columns2,
  FileText,
  History,
  Layers,
  LayoutDashboard,
  PlusSquare,
  Ruler,
  Scale,
  Settings,
  TrendingDown,
  TrendingUp,
  Weight,
  X,
} from 'lucide-react';
import { NavSection } from '../utils/defaults.ts';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: Array<{ id: NavSection; label: string; Icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
      { id: 'new_design', label: 'New Beam Design', Icon: PlusSquare },
      { id: 'compare', label: 'Compare Beams', Icon: Scale },
      { id: 'history', label: 'Design History', Icon: History },
    ],
  },
  {
    label: 'Input & Loads',
    items: [
      { id: 'geometry', label: 'Beam Geometry', Icon: Ruler },
      { id: 'loads', label: 'Load Analysis', Icon: Weight },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { id: 'analysis', label: 'Structural Analysis', Icon: Activity },
      { id: 'sfd', label: 'SFD Diagram', Icon: BarChart3 },
      { id: 'bmd', label: 'BMD Diagram', Icon: TrendingUp },
      { id: 'deflection', label: 'Deflection Analysis', Icon: TrendingDown },
    ],
  },
  {
    label: 'Design & Detailing',
    items: [
      { id: 'rcc_design', label: 'RCC Design', Icon: Calculator },
      { id: 'dev_length', label: 'Development Length', Icon: BookOpen },
      { id: 'detailing', label: 'Reinforcement Detailing', Icon: Layers },
      { id: 't_beam', label: 'T-Beam Design', Icon: Columns2 },
      { id: 'l_beam', label: 'L-Beam Design', Icon: Compass },
    ],
  },
  {
    label: 'Documentation',
    items: [
      { id: 'reports', label: 'Reports', Icon: FileText },
      { id: 'settings', label: 'Settings', Icon: Settings },
    ],
  },
];

export function Sidebar({ active, onSelect, mobileOpen, onCloseMobile }: SidebarProps) {
  const content = (
    <div className="flex flex-col h-full bg-[#0B1528] text-slate-200 select-none">
      {/* Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#1A2942] shrink-0">
        <button
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left focus:outline-none"
        >
          <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 7h18M6 7v10M18 7v10M4 17h16" strokeLinecap="round" />
              <circle cx="8" cy="14" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="12" cy="14" r="1.2" fill="currentColor" stroke="none" />
              <circle cx="16" cy="14" r="1.2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white leading-none">BEAMX</div>
            <div className="text-[11px] text-slate-400 mt-0.5 leading-none">Smart RCC Designer</div>
          </div>
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#162744]"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto sidebar-scroll py-4 px-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ id, label, Icon }) => {
                const isActive = active === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      onSelect(id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#162B4E] text-white font-medium'
                        : 'text-slate-300 hover:text-white hover:bg-[#11203B]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#38BDF8]' : 'text-slate-400'}`} />
                      <span className="truncate">{label}</span>
                    </span>
                    {isActive && <ChevronRight className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Code Standard Footer */}
      <div className="px-5 py-3.5 border-t border-[#1A2942] shrink-0">
        <div className="text-[11px] text-slate-400">Design Standard</div>
        <div className="text-xs font-medium text-slate-200 mt-0.5">IS 456:2000 · Limit State</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0 border-r border-[#1A2942]">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
