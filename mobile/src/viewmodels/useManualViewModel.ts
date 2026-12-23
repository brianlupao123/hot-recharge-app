import { useState } from 'react';
import { GLOSSARY, QUICK_GUIDES, ROLE_GUIDES, type ManualRole } from '../copy/manualContent';

/** State for the offline user manual. All content is static text that ships with the app. */
export function useManualViewModel() {
  const [role, setRole] = useState<ManualRole>('Individuals');
  const [openGuide, setOpenGuide] = useState<string | null>(QUICK_GUIDES[0]?.key ?? null);

  const toggleGuide = (key: string) => setOpenGuide(current => (current === key ? null : key));
  const roleGuide = ROLE_GUIDES.find(entry => entry.role === role) ?? ROLE_GUIDES[0];

  return {
    quickGuides: QUICK_GUIDES,
    glossary: GLOSSARY,
    roles: ROLE_GUIDES.map(entry => entry.role),
    role,
    setRole,
    roleGuide,
    openGuide,
    toggleGuide
  };
}
