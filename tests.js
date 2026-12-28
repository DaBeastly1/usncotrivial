// Tests tab: every existing exam, as given or with mastered questions swapped out, and a random test from any filters.
// Either one opens on a page of its own with all its questions, reveal buttons and an answer key.
const Tests = (() => {
  const { $, el, num, link, data, store, shuffle, examOf, examName, examsOf, pdfPage, topicTags, zipOf, picture, missing, segmented, plural, toast, go, onShow } = Site;
  let filters, draws = [];
  let R;               // settings: { side, swap, size, order, hide, open: {competition: whether its list is open} }
  let test = null;     // the open test: { title, exam?, ids, swaps: {new id: old id}, hide, shown: [ids], key }

  function restore() {
    const s = store.get("chem-tests") || {};
    R = { side: s.side === "random" ? "random" : "existing", swap: !!s.swap, size: s.size >= 1 && s.size <= 200 ? Math.round(s.size) : 60, order: ["topic", "easy", "mixed"].includes(s.order) ? s.order : "topic", hide: !!s.hide, open: { ...s.open } };
    const t = store.get("chem-test");
    if (t?.ids?.length && t.ids.every(id => data.byId.has(id)) && Object.values(t.swaps || {}).every(id => data.byId.has(id))) test = t;
  }
  const save = () => store.set("chem-tests", R);

  /* ---- existing tests ---- */
  // A question like q that isn't mastered or used yet: shares its subtopics, then as close as possible in difficulty.
  function similar(q, used) {
    let best = null, low = Infinity;
    for (const c of data.Q) {
      if (used.has(c.id) || c.style !== q.style || Mastered.has(c) || !Site.usable(c)) continue;
      const shared = c.topics.filter(t => q.topics.includes(t)).length;
      if (!shared && c.sec !== q.sec) continue;
      const alike = shared / new Set([...c.topics, ...q.topics]).size;
      const cost = (1 - alike) * 3 + (shared ? 0 : 6) + Math.abs(c.d - q.d) * 2 + Math.random() * .8;   // a little chance, so swaps vary
      if (cost < low) { low = cost; best = c; }
    }
    return best;
  }
  function takeExisting(set, exam, qs) {
    const ids = qs.map(q => q.id), used = new Set(ids), swaps = {};
    if (R.swap) qs.forEach((q, i) => {
      const other = Mastered.has(q) && similar(q, used);
      if (other) { used.add(other.id); ids[i] = other.id; swaps[other.id] = q.id; }
    });
    take({ title: `${set} ${examName(qs[0])}`, exam, ids, swaps, hide: false, shown: [], key: false });
  }
  function drawExisting() {
    $("swapNote").textContent = R.swap ? "Each question you’ve mastered is replaced by one you haven’t, on the same subtopic and close in difficulty." : "Every question exactly as it was on the exam.";
    const sets = Object.keys(data.sets);
    $("existing").replaceChildren(...sets.map(s => {
      const cards = examsOf(s).map(x => {
        const qs = data.Q.filter(q => q.set === s && q.exam === x), n = Mastered.count(qs);
        const bar = el("span", { className: "bar" }, el("span"));
        bar.firstChild.style.width = n / qs.length * 100 + "%";
        return el("button", { onclick: () => takeExisting(s, x, qs) }, el("b", { textContent: examName(qs[0]) }), el("i", { textContent: `${n} of ${qs.length} mastered` }), bar);
      });
      const list = el("div", { className: "years" }, ...cards), drop = el("button", { className: "drop" }, el("b", { textContent: s }), el("i", { textContent: plural(cards.length, "exam") }));
      const show = on => { list.hidden = !on; drop.setAttribute("aria-expanded", on); };
      drop.onclick = () => { R.open[s] = list.hidden; save(); show(list.hidden); };
      show(R.open[s] ?? sets.length === 1);   // with several competitions, they start closed
      return el("section", {}, el("h3", {}, drop), list);
    }));
  }

  /* ---- random test ---- */
  // Takes one question from each topic in turn until the test is full, so the topics stay even.
  function pick() {
    const groups = filters.groups().map(g => ({ ...g, list: shuffle(g.list), got: [] })), used = new Set();
    let left = R.size, more = true;
    while (left && more) {
      more = false;
      for (const g of groups) {
        let q;
        while ((q = g.list.pop()) && used.has(q.id));
        if (q && left) { g.got.push(q); used.add(q.id); left--; more = true; }
      }
    }
    return groups;
  }
  function makeRandom() {
    const groups = pick();
    let qs = groups.flatMap(g => g.got.sort((a, b) => a.n - b.n));
    if (R.order === "easy") qs = shuffle(qs).sort((a, b) => a.d - b.d);
    if (R.order === "mixed") qs = shuffle(qs);
    take({ title: "Random test", ids: qs.map(q => q.id), swaps: {}, hide: R.hide, shown: [], key: false });
  }
  function drawRandom() {
    const fit = filters.matching().length, got = pick().filter(g => g.got.length).map(g => ({ name: g.name, n: g.got.length }));
    const least = Math.min(...got.map(g => g.n)), most = Math.max(...got.map(g => g.n));
    const mix = got.length < 2 ? ""
      : most - least <= 1 ? ` The test takes ${most === least ? most : `${least} or ${most}`} from each of ${got.length} topics${got.length === data.topics.length && R.size === 60 ? ", the same mix as a real Local" : ""}.`
      : got.length < 4 ? ` The test takes ${got.map(g => `${g.n} from ${g.name}`).join(" and ")}.` : " The test spreads them over the topics as evenly as it can.";
    $("fit").textContent = !fit ? "No questions fit these filters. Widen the years or difficulty, remove a topic, or include mastered questions."
      : fit < R.size ? `Only ${plural(fit, "question")} ${fit === 1 ? "fits" : "fit"} these filters, so the test will have ${num(fit)}.`
      : `${num(fit)} questions fit.${mix}`;
    $("make").disabled = !fit;
    if (document.activeElement !== $("size")) $("size").value = R.size;
  }

  function drawChooser() {
    draws.forEach(f => f());
    $("hideFrom").checked = R.hide;
    $("existingSide").hidden = R.side !== "existing"; $("randomSide").hidden = R.side !== "random";
    R.side === "existing" ? drawExisting() : (filters.draw(), drawRandom());
    $("resume").hidden = !test;
    if (test) $("resume").replaceChildren(el("span", {}, "Still open: ", el("b", { textContent: test.title }), `, ${test.shown.length} of ${test.ids.length} answers revealed`), el("div", {}, el("button", { textContent: "Discard", onclick: discard }), el("button", { className: "main", textContent: "Continue", onclick: () => go("sheet") })));
  }

  function discard() {
    const old = test, put = t => { test = t; keep(); drawChooser(); };
    put(null);
    toast(`Discarded ${old.title}.`, () => put(old));
  }

  /* ---- the test itself ---- */
  const keep = () => store.set("chem-test", test);
  let built = null, watch, items = [];
  function take(t) { test = t; built = null; keep(); go("sheet"); }
  function drawSheet() {
    if (!test) return go("tests");
    if (built === test) return;
    built = test;
    const qs = test.ids.map(id => data.byId.get(id)), swapped = Object.keys(test.swaps).length, asGiven = !!test.exam && !swapped;
    const original = test.exam && examOf(data.byId.get(Object.values(test.swaps)[0]) || qs[0]);
    $("sheetName").textContent = test.title;
    $("sheetMeta").replaceChildren(plural(qs.length, "question"), ...(swapped ? [`, ${num(swapped)} swapped for similar ones`] : []), ...(original?.pdf ? [", ", link("open the original exam", original.pdf)] : []));
    $("again").hidden = !!test.exam;
    $("sheetMiss").replaceChildren();
    watch?.disconnect();
    watch = new IntersectionObserver(seen => { for (const x of seen) if (x.isIntersecting) { watch.unobserve(x.target); items[x.target.dataset.i].load(); } }, { rootMargin: "900px 0px" });
    items = qs.map((q, i) => item(q, i, asGiven));
    $("questions").classList.toggle("given", asGiven);
    $("questions").replaceChildren(...items.map(x => x.node));
    items.forEach(x => watch.observe(x.node));
    $("keyList").replaceChildren(...qs.map((q, i) => el("li", {}, el("button", { onclick: () => items[i].node.scrollIntoView({ block: "start" }) }, el("i", { textContent: i + 1 }), el("b", { textContent: q.answer })))));
    drawKey(); drawBar();
    const last = Math.max(-1, ...test.shown.map(id => test.ids.indexOf(id)));
    if (last >= 0 && last < items.length - 1) items[last + 1].node.scrollIntoView({ block: "start" });
  }
  function item(q, i, asGiven) {
    const pic = el("div", { className: "paper" }), after = el("div", { className: "after" });
    pic.style.minHeight = Math.min(q.h * .8, 300) + "px";
    const source = `${q.set} ${examName(q)}, #${q.n}`, swapped = q.id in test.swaps;
    const from = el("p", { className: "from", textContent: source, hidden: asGiven || test.hide || (test.exam && !swapped) });
    if (swapped) from.replaceChildren(el("b", { textContent: "Swapped in" }), ` from ${source}, because you’ve mastered the original`);
    const show = el("button", { onclick: () => flip(!test.shown.includes(q.id)) });
    const box = el("input", { type: "checkbox", checked: Mastered.has(q), onchange: () => Mastered.set([q], box.checked) });
    const node = el("li", {}, el("h3", { textContent: i + 1 }), el("div", { className: "body" }, from, pic,
      el("div", { className: "acts" }, show, el("label", { className: "check" }, box, "Mastered")), after));
    node.dataset.i = i;
    after.append(el("p", { className: "letter" }, "Answer ", el("b", { textContent: q.answer })),
      el("p", {}, `Difficulty ${q.d} of 10`, ...(test.hide ? [", ", source] : []), ...(examOf(q).solutions ? [", ", link("worked solutions", examOf(q).solutions)] : [])),
      el("ul", { className: "tags" }, ...topicTags(q)));
    const label = () => { const on = test.shown.includes(q.id); show.textContent = on ? "Hide answer" : "Reveal answer"; after.hidden = !on; };
    function flip(on) {
      test.shown = on ? [...test.shown, q.id] : test.shown.filter(id => id !== q.id);
      keep(); label(); drawBar();
    }
    async function load() {
      try { pic.replaceChildren(await picture(q, !asGiven, test.hide)); }
      catch {
        pic.replaceChildren(el("p", {}, Site.library ? `Question ${i + 1} is #${q.n} in the ${examName(q)} exam. ` : `Question ${i + 1} didn’t load. `, link("Read it in the exam PDF", pdfPage(q))));
        if (!$("sheetMiss").children.length) $("sheetMiss").replaceChildren(missing(q, () => { $("sheetMiss").replaceChildren(); items.forEach(x => { if (!x.node.querySelector(".pic")) { watch.unobserve(x.node); watch.observe(x.node); } }); }, test.ids.map(id => data.byId.get(id))));
      }
      pic.style.minHeight = "";
    }
    label();
    return { node, load, mark: () => box.checked = Mastered.has(q) };
  }
  function drawBar() { $("sheetCount").textContent = `${test.shown.length} of ${test.ids.length} answers revealed`; }
  function drawKey() {
    $("keyList").hidden = !test.key;
    $("keyShow").textContent = test.key ? "Hide answer key" : "Show answer key";
  }

  /* ---- saving it as a PDF ---- */
  let finished = null;   // { test, file }: a PDF that was made but not saved yet, so the next press doesn't start over
  async function savePDF() {
    const b = $("pdf"), t = test, qs = t.ids.map(id => data.byId.get(id)), swapped = Object.keys(t.swaps).length, asGiven = !!t.exam && !swapped;
    if (b.disabled) return;
    const say = s => b.textContent = s, end = (...message) => { b.disabled = false; say("Save as PDF"); if (message.length) toast(...message); };
    b.disabled = true; say("Preparing…");
    const downloads = await Promise.resolve(window.claude?.use?.("downloads")).catch(() => null);
    if (!downloads) return end("This view can’t save files. Open the site in a browser to save the PDF.");

    if (finished?.test !== t) {
      let pngs;
      try { pngs = await Images.all(qs.map(q => ({ path: zipOf(q), name: q.img })), n => say(`Preparing ${n} of ${qs.length}…`)); }
      catch (e) {
        if (e.exams) return end(`The PDF needs ${plural(e.exams.length, "exam")} you haven’t added yet: ${e.exams.join(", ")}.`, () => go("exams"), "Add exams", 30);
        console.error(e, e.cause);
        const n = e.missing ?? qs.length, code = e.cause?.code;
        if (code === "not_granted" || code === "not_found" || e.cause?.message === "no access") return end("The PDF needs the question images, and this page doesn’t have access to them.");
        return end(`The PDF needs all ${qs.length} question images, and ${n === qs.length ? "they" : n} didn’t load.${n < qs.length ? ` The other ${qs.length - n} are ready, so trying again is quicker.` : ""}`, savePDF, "Try again", 30);
      }
      try {
        finished = { test: t, file: TestPDF.make({
          title: t.title, note: plural(qs.length, "question") + (swapped ? `, ${swapped} swapped for similar ones` : ""),
          items: qs.map((q, i) => asGiven ? { png: pngs[i] } : { png: pngs[i], number: i + 1, cover: q.num }),
          key: qs.map((q, i) => ({ number: i + 1, answer: q.answer, source: asGiven ? "" : `${q.set} ${examName(q)}, #${q.n}` }))
        }) };
      } catch (e) { console.error(e); return end(`The images loaded, but the PDF couldn’t be put together (${e.message}).`); }
    }
    try {
      const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, "0")).join("-");
      await downloads.save({ filename: `${t.title}${swapped ? " with swaps" : ""}${asGiven ? "" : " " + day}.pdf`, data: finished.file });
      finished = null;
      end("PDF saved. The answer key is at the end.");
    } catch (e) {
      if (e?.code === "declined") return end();
      console.error(e);
      if (e?.code === "rate_limited") end("Another save is still open. Finish that one, then try again.", savePDF, "Try again", 30);
      else end("The PDF is ready, but it couldn’t be saved here. If trying again doesn’t help, open the site in a browser on a computer.", savePDF, "Try again", 30);
    }
  }

  function start() {
    restore();
    filters = Filters($("randomFilters"), "chem-random", drawRandom);
    const set = (k, draw = drawChooser) => v => { R[k] = v; save(); draw(); };
    draws = [
      segmented($("side"), [["existing", "Existing tests"], ["random", "Random test"]], () => R.side, set("side")),
      segmented($("swap"), [[false, "As given"], [true, "Swap what I’ve mastered"]], () => R.swap, set("swap")),
      segmented($("sizes"), [[60, "60"], [30, "30"], [20, "20"], [10, "10"]], () => R.size, set("size")),
      segmented($("order"), [["topic", "By topic"], ["easy", "By difficulty"], ["mixed", "Random"]], () => R.order, set("order"))
    ];
    $("size").onchange = () => { const n = Math.round(+$("size").value); R.size = n >= 1 ? Math.min(n, 200) : 60; $("size").value = R.size; save(); drawChooser(); };
    $("size").onkeydown = e => { if (e.key === "Enter") $("size").blur(); };
    $("hideFrom").onchange = e => set("hide")(e.target.checked);
    $("make").onclick = $("again").onclick = makeRandom;
    $("leave").onclick = () => go("tests");
    $("pdf").onclick = savePDF;
    $("toKey").onclick = () => $("key").scrollIntoView({ block: "center" });
    $("keyShow").onclick = () => { test.key = !test.key; keep(); drawKey(); if (test.key) $("key").scrollIntoView({ block: "start" }); };
    onShow.tests = drawChooser;
    onShow.sheet = drawSheet;
    Site.library?.onChange(() => { if (Site.view === "tests") drawChooser(); });
    Mastered.onChange(() => {
      if (Site.view === "tests") drawChooser();
      items.forEach(x => x.mark());
    });
  }
  return { start, similar, get open() { return !!test; } };
})();
