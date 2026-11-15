import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

export interface ToneResult {
  label: string;
  score: number;
  isOffensive: boolean;
}

export type ToneStatus = 'idle' | 'loading' | 'done' | 'error';

const DEBOUNCE_MS = 600;

export function useToneAnalysis() {
  const [result, setResult] = useState<ToneResult | null>(null);
  const [status, setStatus] = useState<ToneStatus>('idle');
  const reqIdRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const analyze = useCallback(async (text: string) => {
    const trimmed = text.trim();

    if (trimmed.length === 0) {
      setResult(null);
      setStatus('idle');
      return;
    }

    setStatus('loading');
    const currentReqId = ++reqIdRef.current;

    try {
      const { data, error } = await supabase.functions.invoke('analyze-tone', {
        body: { text: trimmed },
      });

      // Ignore stale responses from superseded debounced calls
      if (currentReqId !== reqIdRef.current) return;

      if (error || !data || typeof data.label !== 'string') {
        setStatus('error');
        setResult(null);
        return;
      }

      setResult(data as ToneResult);
      setStatus('done');
    } catch {
      if (currentReqId !== reqIdRef.current) return;
      setStatus('error');
      setResult(null);
    }
  }, []);

  // Debounced trigger — call this on every text change.
  const debouncedAnalyze = useCallback(
    (text: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      const trimmed = text.trim();
      if (trimmed.length === 0) {
        setResult(null);
        setStatus('idle');
        return;
      }

      setStatus('loading');
      timerRef.current = setTimeout(() => {
        analyze(text);
      }, DEBOUNCE_MS);
    },
    [analyze]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      reqIdRef.current++; // invalidate any in-flight request
    };
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    reqIdRef.current++;
    setResult(null);
    setStatus('idle');
  }, []);

  return { result, status, debouncedAnalyze, reset };
}
