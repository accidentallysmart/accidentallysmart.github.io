'use strict';

/**
 * Bounded line-level LCS diff for the owner-only Developer Studio.
 * Returns a unified sequence of context/add/remove rows. Large files fail
 * closed with a useful message rather than allocating an unbounded matrix.
 */
function buildLineDiff(beforeText, afterText, maxCells = 2_500_000) {
  const beforeValue = String(beforeText ?? '').replace(/\r\n?/g, '\n');
  const afterValue = String(afterText ?? '').replace(/\r\n?/g, '\n');
  const before = beforeValue === '' ? [] : beforeValue.split('\n');
  const after = afterValue === '' ? [] : afterValue.split('\n');
  const rows = (before.length + 1) * (after.length + 1);
  if (!Number.isSafeInteger(rows) || rows > maxCells) {
    return { ok: false, reason: 'This file is too large for the in-browser line diff. Save is still protected by the host revision check.', added: 0, removed: 0, lines: [] };
  }

  const columns = after.length + 1;
  const table = new Uint32Array(rows);
  for (let i = before.length - 1; i >= 0; i--) {
    const row = i * columns;
    const nextRow = (i + 1) * columns;
    for (let j = after.length - 1; j >= 0; j--) {
      table[row + j] = before[i] === after[j]
        ? table[nextRow + j + 1] + 1
        : Math.max(table[nextRow + j], table[row + j + 1]);
    }
  }

  const lines = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      lines.push({ kind: 'context', text: before[i++] });
      j++;
    } else if (table[(i + 1) * columns + j] >= table[i * columns + j + 1]) {
      lines.push({ kind: 'remove', text: before[i++] });
      removed++;
    } else {
      lines.push({ kind: 'add', text: after[j++] });
      added++;
    }
  }
  while (i < before.length) { lines.push({ kind: 'remove', text: before[i++] }); removed++; }
  while (j < after.length) { lines.push({ kind: 'add', text: after[j++] }); added++; }
  return { ok: true, added, removed, lines };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { buildLineDiff };
if (typeof window !== 'undefined') window.ASSDeveloperDiff = { buildLineDiff };
