// Makes a PDF of a test: two columns of questions like a printed exam, then the answer key on a page of its own.
// The question images are 8-bit gray PNGs, and a PDF can hold a PNG's compressed pixels as they are, so nothing is redrawn.
const TestPDF = (() => {
  const PAGE = { w: 612, h: 792 }, SIDE = 46, TOP = 50, BOTTOM = 52, GAP = 18, BETWEEN = 15;   // points, US Letter
  const COL = (PAGE.w - 2 * SIDE - GAP) / 2, SCALE = 72 / 200;                                  // images were cut at 200 dpi

  // Text goes in as Latin-1, which the PDF's built-in Times fonts can show.
  const latin = s => s.replace(/[’‘]/g, "'").replace(/[^\x20-\xff]/g, "?");
  const quoted = s => "(" + latin(s).replace(/[\\()]/g, "\\$&") + ")";
  const n = x => String(Math.round(x * 100) / 100);
  const text = (x, y, size, s, bold) => `BT /${bold ? "B" : "R"} ${n(size)} Tf ${n(x)} ${n(y)} Td ${quoted(s)} Tj ET\n`;

  function readPNG(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [];
    if (v.getUint32(0) !== 0x89504e47 || b[24] !== 8 || b[25] !== 0 || b[28] !== 0) throw new Error("Unexpected image format.");
    for (let p = 8; p < b.length;) {
      const size = v.getUint32(p), type = String.fromCharCode(...b.subarray(p + 4, p + 8));
      if (type === "IDAT") parts.push(b.subarray(p + 8, p + 8 + size));
      p += 12 + size;
    }
    return { w: v.getUint32(16), h: v.getUint32(20), parts, size: parts.reduce((s, x) => s + x.length, 0) };
  }

  // items: [{ png, number, cover }]: number is printed over the original one, inside the box `cover` ([right, bottom] in
  // image pixels); leave it out to keep the question as it was. key: [{ number, answer, source }].
  function make({ title, note, items, key }) {
    const pages = [];
    let page, col, y;
    const newPage = () => { page = { draw: "", images: [] }; pages.push(page); col = 0; y = PAGE.h - TOP; };
    const colX = () => SIDE + col * (COL + GAP);
    newPage();
    page.draw += text(SIDE, y - 14, 18, title, true) + text(SIDE, y - 31, 11, note);
    let top = y - 50;   // both columns of the first page start under the title
    y = top;
    items.forEach((it, i) => {
      const img = readPNG(it.png), s = Math.min(SCALE, COL / img.w), w = img.w * s, h = img.h * s;
      const above = it.number && !it.cover?.[0] ? 15 : 0;   // no printed number to replace: put it on a line of its own
      if (y - h - above < BOTTOM && y < top) {
        if (++col > 1) { newPage(); top = y; } else y = top;
      }
      const x = colX();
      if (above) page.draw += text(x + 6, y - 11, 11, it.number + ".", true);
      y -= above;
      page.draw += `q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y - h)} cm /I${i} Do Q\n`;
      page.images.push(i);
      if (it.number && !above) {
        const [r, b] = it.cover, size = 11, wide = (String(it.number).length * .5 + .25) * size;   // Times digits are half an em wide
        page.draw += `1 g ${n(x)} ${n(y - b * s)} ${n(r * s)} ${n(b * s)} re f 0 g\n` + text(Math.max(x, x + (r - 3) * s - wide), y - (b - 3) * s, size, it.number + ".", true);
      }
      it.img = img;
      y -= h + BETWEEN;
    });
    // answer key
    const cols = key.some(k => k.source) ? 2 : 4, row = 17, perCol = Math.min(38, Math.max(15, Math.ceil(key.length / cols))), width = (PAGE.w - 2 * SIDE) / cols;
    key.forEach((k, i) => {
      const at = i % (perCol * cols);
      if (!at) { newPage(); page.draw += text(SIDE, y - 14, 18, "Answer key", true) + text(SIDE, y - 31, 11, title); }
      const x = SIDE + Math.floor(at / perCol) * width, line = PAGE.h - TOP - 58 - at % perCol * row, label = String(k.number);
      page.draw += text(x + 16 - label.length * 5.5, line, 11, label) + text(x + 26, line, 11, k.answer, true) + (k.source ? text(x + 46, line, 9.5, k.source) : "");
    });
    pages.forEach((p, i) => p.draw += text(SIDE, 30, 9, `${title}, page ${i + 1} of ${pages.length}`));

    // write the file: a list of numbered objects, then a table of where each one starts
    const out = [], starts = [], enc = s => Uint8Array.from(s, c => c.charCodeAt(0));
    let size = 0;
    const put = x => { const b = typeof x === "string" ? enc(x) : x; out.push(b); size += b.length; };
    const obj = (id, dict, stream) => {
      starts[id] = size;
      put(`${id} 0 obj\n${dict}\n`);
      if (stream) { put("stream\n"); stream.forEach(put); put("\nendstream\n"); }
      put("endobj\n");
    };
    const IMG = 5, PG = IMG + items.length;   // 1 catalog, 2 pages, 3 and 4 fonts, then images, then page + content pairs
    put("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${PG + 2 * i} 0 R`).join(" ")}] >>`);
    obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
    obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>");
    items.forEach(({ img }, i) => obj(IMG + i, `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent 8 /Columns ${img.w} >> /Length ${img.size} >>`, img.parts));
    pages.forEach((p, i) => {
      obj(PG + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << ${p.images.map(k => `/I${k} ${IMG + k} 0 R`).join(" ")} >> >> /Contents ${PG + 2 * i + 1} 0 R >>`);
      obj(PG + 2 * i + 1, `<< /Length ${p.draw.length} >>`, [p.draw]);
    });
    const table = size, count = PG + 2 * pages.length;
    put(`xref\n0 ${count}\n0000000000 65535 f \n` + starts.slice(1).map(s => String(s).padStart(10, "0") + " 00000 n \n").join(""));
    put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    return new Blob(out, { type: "application/pdf" });
  }
  return { make };
})();
