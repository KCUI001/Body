import React from 'react';
import { useBody } from '../store/body';
import WelcomeView from './onboarding/WelcomeView';

export default function WelcomeScreen({ start, preview }: { start: () => void; preview: () => void }) {
  const draftStep = useBody((s) => s.draft?.step);
  const legacy = useBody((s) => s.legacy);
  const unsaved = useBody((s) => s.unsaved);

  return <WelcomeView {...{ start, preview, draftStep, legacy, unsaved }} />;
}
