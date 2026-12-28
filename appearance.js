// Appearance: light or dark, and a color preset. Runs in the page's head so the first paint is already right.
// The choice stays in this browser, since a phone and a laptop may want different ones.
const Appearance = (() => {
  const KEY = "chem-appearance", root = document.documentElement;
  const MODES = [["auto", "Match my device"], ["light", "Light"], ["dark", "Dark"]];
  const SCHEMES = [["green", "Gray and green"], ["blue", "Gray and blue"], ["plum", "Gray and plum"], ["paper", "Warm paper"], ["contrast", "High contrast"]];
  let look = { mode: "auto", scheme: "green" };
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) || {};
    if (MODES.some(m => m[0] === s.mode)) look.mode = s.mode;
    if (SCHEMES.some(m => m[0] === s.scheme)) look.scheme = s.scheme;
  } catch {}

  const device = matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    // data-theme is set by the page around this one when the reader picks a theme there.
    const shade = look.mode !== "auto" ? look.mode : root.dataset.theme || (device.matches ? "dark" : "light");
    if (root.dataset.shade !== shade) root.dataset.shade = shade;
    root.dataset.scheme = look.scheme;
  }
  apply();
  device.addEventListener("change", apply);
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  function start() {
    const { $, el, segmented } = Site;
    const set = (k, v) => { look[k] = v; try { localStorage.setItem(KEY, JSON.stringify(look)); } catch {} apply(); draw(); };
    const drawMode = segmented($("mode"), MODES, () => look.mode, v => set("mode", v));
    const cards = SCHEMES.map(([id, name]) => {
      const b = el("button", { onclick: () => set("scheme", id) },
        el("span", { className: "sample" }, el("b", { textContent: "Cu" }), el("i"), el("u")), name);
      b.dataset.scheme = id;
      return b;
    });
    $("schemes").replaceChildren(...cards);
    const draw = () => { drawMode(); cards.forEach(b => b.setAttribute("aria-pressed", b.dataset.scheme === look.scheme)); };
    draw();
  }
  return { start };
})();
