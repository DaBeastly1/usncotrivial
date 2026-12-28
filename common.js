// Shared by the three tabs: the question data, small page helpers, and the filter controls.
const Site = (() => {
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const num = n => n.toLocaleString("en-US");
  const link = (text, href) => el("a", { href, target: "_blank", rel: "noopener", textContent: text });
  const span = ([a, b]) => a === b ? String(a) : `${a} to ${b}`;
  const STYLES = { mc: "Multiple choice", frq: "Free response" };
  const D = { min: 1, max: 10, step: .5 };
  const data = { Q: [], byId: new Map(), topics: [], sets: {}, subName: {}, catOf: {}, Y: null };

  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
  };
  function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* questions */
  const examOf = q => data.sets[q.set].exams[q.exam] || {};
  const examName = q => examOf(q).label || q.exam;
  const examsOf = set => [...new Set(data.Q.filter(q => q.set === set).map(q => q.exam))].reverse();   // newest first
  const zipOf = q => data.sets[q.set].zip;
  const inTopic = (q, t) => q.topics.some(s => data.catOf[s] === t);
  const topicName = t => data.topics.find(x => x.id === t).name;
  const pdfPage = q => examOf(q).pdf && examOf(q).pdf + "#page=" + q.page;
  const topicTags = q => [...new Set(q.topics.map(t => data.catOf[t]))].map(c =>
    el("li", {}, el("b", { textContent: topicName(c) }), ": " + q.topics.filter(t => data.catOf[t] === c).map(t => data.subName[t]).join(", ")));
  // The picture of a question. `cover` hides the number printed in it, for tests that number questions afresh;
  // `secret` keeps the exam out of the picture's description too.
  const describe = (q, secret) => secret ? "The question, as printed in its exam" : `Question ${q.n} from ${q.set} ${examName(q)}`;
  async function picture(q, cover, secret) {
    const src = await Images.get(zipOf(q), q.img);
    const box = el("div", { className: "pic" }, el("img", { src, width: Math.round(q.w * .8), height: Math.round(q.h * .8), alt: describe(q, secret) }));
    if (cover && q.num[0]) {
      const hide = el("span");
      hide.style.width = q.num[0] / q.w * 100 + "%"; hide.style.height = q.num[1] / q.h * 100 + "%";
      box.append(hide);
    }
    return box;
  }
  // Shown when the images can't be read: choose a copy of the zip, try again, or go to the PDF.
  const waiting = new Set();                    // everything on the page still waiting for its image
  function retryAll() { const all = [...waiting]; waiting.clear(); all.forEach(f => f()); }
  function missing(q, again, all = [q]) {   // all: every question of the test it is in
    waiting.add(again);
    if (Site.library) return Site.library.card(q, all);
    const msg = el("p", { textContent: "The question images are kept in the owner’s project files, not on this page. If you have a copy of the images zip, choose it once and this browser will remember it." });
    const pick = el("input", { type: "file", accept: ".zip,application/zip" });
    pick.onchange = async () => {
      if (!pick.files[0]) return;
      try { await Images.choose(zipOf(q), pick.files[0], q.img); retryAll(); }
      catch (err) { msg.textContent = err.message + ` Choose “${zipOf(q).split("/").pop()}”.`; }
    };
    return el("div", { className: "miss" }, el("b", { textContent: "Couldn’t load the question image" }), msg,
      el("div", { className: "row" }, el("label", {}, "Choose the zip", pick), el("button", { textContent: "Try again", onclick: retryAll }), link("Read it in the exam PDF", pdfPage(q))));
  }

  /* controls */
  // One choice out of a few. `options` is [[value, label], …]; returns a function that redraws it.
  function segmented(box, options, get, set) {
    const buttons = options.map(([v, label]) => el("button", { textContent: label, onclick: () => set(v) }));
    box.replaceChildren(...buttons);
    return () => buttons.forEach((b, i) => b.setAttribute("aria-pressed", options[i][0] === get()));
  }
  // A two-ended slider over a small bar chart of how many questions there are at each step.
  function range(box, r, names, get, questions, valueOf, changed) {
    const n = Math.round((r.max - r.min) / r.step) + 1;
    const bars = el("div", { className: "bars" }, ...Array.from({ length: n }, () => el("span")));
    const fill = el("b"), rail = el("div", { className: "rail" }, fill);
    const input = i => {
      const x = el("input", { type: "range", min: r.min, max: r.max, step: r.step, value: get()[i] });
      x.setAttribute("aria-label", names[i]);
      x.oninput = () => {
        const now = get();
        now[i] = i ? Math.max(+x.value, now[0]) : Math.min(+x.value, now[1]);
        x.value = now[i];
        changed();
      };
      return x;
    };
    const lo = input(0), hi = input(1);
    box.replaceChildren(bars, rail, lo, hi);
    return () => {
      const c = Array(n).fill(0), [a, b] = get(), at = v => (v - r.min) / (r.max - r.min);
      for (const q of questions()) c[Math.round((valueOf(q) - r.min) / r.step)]++;
      const top = Math.max(1, ...c);
      [...bars.children].forEach((s, i) => { const v = r.min + i * r.step; s.style.height = c[i] / top * 100 + "%"; s.className = v >= a && v <= b ? "in" : ""; });
      fill.style.left = at(a) * 100 + "%"; fill.style.right = (1 - at(b)) * 100 + "%";
      lo.value = a; hi.value = b;
      lo.style.zIndex = a > (r.min + r.max) / 2 ? 2 : 1; hi.style.zIndex = 1;
    };
  }
  // The box where years are typed: "2019", "2015-2019", "15 to 19". An empty box means every year.
  function yearBox(box, hint, get, changed) {
    const say = problem => {
      hint.textContent = problem || "Drag, or type 2019 or 2015-2019.";
      hint.classList.toggle("bad", !!problem);
      box.setAttribute("aria-invalid", !!problem);
    };
    const put = (a, b) => { const now = get(); now[0] = a; now[1] = b; changed(); };
    box.onfocus = () => box.select();
    box.onkeydown = e => { if (e.key === "Enter") box.blur(); };
    box.onchange = () => {
      const { min, max } = data.Y, parts = box.value.match(/\d+/g) || [];
      if (!box.value.trim()) return put(min, max);
      const years = parts.map(p => p.length === 2 ? 2000 + +p : +p).sort((a, b) => a - b);
      if (!years.length || years.length > 2 || parts.some(p => p.length !== 2 && p.length !== 4)) return say("Type one year, or two for a range, like 2015-2019.");
      const a = years[0], b = years.at(-1);
      if (b < min || a > max) return say(`The questions run from ${min} to ${max}.`);
      put(Math.max(a, min), Math.min(b, max));
    };
    return () => { box.value = span(get()); say(); };
  }
  const within = (saved, r) => saved?.length === 2 && saved[0] <= saved[1] ? [Math.max(r.min, saved[0]), Math.min(r.max, saved[1])] : [r.min, r.max];

  let toastTimer;
  function toast(text, act, label = "Undo", seconds = 8) {
    clearTimeout(toastTimer);
    $("toast").replaceChildren(text, ...(act ? [el("button", { textContent: label, onclick: () => { $("toast").hidden = true; act(); } })] : []));
    $("toast").hidden = false;
    toastTimer = setTimeout(() => $("toast").hidden = true, seconds * 1000);
  }

  const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;

  /* tabs */
  const VIEWS = { practice: "practice", tests: "tests", sheet: "tests", mastered: "mastered", appearance: "appearance" };   // view -> tab it belongs to
  if ($("exams")) VIEWS.exams = "exams";   // only on the public website
  const onShow = {};
  let view = "";
  function go(to, hash = "tab-" + to) {
    view = to;
    for (const v in VIEWS) $(v).hidden = v !== to;
    for (const b of $("tabs").children) b.setAttribute("aria-current", b.dataset.tab === VIEWS[to] ? "page" : "false");
    history.replaceState(null, "", "#" + hash);
    $("toast").hidden = true;
    scrollTo(0, 0);
    onShow[to]?.();
  }

  // On the public website, `library` holds the exam PDFs this visitor has added, and questions come from those. It is null here.
  const usable = q => !Site.library || Site.library.usable(q);

  return { library: null, usable, retryAll, $, el, num, link, span, STYLES, D, data, store, shuffle, examOf, examName, examsOf, zipOf, inTopic, topicName, pdfPage, topicTags, describe, picture, missing, segmented, range, yearBox, within, plural, toast, go, onShow, get view() { return view; } };
})();
