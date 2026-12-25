import React, { useState } from 'react';
import { FigureStyle } from '../ui';
import { defaultProfile, draftFor, useBody, Draft } from '../store/body';
import { normalizeDraft } from '../store/defaults';
import type { Profile, Area } from '../types';
import { today } from '../utils/date';
import { profileReceipt, type ProfileReceipt } from './profileReceipt';
import { advance, stepChanged, stepDomain, TOTAL_WIZARD_STEPS, validateNumbers } from './onboarding/reducer';
import SetupSteps from './onboarding/SetupSteps';

export default function SetupScreen({
  close,
  finish,
  adding = false,
}: {
  adding?: boolean;
  close: () => void;
  finish: (receipt: ProfileReceipt | null) => void;
}) {
  React.useContext(FigureStyle);
  const hasDraft = useBody((s) => !!s.draft);
  const demo = useBody((s) => s.demo);
  const patch = useBody((s) => s.patch);
  const editDraftText = useBody((s) => s.editDraftText);
  const flushDraft = useBody((s) => s.flushDraft);
  React.useLayoutEffect(
    () => () => {
      void flushDraft();
    },
    [flushDraft],
  );
  function leave() {
    if (useBody.getState().switching) return;
    void flushDraft();
    close();
  }
  const activate = useBody((s) => s.activate);
  const legacy = useBody((s) => s.legacy);
  const unsaved = useBody((s) => s.unsaved);
  const retry = useBody((s) => s.retry);
  const finishing = React.useRef(false);
  const edited = React.useRef(new Set<number>());
  const creating = demo || adding;
  const needsSave = adding && unsaved;
  const [consent, setConsent] = useState(!creating || (hasDraft && !legacy));
  const [error, setError] = useState('');
  const storedDraft = useBody((s) => s.draft);
  const normalized = React.useMemo(
    () => (storedDraft ? normalizeDraft(storedDraft) : null),
    [storedDraft],
  );
  const step = normalized?.step ?? 0;
  const empty = React.useMemo(defaultProfile, []);
  const p = useBody((s) => s.draft?.profile ?? (creating ? empty : s.profile));
  const raw = normalized?.numbers;

  function currentDraft(): Draft {
    const state = useBody.getState();
    return state.draft ? normalizeDraft(state.draft) : draftFor(creating ? empty : state.profile);
  }
  const text = (field: Parameters<typeof editDraftText>[0], value: string) => {
    setError('');
    edited.current.add(step);
    editDraftText(field, value);
  };
  const update = (delta: Partial<Draft>) => {
    setError('');
    patch({ draft: { ...currentDraft(), ...delta, wizard: 7 } });
  };
  const edit = (delta: Partial<Profile>) => {
    edited.current.add(step);
    update({ profile: { ...currentDraft().profile, ...delta } });
  };
  const move = (newStep: number) => {
    void flushDraft();
    update({ step: Math.max(0, Math.min(TOTAL_WIZARD_STEPS - 1, newStep)) });
  };

  async function commitProfile(nextP: Profile) {
    if (finishing.current) return;
    finishing.current = true;
    const before = useBody.getState();
    if (!(await activate(nextP)) || before.sessionKey !== useBody.getState().sessionKey) {
      finishing.current = false;
      return;
    }
    finish(profileReceipt(before, useBody.getState(), today()));
  }

  async function next(skip = false) {
    if (useBody.getState().switching || needsSave) return;
    void flushDraft();
    const draft = currentDraft();
    const confirmed =
      creating || edited.current.has(draft.step) || stepChanged(draft, useBody.getState().profile);
    const result = advance(draft, skip, confirmed);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    if (result.step < TOTAL_WIZARD_STEPS) {
      edited.current.delete(draft.step);
      update(result);
      return;
    }
    await commitProfile(result.profile);
  }

  async function saveDirect() {
    if (creating || useBody.getState().switching || needsSave) return;
    void flushDraft();
    const draft = currentDraft();
    const checked = validateNumbers(draft.numbers, draft.profile);
    if ('error' in checked) {
      setError(checked.error);
      return;
    }
    let nextP = checked.profile;
    for (const sIdx of edited.current) {
      const dom = stepDomain(sIdx);
      if (dom > 0) nextP = { ...nextP, skipped: nextP.skipped.filter((i) => i !== dom) };
    }
    await commitProfile(nextP);
  }

  function restrict(area: Area) {
    const { metrics, profile } = useBody.getState();
    if (
      !creating &&
      metrics.recovery[area] &&
      metrics.recovery[area]?.phase !== '已恢复' &&
      profile.restrictions.includes(area)
    ) {
      setError('请在「身体」里更新' + area + '部的恢复情况，再解除限制。');
      return;
    }

    const list = currentDraft().profile.restrictions;
    edit({ restrictions: list.includes(area) ? list.filter((x) => x !== area) : [...list, area] });
  }
  const allergy = useBody((s) => s.draft?.allergyText);
  if (finishing.current && !hasDraft) return null;
  return (
    <SetupSteps
      {...{
        adding,
        creating,
        legacy,
        unsaved,
        needsSave,
        retry,
        error,
        leave,
        text,
        edit,
        restrict,
        next,
        flushDraft,
      }}
      jumpTo={!creating ? move : undefined}
      saveDirect={!creating ? saveDirect : undefined}
      draft={
        consent
          ? { profile: p, step, wizard: 7, numbers: raw ?? draftFor(p).numbers, allergyText: allergy }
          : null
      }
      agree={() => {
        setConsent(true);
        patch({ draft: currentDraft() });
      }}
      back={() => move(currentDraft().step - 1)}
    />
  );
}
