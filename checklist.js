// Mastered tab: competitions, then years, then questions, each with a box that marks everything under it.
const Checklist = (() => {
  const { $, el, num, data, examName, examsOf, plural, onShow, toast } = Site;
  let nodes = [];

  // One row of the tree. `kids` builds what is inside, the first time it is opened.
  function branch(name, list, kids, open) {
    const box = el("input", { type: "checkbox" }), count = el("i"), bar = el("span", { className: "bar" }, el("span"));
    const caret = el("button", { className: "caret" }), inside = el("div", { className: "inside" });
    box.setAttribute("aria-label", `Mark all of ${name} as mastered`);
    caret.setAttribute("aria-label", `Show what’s in ${name}`);
    const flip = on => {
      if (on && !inside.children.length) inside.append(...kids());
      inside.hidden = !on; caret.setAttribute("aria-expanded", on);
    };
    caret.onclick = () => flip(inside.hidden);
    box.onchange = () => {
      const on = box.checked, changed = Mastered.set(list, on);
      if (changed.length) toast(`${on ? "Marked" : "Unmarked"} ${plural(changed.length, "question")} in ${name}.`, () => Mastered.set(changed, !on));
    };
    const title = el("button", { className: "title", tabIndex: -1, onclick: () => flip(inside.hidden) }, el("b", { textContent: name }), count, bar);
    nodes.push(() => {
      const n = Mastered.count(list);
      box.checked = n === list.length; box.indeterminate = n > 0 && n < list.length;
      count.textContent = `${num(n)} of ${num(list.length)}`;
      bar.firstChild.style.width = n / list.length * 100 + "%";
    });
    nodes.at(-1)();
    flip(!!open);
    return el("div", { className: "branch" }, el("div", { className: "line" }, caret, box, title), inside);
  }
  function leaf(q) {
    const box = el("input", { type: "checkbox", onchange: () => Mastered.set([q], box.checked) });
    nodes.push(() => box.checked = Mastered.has(q));
    nodes.at(-1)();
    const view = el("button", { className: "link", textContent: "View", onclick: () => Practice.open(q.id) });
    view.setAttribute("aria-label", `View question ${q.n}`);
    return el("div", { className: "leaf" }, el("label", {}, box, el("b", { textContent: q.n }), el("span", { textContent: q.topics.map(t => data.subName[t]).join(", ") })), view);
  }
  function refresh() {
    nodes.forEach(f => f());
    $("total").textContent = `${num(Mastered.count(data.Q))} of ${num(data.Q.length)} questions mastered`;
    $("saved").textContent = Mastered.state === "account" ? "Your marks are saved to your account, so they follow you to your other devices." : "Your marks are saved in this browser.";
  }
  function start() {
    const names = Object.keys(data.sets);
    $("tree").replaceChildren(...names.map(s => {
      const all = data.Q.filter(q => q.set === s);
      return branch(s, all, () => examsOf(s).map(x => {
        const qs = all.filter(q => q.exam === x);
        return branch(examName(qs[0]), qs, () => [el("div", { className: "leaves" }, ...qs.map(leaf))]);
      }), names.length === 1);
    }));
    onShow.mastered = refresh;
    Mastered.onChange(() => { if (Site.view === "mastered") refresh(); });
  }
  return { start };
})();
