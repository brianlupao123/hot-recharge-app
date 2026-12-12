import { useState } from 'react';
import { askHotAssistant, type AssistantAnswer } from '../data/repositories/assistantRepository';

export function useAssistantViewModel() {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<AssistantAnswer>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ask = async (value = question) => {
    if (!value.trim() || loading) return;
    setQuestion(value);
    setLoading(true);
    setResponse(undefined);
    setError('');
    try { setResponse(await askHotAssistant(value.trim())); }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not reach the HOT gateway.'); }
    finally { setLoading(false); }
  };
  return { question, setQuestion, response, loading, error, ask };
}
