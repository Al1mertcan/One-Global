// Hemcan — Sesli kitap: LibriVox (kamu malı) kataloğuna küçük bir vekil.
// Tarayıcı doğrudan librivox.org'a gitmesin (CORS/önbellek) diye araya girer. Kullanıcıya dair HİÇBİR veri taşımaz/saklamaz.
//   /api/audiobook?ids=56,94,71   -> kitap künyeleri (başlık, yazar, dil, süre)
//   /api/audiobook?id=56          -> bölüm listesi (ses dosyası adresleri archive.org'da)
//   /api/audiobook?q=alice        -> başlığa göre arama
const API = 'https://librivox.org/api/feed/';
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' };

const reply = (code, obj, cache) => ({ statusCode: code, headers: Object.assign({}, HEAD, cache ? { 'cache-control': cache } : {}), body: JSON.stringify(obj) });

async function getJson(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Hemcan-app (audiobook proxy)' } });
    if (!r.ok) return null;
    const txt = await r.text();
    try { return JSON.parse(txt); } catch (e) { return null; }
  } catch (e) { return null; } finally { clearTimeout(timer); }
}

function book(b) {
  const a = (b.authors && b.authors[0]) || {};
  return {
    id: Number(b.id),
    title: String(b.title || '').slice(0, 160),
    author: [a.first_name, a.last_name].filter(Boolean).join(' ').slice(0, 80),
    language: String(b.language || '').slice(0, 30),
    secs: Number(b.totaltimesecs) || 0,
    sections: Number(b.num_sections) || 0,
    page: /^https:\/\/librivox\.org\//.test(b.url_librivox || '') ? b.url_librivox : 'https://librivox.org/'
  };
}
const num = (v) => /^\d{1,7}$/.test(String(v || '')) ? String(v) : null;

exports.handler = async (event) => {
  if (event.httpMethod && event.httpMethod !== 'GET') return reply(405, { error: 'method' });
  const q = event.queryStringParameters || {};
  try {
    if (q.ids) {
      const ids = String(q.ids).split(',').map(num).filter(Boolean).slice(0, 40);
      const out = (await Promise.all(ids.map(async (id) => {
        const j = await getJson(API + 'audiobooks?format=json&extended=0&id=' + id);
        return j && j.books && j.books[0] ? book(j.books[0]) : null;
      }))).filter(Boolean);
      return reply(200, { books: out });
    }
    if (q.id) {
      const id = num(q.id); if (!id) return reply(400, { error: 'id' });
      const [meta, tr] = await Promise.all([getJson(API + 'audiobooks?format=json&id=' + id), getJson(API + 'audiotracks?format=json&project_id=' + id)]);
      const tracks = ((tr && tr.sections) || []).map((s) => ({
        n: Number(s.section_number) || 0,
        title: String(s.title || '').slice(0, 140),
        url: String(s.listen_url || ''),
        secs: Number(s.playtime) || 0
      })).filter((s) => /^https?:\/\/(www\.)?archive\.org\//.test(s.url)).sort((a, b) => a.n - b.n);
      if (!tracks.length) return reply(404, { error: 'notfound' }, 'no-store');
      return reply(200, { book: meta && meta.books && meta.books[0] ? book(meta.books[0]) : { id: Number(id) }, tracks }, 'public, max-age=86400');
    }
    if (q.q) {
      const text = String(q.q).trim().slice(0, 60);
      if (text.length < 2) return reply(200, { books: [] });
      const j = await getJson(API + 'audiobooks?format=json&extended=0&limit=20&title=%5E' + encodeURIComponent(text));
      const k = await getJson(API + 'audiobooks?format=json&extended=0&limit=20&author=' + encodeURIComponent(text));
      const seen = {}, books = [];
      [j, k].forEach((x) => ((x && x.books) || []).forEach((b) => { if (!seen[b.id]) { seen[b.id] = 1; books.push(book(b)); } }));
      return reply(200, { books: books.slice(0, 30) });
    }
    return reply(400, { error: 'params' });
  } catch (e) {
    return reply(502, { error: 'upstream' }, 'no-store');
  }
};
