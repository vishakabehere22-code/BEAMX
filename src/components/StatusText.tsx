import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { DesignStatus } from '../types/beam.ts';

interface StatusTextProps {
  status: DesignStatus;
  compact?: boolean;
}

export function StatusText({ status, compact = false }: StatusTextProps) {
  const config: Record<DesignStatus, { color: string; Icon: typeof CheckCircle2; label: string }> = {
    SAFE: { color: 'text-emerald-700', Icon: CheckCircle2, label: 'SAFE' },
    'REQUIRES REVISION': { color: 'text-amber-700', Icon: AlertTriangle, label: 'REQUIRES REVISION' },
    UNSAFE: { color: 'text-red-700', Icon: XCircle, label: 'UNSAFE' },
    'NOT VERIFIED': { color: 'text-slate-600', Icon: HelpCircle, label: 'NOT VERIFIED' },
  };
  const { color, Icon, label } = config[status] || config['NOT VERIFIED'];

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 ${compact ? 'text-xs' : 'text-xs tracking-wide'} ${color}`}>
      <Icon className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
      {label}
    </span>
  );
}
