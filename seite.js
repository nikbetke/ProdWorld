// Suche, Linkvorschau, Inhaltsverzeichnis. Läuft ohne Server und ohne Internet.
(() => {
  const DB = window.SUCHINDEX, q = document.getElementById('q'), liste = document.getElementById('treffer');
  const norm = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const FUELL = new Set(['nicht', 'der', 'die', 'das', 'ist', 'ein', 'und', 'zu', 'im', 'in', 'mein', 'meine', 'wie', 'ich', 'kein', 'keine']);
  // Alltagswörter und englische Begriffe, die in keinem Artikel so stehen
  const AUCH = { kreischig: 'schrill', kreischt: 'schrill', envelope: 'huellkurve', scheppert: 'zerrt', leise: 'leiser', hoerbar: 'hoerbar', hall: 'reverb' };
  const db = DB.map(d => ({ ...d, nt: norm(d.t), nw: (d.w || []).map(norm), nk: norm(d.k || ''), nv: norm(d.v || '') }));
  let wahl = -1;

  function suche(text) {
    let woerter = norm(text).split(/[^a-z0-9#]+/).filter(Boolean);
    const ohne = woerter.filter(w => !FUELL.has(w));
    if (ohne.length) woerter = ohne;
    const ganz = woerter.join(' ');
    return db.map(d => {
      let p = 0, da = 0;
      for (const w of woerter) {
        const best = Math.max(...[w, AUCH[w]].filter(Boolean).map(x =>
          d.nt.split(' ').some(y => y.startsWith(x)) ? 12 : d.nt.includes(x) ? 8 : d.nw.some(y => y.includes(x)) ? 6 :
          d.nk.includes(x) ? 4 : d.nv.includes(x) ? 1 : 0));
        p += best; if (best) da++;
      }
      if (d.nw.some(x => x.includes(ganz))) p += 10;
      if (d.nt === ganz) p += 30;
      if (!d.u) p = p >= 8 ? p * .6 : 0;
      return { d, p: p * (da / woerter.length) ** 2 };
    }).filter(x => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 8).map(x => x.d);
  }
  function zeige() {
    const text = q.value.trim();
    liste.replaceChildren(); wahl = -1;
    liste.hidden = !text; q.setAttribute('aria-expanded', String(!!text)); q.removeAttribute('aria-activedescendant');
    if (!text) return;
    const hits = suche(text);
    if (!hits.length) {
      const li = document.createElement('li'); li.className = 'leer';
      li.textContent = `Nichts zu „${text}“ gefunden. Versuch ein kürzeres Wort, zum Beispiel „bass“.`; liste.append(li); return;
    }
    hits.forEach((d, i) => {
      const li = document.createElement('li'), innen = document.createElement(d.u ? 'a' : 'div'), sm = document.createElement('small');
      li.id = 'tr' + i; li.setAttribute('role', 'option');
      if (d.u) { innen.href = d.u; innen.tabIndex = -1; }
      innen.append(d.t); sm.textContent = d.u ? d.k : 'Noch nicht geschrieben'; innen.append(sm);
      li.append(innen); li.onmousemove = () => waehle(i); liste.append(li);
    });
    waehle(0);
  }
  function waehle(i) {
    const li = [...liste.querySelectorAll('[role=option]')];
    if (!li.length) return;
    wahl = (i + li.length) % li.length;
    li.forEach((x, n) => x.setAttribute('aria-selected', String(n === wahl)));
    li[wahl].scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', li[wahl].id);
  }
  q.addEventListener('input', zeige);
  q.addEventListener('focus', () => q.value && zeige());
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); waehle(wahl + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter') liste.querySelector('[aria-selected=true] a')?.click();
    else if (e.key === 'Escape') { q.value = ''; zeige(); q.blur(); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.suche')) { liste.hidden = true; q.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', e => {
    if ((e.key === '/' || (e.key === 'k' && e.metaKey)) && document.activeElement !== q) { e.preventDefault(); q.focus(); q.select(); }
  });

  // Kurzantwort zeigen, wenn die Maus auf einem Artikel-Link ruht
  let karte, uhr;
  const weg = () => { clearTimeout(uhr); karte?.remove(); karte = null; };
  if (document.body.classList.contains('artikel')) document.querySelectorAll('a.wiki').forEach(a => {
    const d = DB.find(x => x.u === a.getAttribute('href')); if (!d) return;
    const auf = () => { weg(); uhr = setTimeout(() => {
      karte = document.createElement('div'); karte.id = 'vorschau'; karte.setAttribute('role', 'tooltip');
      const s = document.createElement('strong'); s.textContent = d.t; karte.append(s, d.k); document.body.append(karte);
      const r = a.getBoundingClientRect(), h = karte.offsetHeight, b = karte.offsetWidth;
      karte.style.left = Math.max(12, Math.min(r.left, innerWidth - b - 12)) + scrollX + 'px';
      karte.style.top = (r.bottom + h + 12 > innerHeight ? r.top - h - 8 : r.bottom + 8) + scrollY + 'px';
    }, 280); };
    a.addEventListener('mouseenter', auf); a.addEventListener('focus', auf);
    a.addEventListener('mouseleave', weg); a.addEventListener('blur', weg);
  });

  // Inhaltsverzeichnis: auf schmalen Fenstern zugeklappt, sonst mit Markierung
  const toc = document.querySelector('.toc details');
  if (toc) {
    if (innerWidth <= 1180) toc.open = false;
    const links = [...toc.querySelectorAll('a')], ziele = links.map(a => document.getElementById(a.hash.slice(1)));
    const markiere = () => {
      let n = -1; ziele.forEach((z, i) => { if (z.getBoundingClientRect().top < 140) n = i; });
      links.forEach((a, i) => i === n ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    };
    addEventListener('scroll', markiere, { passive: true }); markiere();
  }
})();
