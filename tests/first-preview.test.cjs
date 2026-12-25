const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { initial, previewReducer } = require('../src/screens/onboarding/reducer');
const { defaultProfile, emptyDemoData } = require('../src/store/defaults');

test('预览组件及本地依赖不能访问生产状态、导航、存储、分享或网络', () => {
  const root = path.resolve(__dirname, '../src');
  const start = path.join(root, 'screens/onboarding');
  const visited = new Set();
  const libraries = [
    'react',
    'react-native',
    'react-native-reanimated',
    'react-native-gesture-handler',
    'react-native-safe-area-context',
    'react-native-svg',
    'lucide-react-native',
    'expo-haptics',
  ];
  function check(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const name = path.relative(root, file).replaceAll('\\', '/');
    assert.doesNotMatch(name, /^(?:store\/(?!defaults\.ts$)|navigation\/|food\/photo\/|utils\/export\b|\.\.)/);
    const code = fs.readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isIdentifier(node))
        assert.doesNotMatch(
          node.text,
          /^(?:useNavigation|useBody|createBodyStore|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|AsyncStorage|FileSystem|Sharing|exportData|share|sendBeacon)$/,
          name,
        );
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          node.expression.getText(source) === 'require')
      ) {
        assert.ok(node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0]), name);
        dependency(node.arguments[0].text);
      }
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
        dependency(node.moduleSpecifier.text);
      ts.forEachChild(node, visit);
    }
    function dependency(id) {
      if (!id.startsWith('.')) return assert.ok(libraries.includes(id), name + ' -> ' + id);
      const target = path.resolve(path.dirname(file), id);
      const found = ['.ts', '.tsx', '/index.ts', '/index.tsx']
        .map((ext) => target + ext)
        .find((f) => fs.existsSync(f));
      assert.ok(found, name + ' -> ' + id);
      check(found);
    }
    visit(source);
  }
  for (const file of fs.readdirSync(start, { recursive: true }))
    if (/\.[jt]sx?$/.test(file)) check(path.join(start, file));
  assert.ok(visited.has(path.join(root, 'store/defaults.ts')));
});
test('同意前不接收输入，示例只读，重开后无草稿', () => {
  const name = { type: 'text', field: 'name', raw: '甲' };
  for (const state of [
    initial,
    previewReducer(initial, { type: 'start' }),
    previewReducer(initial, { type: 'example' }),
  ]) {
    for (const action of [name, { type: 'next', skip: true }, { type: 'edit', delta: { goal: 'gain' } }])
      assert.equal(previewReducer(state, action), state);
    assert.deepEqual(previewReducer(state, { type: 'reset' }), { page: 'welcome' });
  }
  const a = emptyDemoData(),
    b = emptyDemoData();
  a.food.custom.push('虚构');
  a.profile.restrictions.push('膝');
  assert.deepEqual(b.food.custom, []);
  assert.deepEqual(b.profile.restrictions, []);
});
test('七步微向导校验、跳过、回退、过敏原与完成结果只作用于本轮', () => {
  let state = initial;
  const send = (type, props = {}) => (state = previewReducer(state, { type, ...props }));
  const start = () => {
    send('start');
    send('agree', { profile: defaultProfile() });
  };
  start();
  send('text', { field: 'name', raw: '虚构' });
  send('next');
  assert.equal(state.draft.step, 1);
  for (const [field, raw] of [
    ['age', '1.5'],
    ['height', '99'],
    ['weight', '55.55'],
  ]) {
    send('text', { field, raw });
    send('next', { skip: true });
    assert.match(state.error, /请核对/);
    assert.equal(state.draft.step, 1);
    send('text', { field, raw: '' });
  }
  send('text', { field: 'weight', raw: '58.5' });
  send('next');
  assert.equal(state.draft.profile.weight, 58.5);
  assert.equal(state.draft.step, 2);
  send('next', { skip: true });
  assert.deepEqual(state.draft.profile.skipped, [1]);
  send('back');
  send('edit', { delta: { goal: 'gain' } });
  send('next');
  send('next', { skip: true });
  send('next', { skip: true });
  send('next');
  send('text', { field: 'allergies', raw: '牛奶，花生' });
  send('next');
  assert.equal(state.page, 'done');
  assert.deepEqual(state.profile.skipped, [2]);
  assert.deepEqual(state.profile.allergies, ['牛奶', '花生']);
  assert.equal(state.profile.goal, 'gain');
  send('reset');
  start();
  assert.equal(state.draft.profile.name, '');
  assert.deepEqual(state.draft.profile.allergies, []);
});
