import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { test } from 'node:test';

test('source and public directories contain no development snapshots', async () => {
  for (const directory of ['src', 'public']) {
    const files = await readdir(new URL(`../${directory}/`, import.meta.url), { recursive: true });
    const snapshots = files.filter((file) => /\.backup(?:[-.]|$)/.test(file)).sort();

    assert.deepEqual(snapshots, [], `Development snapshots in ${directory}/`);
  }
});
