import { useRef, useState } from 'react';
import type { DebitReview } from '../domain/validation/rechargeFormModel';

export function useDebitReview() {
  const [review, setReview] = useState<DebitReview | null>(null);
  const [problems, setProblems] = useState<{ target?: string; amount?: string }>({});
  const action = useRef<(() => void) | undefined>(undefined);
  const open = (details: DebitReview, run: () => void) => {
    action.current = run;
    setReview(details);
  };
  const cancel = () => {
    action.current = undefined;
    setReview(null);
  };
  const confirm = () => {
    const run = action.current;
    cancel();
    run?.();
  };
  return { review, open, cancel, confirm, problems, setProblems };
}
