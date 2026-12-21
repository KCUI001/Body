import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { firstId, headFor, RemovalUnconfirmed, RetirementPending, Snapshot, Storage } from './local';
import { createFamilyStore, exclusive, Member, memberOf, PrivacyChanged } from './family';
import { stopActive } from './concurrent';
import { remember, takePending } from './reload';
import { Profile, Risk } from '../types';
import { today, addDays } from '../utils/date';
import { profileRisk, diets, goals } from '../utils/calculations';
import { demoFood } from '../food/model';
import { emptyMetrics } from '../metrics/model';
import { emptyTraining, getSession, recordSet, finishTraining } from '../training/model';

import {
  defaultProfile,
  draftFor,
  emptyDemoData as blank,
  type Data,
  type Draft,
  type TextField,
} from './defaults';
export { defaultProfile, draftFor, emptyDemoData, type Data, type Draft, type Habit } from './defaults';

type State = Data & {
  members: Member[];
  activeId: string | null;
  adding: boolean;
  switching: boolean;
  sessionKey: number;
  beginMember: () => Promise<boolean>;
  cancelMember: (options?: { discardUnsaved: boolean }) => Promise<boolean>;
  switchMember: (id: string) => Promise<boolean>;
  demo: boolean;
  draft: Draft | null;
  // A draft with its own published record, not a preview of the legacy key.
  storedDraft: boolean;
  removalUnconfirmed: boolean;
  ready: boolean;
  failed: boolean;
  unsaved: boolean;
  blocked: boolean;
  legacy: boolean;
  paused: boolean;
  privacyStatus:
    | 'pausing'
    | 'resuming'
    | 'pause-failed'
    | 'resume-failed'
    | 'resume-incomplete'
    | 'unverified'
    | null;
  hydrate: () => Promise<void>;
  patch: (delta: Partial<Data & { draft: Draft | null; paused: boolean }>) => void;
  editDraftText: (field: TextField, raw: string) => void;
  flushDraft: () => Promise<void>;
  stop: (risk: Risk, changes?: Partial<Pick<Data, 'metrics' | 'profile' | 'training'>>) => void;
  activate: (p: Profile) => Promise<boolean>;
  erase: () => Promise<boolean>;
  retry: () => Promise<void>;
};

function example(): Data {
  const d = today();
  const profile: Profile = {
    ...defaultProfile(),
    start: addDays(d, -14),
    name: '小满',
    gender: 'female',
    height: 168,
    weight: 59,
    age: 26,
  };
  let training = emptyTraining;
  for (const day of [-7, -5, -3]) {
    const date = addDays(d, day);
    for (const exercise of getSession(profile, training, date).exercises) {
      for (let i = 0; i < exercise.sets; i++) training = recordSet(profile, training, date, exercise.reps, 0);
    }
    training = finishTraining(training, date, '适中');
  }
  return {
    ...blank(profile),
    training,
    food: demoFood(d),
    habits: {
      [d]: { 睡眠: true },
      [addDays(d, -1)]: { 睡眠: true, 饮水: true },
      [addDays(d, -2)]: { 饮水: true, 拉伸: true },
    },
    metrics: {
      ...emptyMetrics,
      entries: Object.fromEntries(
        [60.1, 60.3, 60.2, 60, 59.8, 59.9, 60, 59.7, 59.5, 59.6, 59.4, 59.3, 59.2, 59.4, 59.2, 59.1, 59].map(
          (weight, i) => [
            addDays(d, [-21, -20, -19, -18, -17, -13, -12, -11, -10, -9, -8, -7, -4, -3, -2, -1, 0][i]),
            { weight, waist: Math.round(weight + 9) },
          ],
        ),
      ),
    },
  };
}
function migrate(old: Record<string, string>): Draft {
  const p = defaultProfile();
  p.gender = old.gender === 'male' || old.gender === 'female' ? old.gender : '';
  p.goal = Object.prototype.hasOwnProperty.call(goals, old.goal) ? (old.goal as Profile['goal']) : 'maintain';
  p.diet = Object.prototype.hasOwnProperty.call(diets, old.diet) ? (old.diet as Profile['diet']) : 'normal';
  p.days = old.frequency === '5+' ? 5 : old.frequency === '1-2' ? 2 : 3;
  return {
    profile: p,
    step: 0,
    numbers: {
      height: String(old.height || ''),
      weight: String(old.weight || ''),
      age: String(old.age || ''),
    },
  };
}
export function personalData(s: State): Data {
  const { profile, food, training, metrics, habits, hidden, risk } = s;
  return { profile, food, training, metrics, habits, hidden, risk };
}

// An unfinished profile edit must not undo later identity, recovery or weight changes.
function syncProfile(draft: Draft | null, before: Profile, after: Profile) {
  if (!draft || before === after) return draft;
  const { weight, restrictions } = after;
  const weightChanged = weight !== before.weight;
  const identity = {
    ...(before.name !== after.name && { name: after.name }),
    ...(before.avatarId !== after.avatarId && { avatarId: after.avatarId }),
  };
  if (!weightChanged && before.restrictions === restrictions)
    return { ...draft, profile: { ...draft.profile, ...identity } };
  return {
    ...draft,
    profile: {
      ...draft.profile,
      ...identity,
      ...(weightChanged ? { weight } : {}),
      restrictions: [
        ...new Set([
          ...draft.profile.restrictions.filter(
            (a) => !before.restrictions.includes(a) || restrictions.includes(a),
          ),
          ...restrictions,
        ]),
      ],
    },
    numbers: weightChanged ? { ...draft.numbers, weight: String(weight) } : draft.numbers,
  };
}

export function createBodyStore(storage: Storage, { coalesceInFlight = true } = {}) {
  const coalesce = typeof document === 'undefined' && coalesceInFlight;
  const family = createFamilyStore(storage);
  let queue = Promise.resolve();
  let baseline: Snapshot | null = null;
  type Write = { snapshot: Snapshot; ticket: number; session: number };
  const web = typeof document !== 'undefined';
  let inFlight: Write | null = null;
  let published: (Write & { actual: Snapshot }) | null = null;
  let retirement: Snapshot | null = null;
  let pendingText: Write | null = null;
  let failures = 0;
  let halted = false;
  let needsConsent = false;
  let sequence = 0;
  let newId = firstId;

  return create<State>((set, get) => {
    // A new draft can be waiting for another tab even though the original
    // member has already loaded. Keep actions queued and prevent rehydration.
    const loaded = () => get().ready || get().adding;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // Follow only the chain of updates starting at our loaded revision.
      // A deleted and recreated default profile has the same key but not
      // the same chain. Never lift a stop because of an external event.
      let observed: string | undefined;
      window.addEventListener('storage', ({ key, oldValue, newValue }) => {
        const target = family.target();
        const state = get();
        if (!target || state.activeId !== target.id || key !== headFor(target.id) || !oldValue || !newValue)
          return;
        try {
          const previous = JSON.parse(oldValue);
          const next = JSON.parse(newValue);
          if (previous.revision !== target.revision && previous.revision !== observed) return;
          if (next.member?.id !== target.id || next.member.order !== (previous.member?.order || 1)) return;
          observed = next.revision;
          if (next.paused !== previous.paused || next.privacyRevision !== target.privacyRevision) {
            if (state.ready) {
              // Immediately unmount open forms and revoke callbacks. Read
              // the complete snapshot, not the header with empty shards.
              const sessionKey = state.sessionKey + 1;
              invalidateWrites();
              set({ sessionKey, paused: true, switching: true, ready: false });
              queue = queue
                .then(() => family.refreshCurrent())
                .then((saved) => resetPrivacy(saved, sessionKey))
                .catch(() => set({ switching: false, failed: true, ready: false }));
            }
            return;
          }
          const risk: Risk | undefined = next.data?.risk;
          if (risk && (!state.risk || (risk === 'urgent' && state.risk !== 'urgent'))) {
            const training = stopActive(state);
            if (baseline?.data && !inFlight && !state.unsaved)
              baseline = { ...baseline, data: { ...baseline.data, risk, training } };
            set({ risk, training, blocked: true });
          }
          // The header can block immediately but doesn't contain the session
          // log. Load its exact revision only while this tab has no local edits.
          if (
            risk &&
            JSON.stringify(previous.data?.metrics?.recovery) !== JSON.stringify(next.data.metrics?.recovery)
          ) {
            const ticket = sequence;
            const idle = () =>
              ticket === sequence &&
              !inFlight &&
              !get().unsaved &&
              !get().switching &&
              get().sessionKey === state.sessionKey;
            if (idle())
              queue = queue
                .then(async () => {
                  if (!idle()) return;
                  const saved = await family.refreshCurrent(next.revision);
                  if (
                    !idle() ||
                    !saved.data?.risk ||
                    (get().risk === 'urgent' && saved.data.risk !== 'urgent')
                  )
                    return;
                  baseline = saved;
                  reflect(saved);
                })
                .catch(() => {
                  // A newer publication may have superseded this one. Keep the stop.
                });
          }
        } catch {
          // Do not apply a malformed external event to the open profile.
        }
      });
      window.addEventListener('pagehide', (event) => {
        if (event.persisted || !inFlight || !baseline || inFlight.session !== get().sessionKey) return;
        if (inFlight.snapshot === retirement) return;
        if (get().unsaved && !get().privacyStatus && (!retirement || halted)) return;
        if (published && inFlight.ticket <= published.ticket) return;
        const target = family.handoverTarget();
        // The next queued input was edited on top of the local input, not
        // the merged snapshot. Hand over only that delta to the new head.
        if (target && target.id === get().activeId)
          remember(target, published?.snapshot ?? baseline, inFlight.snapshot);
      });
    }

    function reflect({ data, draft, paused }: Snapshot, newSession?: number) {
      if (!data) return;
      const { members, activeId } = get();
      set({
        ...data,
        draft,
        storedDraft: false,
        paused,
        privacyStatus: null,
        members: members.map((m) => (m.id === activeId ? memberOf(m.id, data.profile) : m)),
        blocked: !!data.risk || profileRisk(data.profile),
        unsaved: false,
        legacy: false,
        ...(newSession !== undefined && {
          sessionKey: newSession,
          ...actions(newSession),
          ready: true,
          switching: false,
        }),
      });
    }

    function resetPrivacy(saved: Snapshot, sessionKey: number) {
      baseline = saved;
      invalidateWrites();
      reflect(saved, sessionKey);
    }

    function invalidateWrites() {
      pendingText = inFlight = null;
      published = null;
      retirement = null;
      halted = false;
      sequence++;
    }

    function flush() {
      const write = pendingText;
      pendingText = null;
      if (write && write.session === get().sessionKey && !halted && !get().paused) enqueue(write);
      return queue;
    }

    type Mode = 'normal' | 'text' | 'stop' | 'privacy';
    function persist(mode: Mode = 'normal', state = get()) {
      if (state.demo && !state.draft) return;
      const snapshot = {
        data: state.demo ? null : personalData(state),
        draft: state.draft,
        paused: state.paused,
      };
      const write = { session: state.sessionKey, ticket: ++sequence, snapshot };
      if (halted && mode !== 'stop' && mode !== 'privacy') return;
      if (coalesce && mode === 'text' && inFlight) {
        pendingText = write;
        return;
      }
      // Ordinary immediate writes (including a step change) already capture
      // all edits. A stop publishes protection first, then the latest text.
      if (mode === 'stop' && pendingText) {
        enqueue({ ...write, snapshot: withPriorDraft(snapshot, inFlight?.snapshot ?? null) }, mode);
        pendingText = { ...write, ticket: ++sequence };
      } else {
        pendingText = null;
        enqueue(write, mode);
      }
    }

    function withPriorDraft(snapshot: Snapshot, prior: Snapshot | null) {
      if (!prior?.data || !snapshot.data) return snapshot;
      return { ...snapshot, draft: syncProfile(prior.draft, prior.data.profile, snapshot.data.profile) };
    }

    // The immutable slices share their references with the last local base
    // until edited. A privacy-only retry may clear only a privacy-only error.
    function hasLocalEdits(data: Data | null, draft: Draft | null) {
      const saved = baseline?.data;
      if (!data || !saved || draft !== baseline?.draft) return true;
      return (Object.keys(data) as (keyof Data)[]).some((key) => data[key] !== saved[key]);
    }

    function enqueue({ session, ticket, snapshot }: Write, mode: Mode = 'normal') {
      const generation = failures;
      const blocked = halted;
      const queued = { session, ticket, snapshot };
      inFlight = queued;
      queue = queue
        .then(() => {
          if (get().sessionKey !== session) return null;
          // A failed predecessor invalidates even text already forced into
          // the queue. Never let an automatic follow-up act as a retry.
          const failed = generation !== failures || blocked;
          if (failed) {
            if (mode === 'stop') snapshot = withPriorDraft(snapshot, baseline);
            else if (mode === 'privacy' && baseline?.data) {
              // A failed resume may be cancelled locally. Re-publishing a
              // paused head would be treated as a remote privacy revocation.
              if (snapshot.paused && baseline.paused && hasLocalEdits(snapshot.data, snapshot.draft))
                return null;
              snapshot = { ...baseline, paused: snapshot.paused };
            } else return null;
          }
          if (web && mode === 'privacy' && baseline?.data)
            snapshot = { ...baseline, paused: snapshot.paused };
          return family.save(
            snapshot,
            baseline,
            web
              ? (actual) => {
                  if (get().sessionKey === session) published = { ...queued, actual };
                }
              : undefined,
          );
        })
        .then((saved) => {
          if (get().sessionKey !== session) return;
          if (!saved) {
            if (queued === inFlight) inFlight = null;
            return;
          }
          // Queued snapshots were made from our local edits. Keep that base
          // until the last one has been rebased, then reflect the saved data.
          const last = ticket === sequence && generation === failures && !blocked;
          baseline = last ? saved : snapshot;
          retirement = null;
          if (web && mode === 'privacy') set({ paused: saved.paused, privacyStatus: null });
          published = null;
          if (!last) {
            if (queued === inFlight) {
              inFlight = null;
              flush();
            }
            return;
          }
          inFlight = null;
          if (saved !== snapshot && saved.data) {
            reflect(saved);
          } else {
            const state = get();
            const storedDraft = !saved.data;
            const legacy = state.legacy && storedDraft;
            if (state.unsaved || state.legacy !== legacy || state.storedDraft !== storedDraft)
              set({ unsaved: false, storedDraft, legacy });
          }
        })
        .catch((error) => {
          if (get().sessionKey !== session) return;
          if (error instanceof PrivacyChanged) {
            resetPrivacy(error.saved, session + 1);
            return;
          }
          if (error instanceof RetirementPending && published?.ticket === ticket) {
            // A later operation must drain the verified retirement itself.
            // Rebase it from this input against the already published head.
            if ((inFlight && inFlight.ticket > ticket) || pendingText) {
              baseline = published.snapshot;
              if (queued === inFlight) {
                inFlight = null;
                flush();
              }
              return;
            }
            if (ticket === sequence && generation === failures && !blocked) {
              // Only retirement failed. Keep retry visible, but let the
              // next edit drain that batch even if it arrives after this
              // callback. A genuine failed draft must still halt edits.
              baseline = retirement = published.actual;
              published = inFlight = null;
              reflect(baseline);
              set({ unsaved: true });
              return;
            }
          }
          failures++;
          halted = true;
          pendingText = null;
          if (queued === inFlight) inFlight = null;
          set({
            unsaved: true,
            ...(web &&
              mode === 'privacy' && { privacyStatus: snapshot.paused ? 'pause-failed' : 'resume-failed' }),
          });
        });
    }

    type Context = Omit<Awaited<ReturnType<typeof family.open>>, 'unverifiedResume'>;
    function restore(
      { saved, members, activeId, adding, previous }: Context,
      sessionKey: number,
      ready = true,
    ) {
      const data = saved?.data;
      invalidateWrites();
      needsConsent = !!previous;
      baseline = saved;
      const draft = saved?.draft ?? (previous ? migrate(JSON.parse(previous)) : null);
      newId = family.pendingId() ?? firstId;
      set({
        ...(data || (adding ? blank(defaultProfile()) : example())),
        demo: !data,
        draft,
        storedDraft: !data && !!saved?.draft,
        removalUnconfirmed: false,
        paused: !!saved?.paused,
        privacyStatus: null,
        ready,
        failed: false,
        unsaved: false,
        blocked: !!data && (!!data.risk || profileRisk(data.profile)),
        legacy: !!previous,
        members,
        activeId,
        adding,
        sessionKey,
        switching: !ready,
        ...actions(sessionKey),
      });
    }

    // Freeze mutations before waiting for the last queued write. Bind callbacks
    // to their session so an old screen cannot edit or erase the next member.
    function actions(
      session: number,
    ): Pick<
      State,
      | 'patch'
      | 'editDraftText'
      | 'flushDraft'
      | 'activate'
      | 'retry'
      | 'erase'
      | 'stop'
      | 'beginMember'
      | 'cancelMember'
      | 'switchMember'
    > {
      const current = () => get().sessionKey === session && get().patch === patch;
      const live = () => current() && loaded() && !get().failed && !get().switching;
      function freeze() {
        const drained = flush();
        set({ switching: true });
        return drained;
      }
      async function change(task: () => Promise<Context>, discardDraft = false) {
        if (!live()) return false;
        try {
          await freeze();
          if (!current()) return false;
          // An explicit discard can release the new-member form even when
          // storage is full. Never grant this exception for a saved member.
          if (get().unsaved && !(discardDraft && get().adding && family.pendingId())) return false;
          const context = await exclusive(async () => (current() ? task() : null));
          if (!context || !current()) return false;
          restore(context, session + 1);
          return true;
        } catch (error) {
          if (current() && error instanceof RemovalUnconfirmed) set({ removalUnconfirmed: true });
          return false;
        } finally {
          if (current()) set({ switching: false });
        }
      }
      function patch(delta: Parameters<State['patch']>[0], mode: Mode = 'normal') {
        if (!live()) return;
        const state = get();
        if (
          (state.privacyStatus && state.privacyStatus !== 'resume-incomplete') ||
          (state.paused && (delta.paused !== false || Object.keys(delta).length !== 1))
        )
          return;
        const privacy = web && delta.paused !== undefined && delta.paused !== state.paused;
        if (state.adding && state.draft && !baseline) return;
        if (delta.paused && pendingText) {
          pendingText = null;
          delta = { ...delta, draft: inFlight ? inFlight.snapshot.draft : (baseline?.draft ?? null) };
        }
        if (delta.profile && state.draft && !state.demo) {
          delta = { ...delta, draft: syncProfile(delta.draft ?? state.draft, state.profile, delta.profile) };
        }
        const next = { ...state, ...delta };
        const members =
          !state.demo &&
          delta.profile &&
          (state.profile.name !== delta.profile.name || state.profile.avatarId !== delta.profile.avatarId)
            ? state.members.map((m) => (m.id === state.activeId ? memberOf(m.id, next.profile) : m))
            : state.members;
        // Keep the new-member form closed until its first publication settles.
        const starting = state.adding && !state.draft && !!delta.draft;
        if (delta.draft) needsConsent = false;
        // Register the write before synchronous subscribers can initiate a
        // transition. Storage itself always starts in a queue microtask.
        if (!state.demo || delta.draft) persist(next.paused !== state.paused ? 'privacy' : mode, next);
        if (starting)
          queue = queue.then(() => {
            if (current()) set({ ready: true });
          });
        set({
          ...delta,
          ...(privacy && { paused: true, privacyStatus: next.paused ? 'pausing' : 'resuming' }),
          members,
          blocked: !!next.risk || profileRisk(next.profile),
          ...(starting && { ready: false }),
          ...(next.paused !== state.paused && actions(session)),
        });
      }
      return {
        beginMember() {
          if (get().demo) return Promise.resolve(false);
          return change(async () => {
            await family.begin();
            return { saved: null, members: get().members, activeId: null, adding: true, previous: null };
          });
        },
        cancelMember(options) {
          return get().adding
            ? change(() => family.remove('draft'), options?.discardUnsaved)
            : Promise.resolve(false);
        },
        switchMember(id) {
          const s = get();
          if (s.demo || s.activeId === id || !s.members.some((m) => m.id === id))
            return Promise.resolve(false);
          return change(() => family.select(id));
        },
        erase() {
          const { adding, demo, storedDraft } = get();
          if (adding || (demo && !storedDraft)) return Promise.resolve(false);
          return change(() => family.remove(demo ? 'draft' : 'member'));
        },
        retry() {
          if (!live()) return queue;
          const state = get();
          if (state.privacyStatus === 'unverified') {
            // Never write a new version to reconcile an unacknowledged
            // resume. Only a full read with a matching coordinator can lift it.
            set({ switching: true });
            queue = queue
              .then(() => family.refreshCurrent())
              .then((saved) => {
                if (current()) resetPrivacy(saved, session + 1);
              })
              .catch(() => {
                if (current()) set({ switching: false });
              });
            return queue;
          }
          if (
            retirement &&
            retirement === baseline &&
            !inFlight &&
            !state.paused &&
            !hasLocalEdits(personalData(state), state.draft)
          ) {
            halted = false;
            enqueue({ session, ticket: ++sequence, snapshot: retirement });
            return queue;
          }
          if (halted && state.unsaved) {
            if (state.paused || baseline?.paused) {
              // Until resume is confirmed, retry only the privacy transition.
              // Keep the queue halted for edits outside the published snapshot.
              const paused = state.privacyStatus === 'resume-failed' ? false : state.paused;
              if (!baseline?.data || inFlight || paused === baseline.paused) return queue;
              halted = hasLocalEdits(personalData(state), state.draft);
              if (web) set({ privacyStatus: paused ? 'pausing' : 'resuming' });
              enqueue({ session, ticket: ++sequence, snapshot: { ...baseline, paused } }, 'privacy');
            } else {
              halted = false;
              persist();
            }
          }
          return flush();
        },
        patch,
        flushDraft() {
          return live() ? flush() : queue;
        },
        editDraftText(field, raw) {
          const state = get();
          if (
            !live() ||
            !state.ready ||
            state.paused ||
            needsConsent ||
            (state.demo && !state.draft) ||
            (state.adding && !baseline)
          )
            return;
          const draft = state.draft ?? draftFor(state.profile);
          let edit: Draft;
          if (field === 'name') {
            edit = { ...draft, profile: { ...draft.profile, name: raw } };
          } else if (field === 'allergies') {
            const allergies = raw.split(/[、,，；;\s]+/).filter(Boolean);
            edit = { ...draft, allergyText: raw, profile: { ...draft.profile, allergies } };
          } else {
            edit = { ...draft, numbers: { ...draft.numbers, [field]: raw.trim() } };
          }
          patch({ draft: edit }, 'text');
        },
        stop(risk, changes = {}) {
          if (!live()) return;
          // A warning and its supporting details must succeed or fail together.
          const state = get();
          patch(
            {
              ...changes,
              risk: state.risk === 'urgent' ? 'urgent' : risk,
              training: stopActive({ ...state, ...changes }),
            },
            'stop',
          );
        },
        async activate(profile) {
          if (!live() || get().paused || halted) return false;
          if (inFlight) {
            await freeze();
            if (!current()) return false;
            if (get().unsaved || get().paused) {
              set({ switching: false });
              return false;
            }
          }
          const s = get(),
            d = today();
          const base = s.demo ? blank({ ...profile, start: d }) : { ...personalData(s), profile };
          if (!s.demo) {
            const locked = s.profile.restrictions.filter((a) => {
              const status = s.metrics.recovery[a];
              return status && status.phase !== '已恢复';
            });
            base.profile = { ...profile, restrictions: [...new Set([...profile.restrictions, ...locked])] };
          }
          if (profile.weight && (s.demo || profile.weight !== s.profile.weight)) {
            const { entries } = base.metrics;
            base.metrics = {
              ...base.metrics,
              entries: { ...entries, [d]: { ...entries[d], weight: profile.weight } },
            };
          }
          const activeId = s.activeId ?? newId;
          const member = memberOf(activeId, profile);
          const members = s.demo
            ? [...s.members, member]
            : s.members.map((m) => (m.id === activeId ? member : m));
          const next = {
            ...s,
            ...base,
            blocked: !!base.risk || profileRisk(profile),
            demo: false,
            adding: false,
            ready: true,
            members,
            activeId,
            paused: false,
            draft: null,
            storedDraft: false,
            switching: false,
            ...actions(session),
          };
          persist('normal', next);
          set(next);
          return true;
        },
      };
    }

    return {
      ...example(),
      ...actions(0),
      ready: false,
      failed: false,
      unsaved: false,
      draft: null,
      storedDraft: false,
      removalUnconfirmed: false,
      blocked: false,
      legacy: false,
      demo: true,
      paused: false,
      privacyStatus: null,
      members: [],
      activeId: null,
      adding: false,
      switching: false,
      sessionKey: 0,
      async hydrate() {
        if (get().switching || loaded()) return;
        set({ failed: false, switching: true });
        try {
          const context = await exclusive(family.open);
          const migrating = context.saved?.version === 2;
          const edit =
            web && takePending(context.unverifiedResume ? undefined : family.target(), context.saved);
          const pending = edit !== 'resume-incomplete' && edit;
          restore(context, get().sessionKey, !migrating && !pending && !context.unverifiedResume);
          if (context.unverifiedResume) {
            set({ ready: true, paused: true, unsaved: true, privacyStatus: 'unverified' });
            return;
          }
          if (edit === 'resume-incomplete') set({ privacyStatus: edit });
          if (pending) reflect(pending);
          if (migrating || pending) {
            persist(pending && pending.paused !== context.saved?.paused ? 'privacy' : 'normal');
            await queue;
            set({ ready: true });
          }
        } catch {
          set({ failed: true, ready: false });
        } finally {
          set({ switching: false });
        }
      },
    };
  });
}

export const useBody = createBodyStore(AsyncStorage);

// Only the production native singleton owns the application lifecycle listener.
if (
  typeof document === 'undefined' &&
  typeof navigator !== 'undefined' &&
  navigator.product === 'ReactNative'
) {
  const { AppState } = require('react-native') as typeof import('react-native');
  AppState.addEventListener('change', (state) => {
    if (state === 'inactive' || state === 'background') void useBody.getState().flushDraft();
  });
}
