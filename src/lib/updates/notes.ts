// latest.json carries the newest versions' notes, as written in CHANGELOG.md (scripts/changelog.mjs).

export interface Release {
  version: string;
  items: string[];
}

function compare(a: string, b: string): number {
  const parts = (v: string) => v.replace(/^v/, '').split('-')[0].split('.').map((n) => Number(n) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/** The list items of every version newer than `current`, as plain text, newest first. */
export function notesSince(markdown: string, current: string): Release[] {
  const out: Release[] = [];
  let release: Release | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^##\s/.test(line)) {
      const version = /^##\s+\[?v?(\d+\.\d+\.\d+)/.exec(line)?.[1];
      release = version && (!current || compare(version, current) > 0) ? { version, items: [] } : null;
      if (release) out.push(release);
      continue;
    }
    const item = /^\s*[-*]\s+(.+?)\s*$/.exec(line)?.[1];
    if (release && item) release.items.push(item.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));
  }
  return out.filter((r) => r.items.length);
}
