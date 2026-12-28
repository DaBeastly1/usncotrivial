// Something this person keeps, as short texts by key: in this browser at once, and in the person's own private part of
// the site's database when it is available, so it is the same on every device they sign in on. An empty text means removed.
// key: name in localStorage; name: the document, data/users/<id>/<name>; field: the field of it that holds the texts.
function Synced(key, name, field) {
  const texts = new Map(), dirty = new Set(), heard = [];   // dirty: changed here and not saved to the account yet
  let owner = null, doc = null, exists = false, ready = false, busy = false, timer = 0, state = "device";
  const tell = () => heard.forEach(f => f());
  const keep = () => { try { localStorage.setItem(key, JSON.stringify({ owner, dirty: [...dirty], [field]: Object.fromEntries(texts) })); } catch {} };
  try {
    const s = JSON.parse(localStorage.getItem(key)) || {};
    owner = s.owner || null;
    for (const [k, v] of Object.entries(s[field] || {})) texts.set(k, String(v));
    for (const k of s.dirty || []) dirty.add(k);
  } catch {}

  function later(ms = 700) { clearTimeout(timer); timer = setTimeout(push, ms); }
  async function push() {
    if (!ready || busy || !dirty.size) return;
    busy = true;
    const sent = Object.fromEntries([...dirty].map(k => [k, texts.get(k) || ""]));
    let wait = 700;
    try {
      if (exists) await doc.update({ [field]: sent }); else { await doc.set({ [field]: sent }); exists = true; }
      for (const k in sent) if ((texts.get(k) || "") === sent[k]) dirty.delete(k);
      keep();
    } catch (e) {
      if (["unavailable", "resource_exhausted"].includes(e?.code)) wait = 8000;
      else { ready = false; state = "device"; tell(); }
    }
    busy = false;
    if (ready && dirty.size) later(wait);
  }
  return {
    get: k => texts.get(k) || "",
    entries: () => [...texts].filter(([, v]) => v),
    put(changes) {   // { key: text, … }
      for (const k in changes) { texts.set(k, changes[k]); dirty.add(k); }
      keep(); tell(); later();
    },
    onChange(f) { heard.push(f); },
    get state() { return state; },   // "account" or "device": where changes are being saved
    async connect() {
      const [db, user] = await Promise.all([window.claude?.use?.("db"), window.claude?.use?.("user")]);
      const id = await user?.id();
      if (!db || !id) return;
      if (owner && owner !== id) { texts.clear(); dirty.clear(); }   // someone else was signed in on this browser
      owner = id;
      doc = db.doc(`data/users/${id}/${name}`);
      doc.onSnapshot(snap => {
        if (snap.metadata.fromCache) return;
        const saved = snap.exists && snap.data()[field] || {};
        exists = snap.exists; ready = true; state = "account";
        for (const k in saved) if (!dirty.has(k)) texts.set(k, String(saved[k]));
        for (const [k, v] of texts) if (!(k in saved) && v) dirty.add(k);
        keep(); tell();
        if (dirty.size) later();
      }, () => { ready = false; state = "device"; tell(); });
    }
  };
}
