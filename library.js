// The exam PDFs this visitor has added. The site doesn't host the exams: a visitor downloads the PDFs, adds them here,
// and the questions are cut out of them in the browser. The files stay in this browser (IndexedDB) and are never uploaded.
// cuts.json says where each question sits: { files: {exam: SHA-256}, cuts: {image name: [[page, sx, sy, w, h, dx, dy], …]} },
// in pixels at 200 dpi. A question is its pieces, each copied from (sx, sy) on its page to (dx, dy) in the picture.
const Library = (() => {
  const { $, el, link, data, store, examOf, examName, examsOf, plural, go, onShow, toast, retryAll } = Site;
  const SCALE = 200 / 72;
  const have = new Map();        // exam -> how many pages the visitor's copy is shifted by (0 for the usual file)
  const heard = [];
  let only = store.get("chem-only-added") !== false, layout;

  const examOfName = name => name.replace(/_Q\d+\.png$/, "");
  const loadLayout = () => layout ||= fetch("cuts.json").then(r => { if (!r.ok) throw new Error("cuts.json"); return r.json(); }).catch(e => { layout = null; throw e; });

  /* ---- the files, kept in this browser ---- */
  const db = (mode, run) => new Promise((ok, no) => {
    const open = indexedDB.open("chem-practice-exams", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pdfs");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const t = open.result.transaction("pdfs", mode), req = run(t.objectStore("pdfs"));
      t.oncomplete = () => { open.result.close(); ok(req.result); };
      t.onerror = t.onabort = () => { open.result.close(); no(t.error); };
    };
  });
  const session = new Map();     // exam -> Blob, for browsers that won't keep files (some private windows)
  const fileOf = async exam => session.get(exam) || (await db("readonly", s => s.get(exam)))?.blob;

  /* ---- reading the PDFs ---- */
  let engine;
  const pdfjs = () => engine ||= import("./pdfjs/pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = new URL("pdfjs/pdf.worker.min.mjs", document.baseURI).href; return m; }).catch(e => { engine = null; throw e; });
  async function openPDF(blob) {
    const at = path => new URL("pdfjs/" + path, document.baseURI).href;
    return (await pdfjs()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()), standardFontDataUrl: at("standard_fonts/"), wasmUrl: at("wasm/"), verbosity: 0 }).promise;
  }
  // Only a few exams and pages are held at a time; each is opened or drawn once and shared by whoever asks.
  function recent(limit, make, drop = () => {}) {
    const kept = new Map();
    return Object.assign(key => {
      const job = kept.get(key) || make(key);
      kept.delete(key); kept.set(key, job);
      job.catch(() => kept.get(key) === job && kept.delete(key));
      if (kept.size > limit) { const [old, x] = kept.entries().next().value; kept.delete(old); x.then(drop, () => {}); }
      return job;
    }, { clear() { for (const x of kept.values()) x.then(drop, () => {}); kept.clear(); } });
  }
  const docs = recent(6, async exam => openPDF(await fileOf(exam)), d => setTimeout(() => d.loadingTask.destroy(), 20000));
  const pages = recent(10, async key => {   // "exam|page" -> its gray pixels at 200 dpi
    const [exam, n] = key.split("|"), page = await (await docs(exam)).getPage(+n + 1), view = page.getViewport({ scale: SCALE });
    const canvas = el("canvas", { width: Math.ceil(view.width), height: Math.ceil(view.height) }), ctx = canvas.getContext("2d", { willReadFrequently: true });
    await page.render({ canvas, canvasContext: ctx, viewport: view, background: "#fff" }).promise;
    const { data: px, width: w, height: h } = ctx.getImageData(0, 0, canvas.width, canvas.height), gray = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8;
    canvas.width = canvas.height = 0; page.cleanup();
    return { gray, w, h };
  });

  /* ---- one question's picture, as an 8-bit gray PNG ---- */
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
  function chunk(type, body) {
    const b = new Uint8Array(12 + body.length), v = new DataView(b.buffer);
    v.setUint32(0, body.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(body, 8);
    let c = ~0; for (let i = 4; i < b.length - 4; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8;
    v.setUint32(b.length - 4, ~c);
    return b;
  }
  async function png(w, h, rows) {   // rows: h lines, each a filter byte (0) and w gray pixels
    const head = new Uint8Array(13), v = new DataView(head.buffer);
    v.setUint32(0, w); v.setUint32(4, h); head[8] = 8;
    const z = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    return new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk("IHDR", head), chunk("IDAT", z), chunk("IEND", new Uint8Array())], { type: "image/png" });
  }
  async function cut(name) {
    const exam = examOfName(name), q = data.Q.find(q => q.img === name), pieces = (await loadLayout()).cuts[name];
    const line = q.w + 1, rows = new Uint8Array(line * q.h).fill(255);
    for (let y = 0; y < q.h; y++) rows[y * line] = 0;
    for (const [page, sx, sy, w, h, dx, dy] of pieces) {
      const p = await pages(exam + "|" + (page + have.get(exam)));
      for (let y = 0; y < h && sy + y < p.h; y++) rows.set(p.gray.subarray((sy + y) * p.w + sx, (sy + y) * p.w + Math.min(sx + w, p.w)), (dy + y) * line + 1 + dx);
    }
    return png(q.w, q.h, rows);
  }
  const blobs = new Map(), urls = new Map();
  let turn = Promise.resolve();
  function picture(name) {
    if (!have.has(examOfName(name))) return Promise.reject(new Error("That exam hasn’t been added."));
    if (!blobs.has(name)) {
      const job = turn.then(() => cut(name));   // one at a time: the PDF reader works through them in order anyway
      turn = job.catch(() => {});
      job.catch(() => blobs.delete(name));
      blobs.set(name, job);
    }
    return blobs.get(name);
  }
  const images = {
    get(_, name) {
      if (!urls.has(name)) { const job = picture(name).then(b => URL.createObjectURL(b)); job.catch(() => urls.delete(name)); urls.set(name, job); }
      return urls.get(name);
    },
    async all(list, progress) {
      const lacking = [...new Set(list.map(x => examOfName(x.name)))].filter(x => !have.has(x));
      if (lacking.length) throw Object.assign(new Error("Exams missing."), { exams: lacking.map(nameOf) });
      let n = 0;
      return Promise.all(list.map(async x => { const b = await picture(x.name); progress(++n); return new Uint8Array(await b.arrayBuffer()); }));
    }
  };

  /* ---- adding PDFs ---- */
  const exams = () => Object.keys(data.sets).flatMap(s => examsOf(s).map(x => data.Q.find(q => q.set === s && q.exam === x)));   // one question of each exam
  const nameOf = exam => examName(data.Q.find(q => q.exam === exam));
  // Which exam a PDF is. The files linked here are known by their fingerprint. Another copy counts if its question numbers
  // are printed in the same places, on the same pages or up to two pages earlier or later.
  async function recognize(file) {
    const L = await loadLayout(), bytes = await file.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
    const exact = Object.keys(L.files).find(x => L.files[x] === hash);
    if (exact) return { exam: exact, shift: 0 };
    const doc = await openPDF(file), seen = [];   // numbers on each page: [n, x, y] in points from the top left
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i), [, , , top] = page.view;
      seen.push((await page.getTextContent()).items.flatMap(t => { const m = /^\s*(\d{1,2})\.?(\s|$)/.exec(t.str || ""); return m ? [[+m[1], t.transform[4], top - t.transform[5]]] : []; }));
    }
    doc.loadingTask.destroy();
    let best = { score: 0 };
    for (const exam of Object.keys(L.files)) for (const shift of [0, -1, 1, -2, 2]) {
      const qs = data.Q.filter(q => q.exam === exam && q.num[0]);
      const score = qs.filter(q => {
        const [page, sx, sy, , , dx, dy] = L.cuts[q.img][0], x = (sx + 14 - dx) / SCALE, y = (sy + q.num[1] - dy) / SCALE;
        return seen[page + shift]?.some(([n, a, b]) => n === q.n && Math.abs(a - x) < 14 && Math.abs(b - y) < 8);
      }).length / qs.length;
      if (score > best.score) best = { exam, shift, score };
    }
    return best.score >= .8 ? best : null;
  }
  async function add(files) {
    const added = [], unknown = [];
    for (const [i, file] of [...files].entries()) {
      say(`Reading ${i + 1} of ${files.length}…`);
      let found = null;
      try { found = await recognize(file); } catch (e) { console.error(e); }
      if (!found) { unknown.push(file.name); continue; }
      const { exam, shift } = found;
      try { await db("readwrite", s => s.put({ blob: file, shift }, exam)); session.delete(exam); } catch { session.set(exam, file); }
      forget(exam); have.set(exam, shift); added.push(exam);
    }
    if (added.length) navigator.storage?.persist?.().catch(() => {});
    changed();
    const names = unknown.slice(0, 3).join(", ") + (unknown.length > 3 ? ` and ${unknown.length - 3} more` : "");
    toast([added.length ? `Added ${added.length === 1 ? "the " + nameOf(added[0]) + " exam" : plural(added.length, "exam")}.` : "", unknown.length ? `Couldn’t match ${names} to an exam. Use the PDFs linked under Exam PDFs.` : ""].filter(Boolean).join(" "), null, "", unknown.length ? 15 : 8);
  }
  function forget(exam) {
    for (const name of [...blobs.keys()]) if (examOfName(name) === exam) { urls.get(name)?.then(URL.revokeObjectURL, () => {}); urls.delete(name); blobs.delete(name); }
    docs.clear(); pages.clear();
  }
  async function remove(exam) {
    const shift = have.get(exam), blob = await fileOf(exam);
    have.delete(exam); forget(exam); session.delete(exam);
    await db("readwrite", s => s.delete(exam)).catch(() => {});
    changed();
    toast(`Removed the ${nameOf(exam)} exam.`, async () => { try { await db("readwrite", s => s.put({ blob, shift }, exam)); } catch { session.set(exam, blob); } have.set(exam, shift); changed(); });
  }
  function changed() { heard.forEach(f => f()); retryAll(); draw(); }

  /* ---- on the page ---- */
  function say(text) { for (const n of document.querySelectorAll(".adding")) n.textContent = text; }
  function picker(label, main) {
    const input = el("input", { type: "file", accept: ".pdf,application/pdf", multiple: true, onchange: () => { if (input.files.length) add([...input.files]); input.value = ""; } });
    return el("label", { className: "choose" + (main ? " main" : "") }, el("span", { className: "adding", textContent: label }), input);
  }
  // Shown where a question would be, when its exam hasn't been added.
  function card(q, all) {
    const need = [...new Set(all.map(q => q.exam))].filter(x => !have.has(x)), one = need.length < 2, name = examName(q), pdf = examOf(q).pdf;
    return el("div", { className: "miss" },
      el("b", { textContent: one ? `Add the ${name} exam to see ${all.length > 1 ? "these questions" : "this question"} here` : `This test uses ${need.length} exams you haven’t added` }),
      el("p", { textContent: `This site doesn’t include the exams themselves. Download ${one ? "the PDF" : "the PDFs"} once and add ${one ? "it" : "them"}, and the questions appear right on the page. Your files stay in this browser.` }),
      el("div", { className: "row" }, ...(one ? [link("Download the PDF", pdf), picker("Add the PDF", true)] : []), el("button", { textContent: "All exam PDFs", onclick: () => go("exams") }), ...(all.length > 1 ? [] : [link(`Read it in the PDF: page ${q.page}, #${q.n}`, `${pdf}#page=${q.page}`)])));
  }
  function draw() {
    const list = exams();
    $("examsTotal").textContent = `${have.size} of ${plural(list.length, "exam")} added`;
    $("onlyAdded").checked = only; $("onlyAdded").disabled = !have.size;
    $("addPDFs").replaceChildren(picker("Add PDFs", true));
    $("examList").replaceChildren(...list.map(q => {
      const on = have.has(q.exam), b = on ? el("button", { className: "link", textContent: "Remove", onclick: () => remove(q.exam) }) : link("Download", examOf(q).pdf);
      b.setAttribute("aria-label", `${b.textContent} ${q.set} ${examName(q)}`);
      return el("li", { className: on ? "on" : "" }, el("b", { textContent: examName(q) }), el("span", { textContent: on ? "Added" : "" }), b);
    }));
  }
  return {
    images,
    usable: q => !only || !have.size || have.has(q.exam),
    card, onChange(f) { heard.push(f); },
    async start() {
      try {
        const [keys, files] = [await db("readonly", s => s.getAllKeys()), await db("readonly", s => s.getAll())];
        keys.forEach((k, i) => { if (data.Q.some(q => q.exam === k)) have.set(k, files[i].shift || 0); });
      } catch (e) { console.error(e); }
      $("onlyAdded").onchange = e => { only = e.target.checked; store.set("chem-only-added", only); heard.forEach(f => f()); };
      onShow.exams = draw; draw();
      // PDFs can also be dropped anywhere on the page.
      addEventListener("dragover", e => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
      addEventListener("drop", e => { const files = [...e.dataTransfer?.files || []]; if (!files.length) return; e.preventDefault(); add(files); });
    }
  };
})();
Site.library = Library;
const Images = Library.images;
