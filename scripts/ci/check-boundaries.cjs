// Check imports without loading application code, environment variables or a database.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const ts = require('node:module').createRequire(path.join(root, 'apps/web/package.json'))('typescript');
const violations = [];
const web = 'apps/web/';
const core = 'packages/core/src/';

function check(file) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf8'), ts.ScriptTarget.Latest);
  const client = file.startsWith(web + 'features/') || file.startsWith(web + 'components/') ||
    source.statements[0]?.expression?.text === 'use client';
  function inspect(specifier, typeOnly) {
    const target = specifier.startsWith('.') ? path.posix.join(path.posix.dirname(file), specifier)
      : specifier.replace(/^@\//, web).replace(/^@stockdepth\/core\//, core);
    const fail = reason => violations.push(`${file} imports ${specifier} (${reason})`);
    if (file.startsWith(core) && /^(apps\/|next(\/|$)|react(\/|$)|server-only$)/.test(target))
      fail('core cannot depend on applications or UI frameworks');
    if (file.startsWith('apps/workers/') && target.startsWith(web))
      fail('workers cannot depend on web');
    if (file.startsWith(web) && target.startsWith('apps/workers/'))
      fail('web cannot depend on workers');
    if (file.startsWith(web + 'server/') && /^(apps\/web\/)(features|components|app)\//.test(target))
      fail('server modules cannot import presentation or route modules');
    if (typeOnly) return;
    if (client || file.startsWith(core + 'shared/')) {
      if ((target.startsWith(core) && !target.startsWith(core + 'shared/')) ||
          target.startsWith(web + 'server/') || /^(drizzle-orm|postgres|server-only)(\/|$)/.test(target))
        fail('browser code can only use shared core modules');
    }
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) inspect(node.moduleSpecifier.text, node.isTypeOnly || node.importClause?.isTypeOnly);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(source) === 'require') && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      inspect(node.arguments[0].text, false);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
for (const folder of [core, 'apps/workers/src', ...['app', 'components', 'features', 'server', 'lib'].map(d => web + d)]) {
  for (const name of fs.readdirSync(path.join(root, folder), { recursive: true })) {
    if (/\.tsx?$/.test(name)) check(path.posix.join(folder, name.replaceAll('\\', '/')));
  }
}
if (violations.length) throw new Error(violations.join('\n'));
console.log('PASS Web, Worker and core import boundaries');
