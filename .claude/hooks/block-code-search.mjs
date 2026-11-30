// PreToolUse (Grep|Glob): the TypeScript in src/, scripts/ and tests/ is indexed by CodeGraph, so searching it goes through
// mcp__codegraph__codegraph_explore (CLAUDE.md). Everything else (docs, migrations, docker, configs, paths outside the
// project) stays free. Only the path, glob and type decide; the searched text never does.
import { isAbsolute, relative, resolve } from 'node:path';

const INDEXED = /^(src|scripts|tests)(\/|$)/;
const NOT_CODE = /\.(md|json|ya?ml|sql|toml|lock|env[\w.]*)$|(^|\/)\.env[\w.]*$/;

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return; // never break the tool call on a payload we do not understand
  }
  const args = input.tool_input ?? {};
  const project = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const target = resolve(input.cwd || project, args.path || '.');
  const rel = relative(project, target).replaceAll('\\', '/');
  if (rel.startsWith('..') || isAbsolute(rel)) return; // outside the project
  // Glob's `pattern` is a glob; Grep's `pattern` is the searched text, so only its `glob` and `type` count.
  const glob = String((input.tool_name === 'Glob' ? args.pattern : args.glob) ?? '');
  const namesNonCode = /\.(md|json|ya?ml|sql|toml)\b/.test(glob) || /^(md|json|yaml|sql|toml)$/.test(args.type ?? '');
  if (NOT_CODE.test(rel) || namesNonCode) return;
  const globDir = glob.split(/[*?{[]/)[0].replace(/[^/]*$/, ''); // the literal folder a glob starts with, if any
  const where = [rel, globDir].filter(Boolean).join('/');
  if (where !== '' && !INDEXED.test(where)) return; // a non-indexed folder: docker/, migrations/, tasks/, .github/ ...
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason:
          'Indexed code (src/, scripts/, tests/): use mcp__codegraph__codegraph_explore (CLAUDE.md). Grep/Glob stay free for docs, migrations, docker, configs and .env, or with a path/glob that names them.',
      },
    }),
  );
});
