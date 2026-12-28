// Loads the question list, starts the tabs, and opens the one the address asks for.
(async () => {
  const { $, data, go } = Site;
  for (const b of $("tabs").children) b.onclick = () => b.dataset.tab === "practice" ? go("practice", Practice.address) : go(b.dataset.tab);
  try {
    const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
    const [cat, rows] = await Promise.all([get("catalog.json"), get("questions.json")]);
    Object.assign(data, { topics: cat.topics, sets: cat.sets, Q: rows, byId: new Map(rows.map(q => [q.id, q])) });
    for (const t of data.topics) for (const [s, n] of Object.entries(t.sub)) { data.subName[s] = n; data.catOf[s] = t.id; }
    const years = rows.map(q => q.year);
    data.Y = { min: Math.min(...years), max: Math.max(...years), step: 1 };
  } catch (e) { $("wait").textContent = "The question list didn’t load. Reload the page to try again."; console.error(e); return; }
  await Site.library?.start();
  Practice.start(); Tests.start(); Checklist.start(); Appearance.start();
  const route = () => {
    const at = location.hash.slice(1);
    if (at === "tab-sheet" && Tests.open) go("sheet");
    else if (["tab-tests", "tab-mastered", "tab-appearance", "tab-exams"].includes(at) && $(at.slice(4))) go(at.slice(4));
    else return Practice.open(at);
    return true;
  };
  addEventListener("hashchange", route);
  if (!route()) go("practice");
  if (!Practice.current) Practice.next();
  Mastered.connect().catch(() => {}); Presets.connect().catch(() => {});
})();
