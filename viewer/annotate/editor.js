/* A small picture editor: pen, square and circle. Drag an outline to move it,
 * drag a corner to resize it, Delete removes it. Marks are in picture pixels. */

export function createEditor(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d');
  const base = Math.max(3, Math.round(image.width / 400));
  const S = { tool: 'pen', color: '#ff3b30', marks: [], picked: null, past: [], onChange() {} };

  const keep = () => S.past.push(JSON.stringify(S.marks));
  const box = (m) => ({ x: Math.min(m.x, m.x + m.w), y: Math.min(m.y, m.y + m.h), w: Math.abs(m.w), h: Math.abs(m.h) });
  const corners = (m) => [[m.x, m.y], [m.x + m.w, m.y], [m.x + m.w, m.y + m.h], [m.x, m.y + m.h]];

  function trace(m, c = g) {
    c.beginPath();
    if (m.type === 'pen') m.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    else if (m.type === 'square') c.rect(m.x, m.y, m.w, m.h);
    else {
      const b = box(m);
      c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
    }
  }

  function draw(handles = true) {
    g.drawImage(image, 0, 0);
    g.lineCap = g.lineJoin = 'round';
    for (const m of S.marks) {
      trace(m);
      g.strokeStyle = m.color;
      g.lineWidth = base;
      g.stroke();
    }
    const m = handles && S.marks[S.picked];
    if (m && m.type !== 'pen') {
      g.fillStyle = '#fff';
      g.strokeStyle = '#000';
      g.lineWidth = base / 3;
      for (const [x, y] of corners(m)) {
        g.beginPath();
        g.arc(x, y, base * 1.8, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    S.onChange();
  }

  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
  };
  const reach = () => (10 * canvas.width) / canvas.getBoundingClientRect().width; // ten screen pixels

  let move = null; // what the current drag does
  canvas.onpointerdown = (e) => {
    if (e.button) return;
    const [x, y] = at(e);
    const near = reach();
    const m = S.marks[S.picked];
    const corner = m && m.type !== 'pen' ? corners(m).findIndex(([a, b]) => Math.hypot(a - x, b - y) < near) : -1;
    canvas.setPointerCapture(e.pointerId);
    if (corner >= 0) {
      keep();
      const [fx, fy] = corners(m)[(corner + 2) % 4]; // the opposite corner stays put
      move = (px, py) => Object.assign(m, { x: fx, y: fy, w: px - fx, h: py - fy });
      return;
    }
    g.lineWidth = near * 1.4;
    const hit = S.marks.findLastIndex((k) => (trace(k), g.isPointInStroke(x, y)));
    if (hit >= 0) {
      keep();
      S.picked = hit;
      const k = S.marks[hit];
      const from = JSON.parse(JSON.stringify(k));
      move = (px, py) => {
        if (k.type === 'pen') k.points = from.points.map(([a, b]) => [a + px - x, b + py - y]);
        else Object.assign(k, { x: from.x + px - x, y: from.y + py - y });
      };
      draw();
      return;
    }
    keep();
    const k = S.tool === 'pen'
      ? { type: 'pen', color: S.color, points: [[x, y]] }
      : { type: S.tool, color: S.color, x, y, w: 0, h: 0 };
    S.marks.push(k);
    S.picked = S.marks.length - 1;
    move = (px, py) => {
      if (k.type === 'pen') k.points.push([px, py]);
      else Object.assign(k, { w: px - x, h: py - y });
    };
  };
  canvas.onpointermove = (e) => {
    if (!move) return;
    move(...at(e));
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    move = null;
    const m = S.marks[S.picked];
    // a plain click with a tool leaves nothing behind
    if (m && (m.type === 'pen' ? m.points.length < 2 : Math.hypot(m.w, m.h) < reach() / 2)) {
      S.marks.splice(S.picked, 1);
      S.past.pop();
      S.picked = null;
    }
    draw();
  };

  return {
    canvas,
    state: S,
    draw,
    add(mark) {
      S.marks.push(mark);
      draw();
    },
    setTool(tool) {
      S.tool = tool;
      S.picked = null;
      draw();
    },
    setColor(color) {
      S.color = color;
      const m = S.marks[S.picked];
      if (m) {
        keep();
        m.color = color;
      }
      draw();
    },
    remove() {
      if (!S.marks[S.picked]) return;
      keep();
      S.marks.splice(S.picked, 1);
      S.picked = null;
      draw();
    },
    undo() {
      if (!S.past.length) return;
      S.marks = JSON.parse(S.past.pop());
      S.picked = null;
      draw();
    },
    /** marks as shares of the picture (0 to 1), so they hold at any size */
    marks: () => S.marks.map((m) => {
      const fx = (v) => +(v / canvas.width).toFixed(4);
      const fy = (v) => +(v / canvas.height).toFixed(4);
      if (m.type === 'pen') return { type: 'pen', color: m.color, points: m.points.map(([x, y]) => [fx(x), fy(y)]) };
      const b = box(m);
      return { type: m.type, color: m.color, x: fx(b.x), y: fy(b.y), width: fx(b.w), height: fy(b.h) };
    }),
    async file(format) {
      draw(false);
      const type = { jpg: 'image/jpeg', pdf: 'image/jpeg', webp: 'image/webp' }[format] || 'image/png';
      const blob = await new Promise((ok) => canvas.toBlob(ok, type, 0.92));
      draw();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return format === 'pdf' ? pdf(bytes, canvas.width, canvas.height) : bytes;
    },
  };
}

/** One-page PDF holding a JPEG. */
export function pdf(jpeg, w, h) {
  const enc = new TextEncoder();
  const [pw, ph] = [w * 0.75, h * 0.75]; // pixels to points
  const page = `q ${pw} 0 0 ${ph} 0 0 cm /P Do Q`;
  const chunks = [];
  const starts = [];
  let size = 0;
  const put = (d) => {
    const b = typeof d === 'string' ? enc.encode(d) : d;
    chunks.push(b);
    size += b.length;
  };
  const obj = (dict, stream) => {
    starts.push(size);
    put(`${starts.length} 0 obj\n${dict}\n`);
    if (stream) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  put('%PDF-1.4\n');
  obj('<</Type/Catalog/Pages 2 0 R>>');
  obj('<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</P 4 0 R>>>>/Contents 5 0 R>>`);
  obj(`<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>`, jpeg);
  obj(`<</Length ${page.length}>>`, page);
  const xref = size;
  put(`xref\n0 6\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let i = 0;
  for (const c of chunks) {
    out.set(c, i);
    i += c.length;
  }
  return out;
}
