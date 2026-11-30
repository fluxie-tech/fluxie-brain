import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const project = resolve(import.meta.dirname, '../..');
const hook = resolve(project, '.claude/hooks/block-code-search.mjs');

function denied(tool_name: string, tool_input: Record<string, string>): boolean {
  const run = spawnSync(process.execPath, [hook], {
    input: JSON.stringify({ tool_name, tool_input, cwd: project }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: project },
    encoding: 'utf8',
  });
  expect(run.status).toBe(0);
  return run.stdout.includes('"deny"');
}

describe('block-code-search hook', () => {
  it('denies Grep and Glob over the indexed TypeScript', () => {
    expect(denied('Grep', { pattern: 'syncEmbeddings', path: 'src/embeddings' })).toBe(true);
    expect(denied('Grep', { pattern: 'x' })).toBe(true);
    expect(denied('Glob', { pattern: '**/*.ts' })).toBe(true);
    expect(denied('Grep', { pattern: 'x', path: 'tests', glob: '*.ts' })).toBe(true);
  });

  it('lets through docs, non-indexed folders, non-code filters and paths outside the project', () => {
    expect(denied('Grep', { pattern: 'x', path: 'migrations' })).toBe(false);
    expect(denied('Grep', { pattern: 'x', path: 'tasks/plan.md' })).toBe(false);
    expect(denied('Grep', { pattern: 'x', glob: '**/*.md' })).toBe(false);
    expect(denied('Grep', { pattern: '.md', path: 'src' })).toBe(true); // the searched text never decides
    expect(denied('Grep', { pattern: 'x', type: 'json' })).toBe(false);
    expect(denied('Glob', { pattern: 'docker/**' })).toBe(false);
    expect(denied('Glob', { pattern: 'src/**/*.ts' })).toBe(true);
    expect(denied('Grep', { pattern: 'x', path: resolve(project, '..') })).toBe(false);
  });

  it('never breaks the tool call on a payload it does not understand', () => {
    const run = spawnSync(process.execPath, [hook], { input: 'not json', encoding: 'utf8' });
    expect(run.status).toBe(0);
    expect(run.stdout).toBe('');
  });
});
