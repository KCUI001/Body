const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const src = path.resolve(__dirname, '../src');
test('body subscriptions always supply a selector', () => {
  for (const file of fs.readdirSync(src, { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue;
    assert.doesNotMatch(fs.readFileSync(path.join(src, file), 'utf8'), /\buseBody\s*\(\s*\)/, file);
  }
});

test('calendar shares seven sessions with the selected day and invalidates only on week, profile or training changes', () => {
  const monday = '2026-12-14';
  const state = { profile: { restrictions: [] }, training: { logs: { [monday]: { status: 'finished' } } } };
  let calls = 0;
  // Run the screen without a native renderer. Keep memo slots across renders,
  // comparing dependencies by identity just as React does.
  const slots = [];
  let cursor;
  const react = {
    Fragment: Symbol('Fragment'),
    useContext: () => ({}),
    memo: (component) => component,
    createElement: (type, props, ...children) => ({ type, props, children }),
    useMemo(factory, deps) {
      const index = cursor++;
      const prev = slots[index];
      if (!prev || deps.length !== prev.deps.length || deps.some((v, i) => !Object.is(v, prev.deps[i]))) {
        slots[index] = { deps, value: factory() };
      }
      return slots[index].value;
    },
  };
  const modules = {
    react: { ...react, default: react },
    'react-native': {
      StyleSheet: { create: (s) => s },
      useWindowDimensions: () => ({ width: 390, fontScale: 1 }),
    },
    '../store/body': { useBody: (select) => select(state) },
    '../utils/date': require('../src/utils/date'),
    '../ui': { C: {}, radius: {} },
    '../training/model': {
      getSession(profile, training, date) {
        calls++;
        return { rest: !!profile.restrictions.length, completed: training.logs[date]?.status === 'finished' };
      },
    },
  };
  const source = fs.readFileSync(path.join(src, 'screens/TodayScreen.tsx'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const screen = {};
  new Function('exports', 'require', outputText)(screen, (id) => modules[id] ?? {});
  function render(date) {
    cursor = 0;
    const { children } = screen.default({ date, currentDay: monday });
    const sections = children.flatMap((node) => (node.type === react.Fragment ? node.children : node));
    const find = (name) => sections.find((child) => child?.type?.name === name);
    const calendar = find('Week');
    const { week } = calendar.props;
    const tree = calendar.type(calendar.props);
    const cells = tree.children
      .flatMap((node) => node.children.flat())
      .filter((node) => node?.props?.accessibilityState);
    assert.equal(cells.length, 7);
    assert.deepEqual(
      cells.filter((cell) => cell.props.accessibilityState.selected).map((cell) => cell.props.key),
      [date],
    );
    const selected = week.days.find((day) => day.date === date);
    assert.equal(find('Training').props.session, selected.session);
    assert.equal(find('Nutrition').props.rest, selected.rest);
    if (date <= monday) assert.equal(find('MealShortcut').props.rest, selected.rest);
    return week;
  }
  const first = render(monday);
  assert.equal(calls, 7);
  assert.equal(first.count, 1);
  assert.equal(first.planned, 7);
  assert.equal(render('2026-12-20'), first);
  state.habits = { [monday]: { 饮水: true } };
  assert.equal(render(monday), first);
  assert.equal(calls, 7);
  state.profile = { restrictions: ['膝'] };
  assert.equal(render(monday).planned, 0);
  assert.equal(calls, 14);
  state.training = { logs: {} };
  assert.equal(render(monday).count, 0);
  assert.equal(calls, 21);
  assert.equal(render('2026-12-21').days[0].date, '2026-12-21');
  assert.equal(calls, 28);
});
