/** Normalize: CRLF→LF, trim trailing spaces on each line, drop trailing blank lines. */
export function normalizeOutput(s = '') {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n+$/, '');
}

export function outputsMatch(actual, expected) {
  return normalizeOutput(actual) === normalizeOutput(expected);
}
