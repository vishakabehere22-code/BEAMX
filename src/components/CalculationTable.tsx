import { CalculationStep } from '../types/beam.ts';
import { StatusText } from './StatusText.tsx';

interface CalculationTableProps {
  title: string;
  subtitle?: string;
  steps: CalculationStep[];
}

export function CalculationTable({ title, subtitle, steps }: CalculationTableProps) {
  if (!steps || steps.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <span className="text-xs text-slate-500">{subtitle}</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Step</th>
              <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Clause</th>
              <th className="py-2.5 px-4 font-semibold">Equation & Substitution</th>
              <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">Result</th>
              <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {steps.map((step, i) => (
              <tr key={`${step.title}-${i}`} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3 px-4 align-top font-medium text-slate-900 min-w-[170px]">
                  <div>{step.title}</div>
                  {step.note && <div className="text-[11px] font-normal text-slate-500 mt-0.5 leading-snug">{step.note}</div>}
                </td>
                <td className="py-3 px-4 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                  {step.clause}
                </td>
                <td className="py-3 px-4 align-top min-w-[260px]">
                  <div className="font-mono text-[11px] text-slate-800">{step.formula}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">{step.substitution}</div>
                </td>
                <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {step.result}
                  {step.unit ? <span className="text-slate-500 font-normal ml-1">{step.unit}</span> : null}
                </td>
                <td className="py-3 px-4 align-top whitespace-nowrap">
                  {step.status ? <StatusText status={step.status} compact /> : <span className="text-slate-400">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
