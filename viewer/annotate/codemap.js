/* The code map lets a note name the file and line behind whatever was clicked.
 * build.mjs embeds one in the page: a source map cut down to our own files,
 * with their text, so it always matches the running version. No DOM in here. */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VAL = Object.fromEntries([...B64].map((c, i) => [c, i]));

/** Source-map text -> per generated line, [column, source, line, col], or [column] for foreign code. */
export function decode(mappings) {
  let src = 0;
  let line = 0;
  let col = 0;
  return mappings.split(';').map((row) => {
    let gen = 0;
    if (!row) return [];
    return row.split(',').map((seg) => {
      const f = [];
      let shift = 0;
      let v = 0;
      for (const c of seg) {
        const d = VAL[c];
        v |= (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          f.push(v & 1 ? -(v >>> 1) : v >>> 1);
          v = shift = 0;
        }
      }
      gen += f[0];
      if (f.length < 4) return [gen];
      return [gen, (src += f[1]), (line += f[2]), (col += f[3])];
    });
  });
}

export function encode(rows) {
  const vlq = (n) => {
    let v = n < 0 ? (-n << 1) | 1 : n << 1;
    let out = '';
    do {
      const d = v & 31;
      v >>>= 5;
      out += B64[v ? d | 32 : d];
    } while (v);
    return out;
  };
  let src = 0;
  let line = 0;
  let col = 0;
  return rows.map((row) => {
    let gen = 0;
    return row.map((s) => {
      let out = vlq(s[0] - gen);
      gen = s[0];
      if (s.length === 4) {
        out += vlq(s[1] - src) + vlq(s[2] - line) + vlq(s[3] - col);
        [, src, line, col] = s;
      }
      return out;
    }).join(',');
  }).join(';');
}

/** Keep only the files `rename` gives a name to; everything else becomes "foreign". */
export function trim(map, rename) {
  const names = map.sources.map(rename);
  const kept = names.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  const to = new Map(kept.map((old, i) => [old, i]));
  const rows = decode(map.mappings).map((row) => {
    const out = [];
    for (const s of row) {
      const own = s.length === 4 && to.has(s[1]);
      if (own) out.push([s[0], to.get(s[1]), s[2], s[3]]);
      else if (out.length && out.at(-1).length === 4) out.push([s[0]]); // one marker ends our code
    }
    return out;
  });
  return {
    sources: kept.map((i) => names[i]),
    sourcesContent: kept.map((i) => map.sourcesContent[i]),
    mappings: encode(rows),
  };
}

export class CodeMap {
  constructor({ sources, sourcesContent, mappings }) {
    this.sources = sources;
    this.text = sourcesContent.map((t) => t.split('\n'));
    this.rows = decode(mappings);
  }

  /** { file, line, code, function } for a file and 1-based line */
  at(file, line) {
    const text = this.text[this.sources.indexOf(file)];
    const out = { file, line };
    if (!text || !text[line - 1]) return out;
    out.code = text[line - 1].trim().slice(0, 240);
    const indent = (s) => s.length - s.trimStart().length;
    let here = indent(text[line - 1]);
    const HEAD = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>|(?!if|for|while|switch|catch|return)(\w+)\s*\([^)]*\)\s*\{\s*$)/;
    for (let i = line - 1; i >= 0; i--) {
      if (!text[i].trim() || (i < line - 1 && indent(text[i]) >= here)) continue;
      const m = HEAD.exec(text[i]);
      if (m) {
        out.function = m[1] || m[2] || m[3];
        break;
      }
      here = indent(text[i]); // an enclosing if, loop or try: keep going outwards
    }
    return out;
  }

  /** generated line (0-based) and column (0-based) -> place in our source, or null */
  lookup(line, col) {
    const row = this.rows[line];
    if (!row || !row.length) return null;
    let lo = 0;
    let hi = row.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (row[mid][0] <= col) lo = mid;
      else hi = mid - 1;
    }
    const s = row[lo];
    if (s[0] > col || s.length < 4) return null;
    return this.at(this.sources[s[1]], s[2] + 1);
  }

  /** first line of `file` that contains `needle` */
  find(file, needle) {
    const text = this.text[this.sources.indexOf(file)];
    const i = text ? text.findIndex((l) => l.includes(needle)) : -1;
    return i < 0 ? { file } : this.at(file, i + 1);
  }

  /** Error.stack -> our own places, innermost first, without repeats */
  trace(stack, firstLine) {
    const out = [];
    for (const l of String(stack).split('\n')) {
      const m = /:(\d+):(\d+)\)?$/.exec(l);
      const p = m && this.lookup(m[1] - firstLine, m[2] - 1);
      if (!p || p.file.startsWith('viewer/annotate/')) continue;
      if (!out.some((o) => o.file === p.file && o.line === p.line)) out.push(p);
    }
    return out;
  }
}
