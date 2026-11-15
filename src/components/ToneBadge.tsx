import { Loader2, AlertTriangle } from 'lucide-react';
import { ToneResult, ToneStatus } from '@/hooks/useToneAnalysis';
import { cn } from '@/lib/utils';

const EMOJI_MAP: Record<string, string> = {
  joy: '😊',
  sadness: '😔',
  anger: '😡',
  fear: '😨',
  excitement: '🤩',
  surprise: '😲',
  neutral: '😐',
  disgust: '🤢',
  trust: '🤝',
};

const LABEL_COLORS: Record<string, string> = {
  joy: 'bg-amber-50 text-amber-700 ring-amber-200',
  sadness: 'bg-blue-50 text-blue-700 ring-blue-200',
  anger: 'bg-rose-50 text-rose-700 ring-rose-200',
  fear: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  excitement: 'bg-orange-50 text-orange-700 ring-orange-200',
  surprise: 'bg-violet-50 text-violet-700 ring-violet-200',
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200',
  disgust: 'bg-green-50 text-green-700 ring-green-200',
  trust: 'bg-teal-50 text-teal-700 ring-teal-200',
};

interface ToneBadgeProps {
  status: ToneStatus;
  result: ToneResult | null;
}

export function ToneBadge({ status, result }: ToneBadgeProps) {
  if (status === 'idle' || (status === 'done' && !result)) {
    return null;
  }

  if (status === 'loading') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-500 ring-1 ring-slate-200 animate-fade-in">
        <Loader2 className="w-3 h-3 animate-spin" />
        Analyzing…
      </span>
    );
  }

  if (status === 'error' || !result) {
    return null;
  }

  const emoji = EMOJI_MAP[result.label] ?? '😐';
  const colorClass = LABEL_COLORS[result.label] ?? LABEL_COLORS.neutral;
  const confidence = Math.round(result.score * 100);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ring-1 animate-fade-in',
        colorClass
      )}
    >
      <span className="text-sm leading-none">{emoji}</span>
      <span className="capitalize">{result.label}</span>
      <span className="opacity-70">·</span>
      <span>{confidence}%</span>
      {result.isOffensive && (
        <span className="inline-flex items-center gap-0.5 text-rose-600 font-semibold">
          <AlertTriangle className="w-3 h-3" />
          (Offensive)
        </span>
      )}
    </span>
  );
}
