// Metro in SDK 51 retains the entire icon barrel. Follow the installed package's
// actual re-exports (including aliases) without changing TypeScript imports.
const fs = require('node:fs');
const path = require('node:path');
const library = 'lucide-react-native';
let icons;
function iconPaths() {
  if (icons) return icons;
  icons = new Map();
  const root = path.dirname(require.resolve(library + '/package.json'));
  const entry = path.join(root, 'dist/esm/lucide-react-native.js');
  if (!fs.existsSync(entry)) return icons;
  const source = fs.readFileSync(entry, 'utf8');
  for (const [, names, file] of source.matchAll(
    /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+\.js)['"]/g,
  )) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) {
      icons.set(name, library + '/dist/esm/icons/' + file);
    }
  }
  return icons;
}

module.exports = ({ types: t }) => ({
  name: 'body-lucide-imports',
  visitor: {
    ImportDeclaration(p) {
      const { source, specifiers, importKind } = p.node;
      if (source.value !== library || importKind === 'type' || !specifiers.length) return;
      const paths = iconPaths();
      // Preserve existing behavior for namespaces, helpers and unknown exports.
      if (
        !specifiers.every(
          (s) => t.isImportSpecifier(s) && !s.importKind?.startsWith('type') && paths.has(s.imported.name),
        )
      )
        return;
      p.replaceWithMultiple(
        specifiers.map((s) =>
          t.importDeclaration(
            [t.importDefaultSpecifier(t.cloneNode(s.local))],
            t.stringLiteral(paths.get(s.imported.name)),
          ),
        ),
      );
    },
  },
});
