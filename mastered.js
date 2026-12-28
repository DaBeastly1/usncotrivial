// Which questions this person has marked as mastered.
// Kept per exam as a string of 0s and 1s, one per question: { exams: { "local-2019": "0110…" } }.
const Mastered = (() => {
  const saved = Synced("chem-mastered", "mastered", "exams");
  const read = new Map();   // exam key -> the text last read and its Set of question numbers
  const cut = id => { const i = id.lastIndexOf("-"); return [id.slice(0, i), +id.slice(i + 1)]; };
  const encode = s => Array.from({ length: Math.max(0, ...s) }, (_, i) => s.has(i + 1) ? "1" : "0").join("");
  function marks(k) {
    const text = saved.get(k);
    if (read.get(k)?.text !== text) read.set(k, { text, set: new Set([...text].flatMap((c, i) => c === "1" ? [i + 1] : [])) });
    return read.get(k).set;
  }
  return {
    has(q) { const [k, n] = cut(q.id); return marks(k).has(n); },
    get any() { return saved.entries().some(([, text]) => text.includes("1")); },
    count(list) { return list.reduce((n, q) => n + this.has(q), 0); },
    // Marks or unmarks questions; returns the ones that changed, so the caller can offer Undo.
    set(list, on) {
      const changed = list.filter(q => this.has(q) !== on), exams = {};
      for (const q of changed) {
        const [k, n] = cut(q.id);
        exams[k] ||= new Set(marks(k));
        exams[k][on ? "add" : "delete"](n);
      }
      for (const k in exams) exams[k] = encode(exams[k]);
      if (changed.length) saved.put(exams);
      return changed;
    },
    onChange: saved.onChange,
    get state() { return saved.state; },
    connect: saved.connect
  };
})();
