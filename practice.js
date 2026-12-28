// Practice tab: one random question at a time from everything that matches the filters.
const Practice = (() => {
  const { $, el, num, link, STYLES, data, store, shuffle, examOf, examName, zipOf, pdfPage, topicTags, describe, picture, missing, go } = Site;
  let filters;
  let pool = [], bag = [];     // questions that match, and those not shown yet in this shuffle
  let trail = [], pos = -1;    // questions shown, for Back
  let hideInfo = !!store.get("chem-hide-tags");   // named when it only hid the topic tags

  function changed() {   // the filters changed
    pool = filters.matching(); bag = [];
    const now = trail[pos];
    if (!pool.length || !now || !pool.includes(now)) return next();
    refill();
    if ($("card").hidden) show(now); else { count(); preload(); }   // back from "no questions match"
  }
  // Mastered marks (or the exams added) changed: update what matches, but leave the question on screen alone.
  function marksChanged() {
    const before = new Set(pool);
    pool = filters.matching();
    const now = new Set(pool);
    bag = bag.filter(q => now.has(q));
    for (const q of pool) if (!before.has(q) && q !== trail[pos]) bag.splice(Math.floor(Math.random() * (bag.length + 1)), 0, q);
    filters.draw(); count();
    if (trail[pos]) $("done").checked = Mastered.has(trail[pos]);
    if (!$("empty").hidden) next();
  }

  function refill() { bag = shuffle(pool.filter(q => q !== trail[pos])); }   // a new shuffle of everything that matches
  function next() {
    const ahead = trail[pos + 1];
    if (ahead && filters.fits(ahead)) { pos++; return show(ahead); }   // forward again after Back
    if (!pool.length) return show(null);
    if (!bag.length) refill();
    const q = bag.pop() || pool[0];
    trail = trail.slice(0, pos + 1); trail.push(q); pos++;
    show(q);
  }
  function back() { if (pos > 0) { pos--; show(trail[pos]); } }
  function preload() { const q = bag[bag.length - 1]; if (q) Images.get(zipOf(q), q.img).catch(() => {}); }
  function count() {
    $("count").textContent = `${num(pool.length)} ${pool.length === 1 ? "question matches" : "questions match"}, ${num(bag.length)} left in this shuffle`;
    $("back").disabled = pos < 1;
  }
  function show(q) {
    $("wait").hidden = true;
    $("card").hidden = !q; $("empty").hidden = !!q; $("bar").hidden = !q;
    if (!q) {
      const rest = filters.matching("done").length, all = rest && filters.done === "skip";
      $("emptyName").textContent = all ? "You’ve mastered everything that matches" : filters.done === "only" && rest ? "Nothing here is marked as mastered yet" : "No questions match these filters";
      $("emptyText").textContent = all ? `All ${num(rest)} are marked as mastered. Include them to practice them again, or change the filters.` : filters.done === "only" && rest ? `${num(rest)} questions fit your other filters.` : "Widen the years or difficulty, or remove a topic.";
      $("repeats").hidden = !rest;
      return;
    }
    $("diff").replaceChildren("Difficulty ", el("b", { textContent: q.d }), " of 10",
      el("div", { className: "cells" }, ...Array.from({ length: 10 }, (_, i) => { const s = el("span"); s.style.setProperty("--f", Math.max(0, Math.min(1, q.d - i)) * 100 + "%"); return s; })));
    $("diff").lastChild.setAttribute("aria-hidden", "true");
    $("done").checked = Mastered.has(q);
    $("tags").replaceChildren(...topicTags(q));
    $("answer").hidden = true;
    $("answer").replaceChildren("Answer", el("b", { textContent: q.answer }), ...(examOf(q).solutions ? [link("Worked solutions for this exam", examOf(q).solutions)] : []));
    $("reveal").textContent = "Reveal answer";
    info(); draw(q); count(); preload();
  }
  // Shows what the question is and where it's from, or, if the player wants that hidden, waits for the answer to be revealed.
  // The lines above the question keep their height either way, so revealing doesn't move the question.
  const secret = () => hideInfo && $("answer").hidden;
  const address = () => trail[pos] && !secret() ? trail[pos].id : "tab-practice";
  function info() {
    const q = trail[pos], quiet = secret();
    if (!q) return;
    $("name").textContent = quiet ? "Question" : `${q.set} ${examName(q)}, #${q.n}`;
    $("diff").style.visibility = quiet ? "hidden" : "";
    $("meta").replaceChildren(...(quiet ? ["Details appear with the answer"] : [STYLES[q.style], ...(pdfPage(q) ? [", ", link("open the original exam", pdfPage(q))] : [])]));
    $("tags").hidden = quiet;
    const img = $("paper").querySelector(".pic img"), cover = $("paper").querySelector(".pic span");
    if (img) img.alt = describe(q, quiet);
    if (cover) cover.hidden = !quiet;
    if (Site.view === "practice" && location.hash.slice(1) !== address()) history.replaceState(null, "", "#" + address());
  }
  async function draw(q) {
    const box = $("paper"), here = () => trail[pos] === q;
    box.style.minHeight = Math.min(q.h * .8, 420) + "px";
    box.replaceChildren();
    let shown;
    try { shown = await picture(q, true); } catch { shown = missing(q, () => draw(q)); }
    if (here()) { box.replaceChildren(shown); info(); }
  }
  function reveal() {
    const a = $("answer"); a.hidden = !a.hidden;
    $("reveal").textContent = a.hidden ? "Reveal answer" : "Hide answer";
    if (hideInfo) info();
  }
  function open(id) {
    const q = data.byId.get(id);
    if (!q) return false;
    if (trail[pos] !== q) { trail = trail.slice(0, pos + 1); trail.push(q); pos++; bag = bag.filter(x => x !== q); show(q); }
    if (Site.view !== "practice") go("practice", address());
    return true;
  }

  function start() {
    filters = Filters($("filters"), "chem-practice", changed);
    $("next").onclick = next; $("back").onclick = back; $("reveal").onclick = reveal;
    $("reset2").onclick = filters.reset;
    $("repeats").onclick = () => filters.done = "all";
    $("hide").checked = hideInfo;
    $("hide").onchange = e => { hideInfo = e.target.checked; store.set("chem-hide-tags", hideInfo); info(); };
    $("done").onchange = e => Mastered.set([trail[pos]], e.target.checked);
    addEventListener("keydown", e => {
      if (Site.view !== "practice" || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("button,input,a")) return;
      if (e.key === "ArrowRight" || e.key === "n") next();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === "m") $("done").click();
      else if (e.key === " " || e.key === "a") { e.preventDefault(); reveal(); }
    });
    Mastered.onChange(marksChanged); Site.library?.onChange(marksChanged);
    pool = filters.matching(); filters.draw(); refill();
  }
  return { start, open, next, get current() { return trail[pos]; }, get address() { return address(); } };
})();
