import { api } from '../../core/http/apiClient';

export type AssistantRoute = 'ZESA' | 'Airtime' | 'Vault';
export interface AssistantAnswer { answer: string; route?: AssistantRoute }

export async function askHotAssistant(question: string) {
  return (await api.get<AssistantAnswer>(`/assistant/ask?q=${encodeURIComponent(question)}`)).data;
}

export async function getFinanceSummary() {
  return (await api.get<{ counts: Record<'SUCCESS' | 'RESERVED' | 'FAILED', number> }>('/admin/reconciliation')).data;
}
