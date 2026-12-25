import test from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import { CodeMap, decode, encode, trim } from './annotate/codemap.js';
import { pdf } from './annotate/editor.js';

test('mappings survive a round trip', () => {
  const rows = [[[0, 0, 0, 0], [12, 1, 340, 7], [90]], [], [[5, 0, 2, 100000]]];
  assert.deepEqual(decode(encode(rows)), rows);
});

test('a place in the minified program leads back to our line, and library code does not', async () => {
  const lib = 'export function lib(f) { return f(); }';
  const own = 'import { lib } from "lib";\nfunction outer() {\n  return lib(() => {\n    throw new Error("here");\n  });\n}\nouter();';
  const { outputFiles } = await esbuild.build({
    stdin: { contents: own, sourcefile: 'own.js' }, bundle: true, minify: true, sourcemap: 'external', outfile: 'x.js', write: false,
    plugins: [{ name: 'lib', setup(b) {
      b.onResolve({ filter: /^lib$/ }, () => ({ path: 'lib', namespace: 'lib' }));
      b.onLoad({ filter: /.*/, namespace: 'lib' }, () => ({ contents: lib }));
    } }],
  });
  const map = new CodeMap(trim(JSON.parse(outputFiles.find((f) => f.path.endsWith('.map')).text), (s) => (s.endsWith('own.js') ? 'own.js' : null)));
  assert.deepEqual(map.sources, ['own.js']);
  let stack;
  try {
    (0, eval)(outputFiles.find((f) => f.path.endsWith('.js')).text);
  } catch (e) {
    stack = e.stack.split('\n').filter((l) => l.includes('<anonymous>:')).join('\n');
  }
  const trace = map.trace(stack, 1);
  assert.deepEqual(trace.map((p) => p.line), [4, 3, 7]);
  assert.equal(trace[0].code, 'throw new Error("here");');
  assert.equal(trace[0].function, 'outer');
});

test('the enclosing function is named, through blocks and not past them', () => {
  const src = 'function a() {\n  one();\n}\n\ntry {\n  two();\n} catch {}\nclass K {\n  put(x) {\n    if (x) {\n      three();\n    }\n  }\n}\nconst arrow = (x) => {\n  four();\n};';
  const map = new CodeMap({ sources: ['f.js'], sourcesContent: [src], mappings: '' });
  assert.deepEqual([2, 6, 11, 16].map((l) => map.at('f.js', l).function), ['a', undefined, 'put', 'arrow']);
});

test('the pdf has correct offsets', () => {
  const text = Buffer.from(pdf(new Uint8Array([255, 216, 255, 217]), 100, 50)).toString('latin1');
  const at = [...text.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => +m[1]);
  assert.equal(at.length, 5);
  at.forEach((o, i) => assert.ok(text.slice(o).startsWith(`${i + 1} 0 obj`)));
  assert.ok(text.slice(+/startxref\n(\d+)/.exec(text)[1]).startsWith('xref'));
});
