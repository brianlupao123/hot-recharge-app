import { useState } from 'react';
import { MORE_ITEMS } from '../copy/plainWords';
import { useOutboxCount } from './useOutboxCount';

/** "More": everything that is not one of the four main tabs, plus the Copilot helper. */
export function useMoreViewModel() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const pendingOrders = useOutboxCount();
  return {
    items: MORE_ITEMS,
    pendingOrders,
    copilotOpen,
    openCopilot: () => setCopilotOpen(true),
    closeCopilot: () => setCopilotOpen(false)
  };
}
