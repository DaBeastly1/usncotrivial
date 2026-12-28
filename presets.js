// Filter presets the person has named, shared by Practice and the random test: { items: { id: '{"name", "at", "filters"}' } }.
const Presets = (() => {
  const saved = Synced("chem-presets", "presets", "items");
  const LONGEST = 40;
  const read = ([id, text]) => { try { const p = JSON.parse(text); return p.name && p.filters ? [{ id, ...p }] : []; } catch { return []; } };
  const write = ({ id, ...p }) => saved.put({ [id]: JSON.stringify(p) });
  return {
    LONGEST,
    list: () => saved.entries().flatMap(read).sort((a, b) => a.at - b.at),
    named(name) { return this.list().find(p => p.name.toLowerCase() === name.toLowerCase()); },
    add(name, filters) { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); write({ id, name, at: Date.now(), filters }); return id; },
    write,                                       // saves a changed preset, or puts back a removed one
    remove: id => saved.put({ [id]: "" }),
    onChange: saved.onChange,
    connect: saved.connect
  };
})();
