// The filter panel. Practice and the random test builder each have their own, with their own saved choices.
// root: the panel's <section>; key: where the choices are saved; onChange runs after every change.
function Filters(root, key, onChange) {
  const { el, num, span, STYLES, D, data, store, inTopic, topicName, segmented, range, yearBox, within, toast } = Site;
  const SYMBOL = { stoich: "St", lab: "De", states: "Sm", thermo: "Th", kinetics: "Ki", equil: "Eq", redox: "El", atomic: "At", bonding: "Bo", organic: "Or" };
  const SHORT = { stoich: "Stoich", lab: "Descriptive", states: "States", thermo: "Thermo", kinetics: "Kinetics", equil: "Equilibrium", redox: "Electro", atomic: "Atomic", bonding: "Bonding", organic: "Organic" };

  root.insertAdjacentHTML("afterbegin", `
    <button class="fold" aria-expanded="false"><b>Filters</b><span></span></button>
    <div class="panel">
      <div class="head"><h2>Presets</h2><button class="link" data-part="keep">Save these filters</button></div>
      <div class="chips" data-part="presets" role="group" aria-label="Presets"></div>
      <div class="edit" data-part="edit"></div>
      <div class="naming" data-part="naming" hidden><input type="text" autocomplete="off" enterkeyhint="done" maxlength="${Presets.LONGEST}" aria-label="Name of the preset" placeholder="Name this preset"><button class="main"></button><button>Cancel</button></div>
      <div class="head topics"><h2>Topics</h2><button class="link" data-part="reset">Reset all</button></div>
      <div class="tiles" role="group" aria-label="General topics"></div>
      <div data-part="subs"></div>
      <div data-part="match" class="seg" role="group" aria-label="How topics combine"></div>
      <h2>Difficulty <output></output></h2>
      <div class="range" data-part="d"></div>
      <p class="ends"><span>1, easiest Local</span><span>10, hardest IChO</span></p>
      <h2><label for="${key}-year">Year</label> <input id="${key}-year" class="year" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-describedby="${key}-hint"></h2>
      <div class="range" data-part="y"></div>
      <p class="hint" id="${key}-hint" role="status"></p>
      <h2>Mastered questions</h2>
      <div class="seg" data-part="done" role="group" aria-label="Mastered questions"></div>
      <h2>Competition</h2>
      <div class="chips" data-part="sets"></div>
      <h2>Style</h2>
      <div class="chips" data-part="styles"></div>
    </div>`);
  const fold = root.querySelector(".fold"), panel = root.querySelector(".panel"), part = name => panel.querySelector(`[data-part=${name}]`);
  panel.append(...root.querySelectorAll(":scope > .extra"));   // anything the page adds under the filters

  const fresh = () => ({ topics: {}, all: false, d: [D.min, D.max], y: [data.Y.min, data.Y.max], sets: [], styles: [], done: "skip" });
  // Saved choices, less anything that isn't in the question list any more.
  function clean(saved) {
    const f = fresh();
    for (const [c, subs] of Object.entries(saved.topics || {})) if (data.topics.some(t => t.id === c)) f.topics[c] = subs.filter(x => data.catOf[x] === c);
    f.all = !!saved.all; f.d = within(saved.d, D); f.y = within(saved.y, data.Y);
    f.sets = (saved.sets || []).filter(x => data.sets[x]);
    f.styles = (saved.styles || []).filter(x => STYLES[x]);
    if (["skip", "all", "only"].includes(saved.done)) f.done = saved.done;
    return f;
  }
  let F = clean(store.get(key) || {});

  /* which questions match */
  const inPick = (q, c) => F.topics[c].length ? F.topics[c].some(s => q.topics.includes(s)) : inTopic(q, c);
  function topicOK(q) {
    const cs = Object.keys(F.topics);
    if (!cs.length) return true;
    return F.all ? cs.every(c => F.topics[c].length ? F.topics[c].every(s => q.topics.includes(s)) : inTopic(q, c)) : cs.some(c => inPick(q, c));
  }
  const TEST = {
    ready: Site.usable,
    topics: topicOK,
    d: q => q.d >= F.d[0] && q.d <= F.d[1],
    y: q => q.year >= F.y[0] && q.year <= F.y[1],
    sets: q => !F.sets.length || F.sets.includes(q.set),
    styles: q => !F.styles.length || F.styles.includes(q.style),
    done: q => F.done === "all" || !Mastered.any || Mastered.has(q) === (F.done === "only")
  };
  const fits = (q, skip) => Object.entries(TEST).every(([k, ok]) => k === skip || ok(q));
  const matching = skip => data.Q.filter(q => fits(q, skip));

  /* drawing */
  function toggle(list, x) { const i = list.indexOf(x); i < 0 ? list.push(x) : list.splice(i, 1); changed(); }
  function chip(label, count, on, click, disabled) {
    const b = el("button", { onclick: click, disabled: !!disabled }, label, el("i", { textContent: num(count) }));
    b.setAttribute("aria-pressed", on);
    return b;
  }
  const drawD = range(part("d"), D, ["Lowest difficulty", "Highest difficulty"], () => F.d, () => matching("d"), q => q.d, () => changed());
  const drawY = range(part("y"), data.Y, ["First year", "Last year"], () => F.y, () => matching("y"), q => q.year, () => changed());
  const drawYear = yearBox(panel.querySelector(".year"), panel.querySelector(".hint"), () => F.y, () => changed());
  const drawDone = segmented(part("done"), [["skip", "Leave out"], ["all", "Include"], ["only", "Only these"]], () => F.done, v => { F.done = v; changed(); });
  const onlyButton = part("done").lastChild;
  const drawMatch = segmented(part("match"), [[false, "Any of these"], [true, "All of these"]], () => F.all, v => { F.all = v; changed(); });

  /* presets */
  // The choices in one fixed form, to save and to compare. A full range is left out, so "every year" still means every
  // year once newer exams are added.
  const picks = f => Object.values(f.topics).reduce((n, s) => n + (s.length || 1), 0);
  function plain(f) {
    const full = (r, whole) => r[0] <= whole.min && r[1] >= whole.max ? {} : r;
    return { topics: Object.fromEntries(Object.keys(f.topics).sort().map(c => [c, [...f.topics[c]].sort()])), all: f.all && picks(f) > 1,
      d: full(f.d, D), y: full(f.y, data.Y), sets: [...f.sets].sort(), styles: [...f.styles].sort(), done: f.done };
  }
  const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
  const naming = part("naming"), [nameBox, nameSave, nameCancel] = naming.children;
  let using = null, renaming = null;   // the preset last used here, by id; the one being renamed, or null for a new one
  function suggest() {
    const names = Object.entries(F.topics).map(([c, subs]) => subs.length ? subs.map(s => data.subName[s]).join(", ") : topicName(c)), p = plain(F);
    return [...names, ...(p.d.length ? ["difficulty " + span(F.d)] : []), ...(p.y.length ? [span(F.y)] : [])].join(", ").slice(0, Presets.LONGEST).trim();
  }
  function ask(preset) {
    renaming = preset; naming.hidden = false; nameSave.textContent = preset ? "Rename" : "Save";
    nameBox.value = preset ? preset.name : suggest(); nameBox.focus(); nameBox.select();
  }
  function closeNaming() { naming.hidden = true; part("keep").focus(); }
  function saveName() {
    const name = nameBox.value.trim().replace(/\s+/g, " ");
    if (!name) return nameBox.focus();
    const old = Presets.named(name);
    closeNaming();
    if (renaming) {
      if (old && old.id !== renaming.id) return toast(`You already have a preset called ${old.name}.`);
      return Presets.write({ ...renaming, name });
    }
    if (old) { using = old.id; Presets.write({ ...old, filters: plain(F) }); return toast(`Replaced ${old.name}.`, () => Presets.write(old)); }
    using = Presets.add(name, plain(F)); drawPresets();
    root.querySelector(`[data-key="preset/${using}"]`)?.focus();
    toast(`Saved ${name}. You can use it in Practice and in Random test.`);
  }
  function drawPresets() {
    const list = Presets.list().map(p => ({ ...p, f: clean(p.filters) })), on = list.find(p => p.id === using && same(p.f, F)) || list.find(p => same(p.f, F)), last = !on && list.find(p => p.id === using);
    const bare = ({ f, ...p }) => p, action = (textContent, onclick) => el("button", { className: "link", textContent, onclick });
    if (on) using = on.id;
    part("presets").replaceChildren(...list.map(p => {
      const b = el("button", { textContent: p.name, onclick: () => { using = p.id; F = clean(p.filters); changed(); } });
      b.dataset.key = "preset/" + p.id;
      b.setAttribute("aria-pressed", p === on);
      return b;
    }));
    part("edit").replaceChildren(...(on ? [action("Rename", () => ask(bare(on))), action("Delete", () => { Presets.remove(on.id); toast(`Deleted ${on.name}.`, () => Presets.write(bare(on))); })]
      : last ? [action(`Save changes to ${last.name}`, () => { Presets.write({ ...bare(last), filters: plain(F) }); toast(`Saved the changes to ${last.name}.`, () => Presets.write(bare(last))); })] : []));
    part("edit").hidden = !on && !last;
    part("keep").disabled = !!on;
  }
  part("keep").onclick = () => ask(null);
  nameSave.onclick = saveName; nameCancel.onclick = closeNaming;
  nameBox.onkeydown = e => { if (e.key === "Enter") saveName(); else if (e.key === "Escape") closeNaming(); };
  Presets.onChange(drawPresets);

  function draw() {
    const base = matching("topics"), focus = root.contains(document.activeElement) && document.activeElement.dataset.key;
    panel.querySelector(".tiles").replaceChildren(...data.topics.map(t => {
      const b = el("button", { title: t.name, onclick: () => { t.id in F.topics ? delete F.topics[t.id] : F.topics[t.id] = []; changed(); } },
        el("i", { textContent: num(base.filter(q => inTopic(q, t.id)).length) }), el("b", { textContent: SYMBOL[t.id] || t.name.slice(0, 2) }), el("span", { textContent: SHORT[t.id] || t.name }));
      b.dataset.key = t.id;
      b.setAttribute("aria-pressed", t.id in F.topics);
      b.setAttribute("aria-label", t.name);
      return b;
    }));
    part("subs").replaceChildren(...data.topics.filter(t => t.id in F.topics).map(t => {
      const on = F.topics[t.id];
      const chips = el("div", { className: "chips" },
        chip("Everything", base.filter(q => inTopic(q, t.id)).length, !on.length, () => { F.topics[t.id] = []; changed(); }),
        ...Object.entries(t.sub).map(([s, name]) => chip(name, base.filter(q => q.topics.includes(s)).length, on.includes(s), () => toggle(on, s))));
      [...chips.children].forEach((b, i) => b.dataset.key = t.id + "/" + i);
      return el("div", { className: "sub" }, el("p", { textContent: t.name }), chips);
    }));
    part("match").hidden = picks(F) < 2;
    drawPresets();
    if (focus) root.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus();
    drawMatch(); drawD(); drawY(); drawYear(); drawDone();
    onlyButton.disabled = !Mastered.any;      // nothing to pick from yet
    if (!Mastered.any && F.done === "only") part("done").firstChild.setAttribute("aria-pressed", true), onlyButton.setAttribute("aria-pressed", false);
    panel.querySelector("output").textContent = span(F.d);
    const bySet = matching("sets"), byStyle = matching("styles");
    part("sets").replaceChildren(...Object.keys(data.sets).map(s => chip(s, bySet.filter(q => q.set === s).length, F.sets.includes(s), () => toggle(F.sets, s))));
    part("styles").replaceChildren(...Object.entries(STYLES).map(([s, name]) => chip(name, byStyle.filter(q => q.style === s).length, F.styles.includes(s), () => toggle(F.styles, s), !data.Q.some(q => q.style === s))));
    const names = Object.entries(F.topics).map(([c, subs]) => subs.length ? subs.map(s => data.subName[s]).join(", ") : topicName(c));
    fold.lastChild.textContent = [names.join(", ") || "All topics", "difficulty " + span(F.d), span(F.y)].join(", ");
  }
  function changed() { store.set(key, F); draw(); onChange(); }
  function reset() { F = fresh(); using = null; changed(); }
  fold.onclick = () => fold.setAttribute("aria-expanded", fold.getAttribute("aria-expanded") !== "true");
  part("reset").onclick = reset;

  return {
    fits, matching, draw, reset,
    get done() { return F.done; }, set done(v) { F.done = v; changed(); },
    // The matching questions split by topic, for a test with an even mix: by the chosen topics, or by every topic.
    groups() {
      const pool = matching(), chosen = data.topics.filter(t => t.id in F.topics);
      if (F.all && chosen.length > 1) return [{ name: "", list: pool }];
      return (chosen.length ? chosen.map(t => ({ name: t.name, list: pool.filter(q => inPick(q, t.id)) })) : data.topics.map(t => ({ name: t.name, list: pool.filter(q => q.sec === t.id) })));
    }
  };
}
