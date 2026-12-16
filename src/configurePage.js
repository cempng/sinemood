/**
 * Ayar sayfası. Veriler /api/* uç noktalarından okunur ve yazılır (yalnızca bu bilgisayardan).
 * Not: Bu dosya String.raw ile yazıldı; içinde ters tırnak ve dolar-süslü parantez kullanma.
 */
const PAGE = String.raw`<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sinemood</title>
<style>
  :root { --bg:#0f0d1a; --card:#1a1729; --line:#2e2a45; --text:#ece9f7; --muted:#9a94b8; --accent:#8a5cf6; --ok:#34d399; --err:#f87171; --warn:#fbbf24; }
  * { box-sizing:border-box; }
  body { margin:0; font:15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background:var(--bg); color:var(--text); }
  main { max-width:720px; margin:0 auto; padding:32px 20px 120px; }
  header { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:6px; }
  h1 { margin:0; font-size:28px; flex:1; }
  .lead { color:var(--muted); margin:0 0 20px; }
  .ver { color:var(--muted); font-size:13px; }
  section { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:20px; margin-bottom:16px; }
  h2 { font-size:16px; margin:0 0 4px; }
  h3 { font-size:14px; margin:14px 0 4px; color:var(--muted); font-weight:600; }
  .hint { color:var(--muted); font-size:13px; margin:0 0 12px; }
  a { color:#b9a0ff; }
  input[type=text], input[type=email], input[type=password], input[type=search], select {
    width:100%; padding:10px 12px; border-radius:8px; border:1px solid var(--line); background:#120f1f; color:var(--text); font:inherit; }
  select.small { width:auto; padding:6px 10px; }
  .row { display:flex; gap:8px; margin-top:8px; align-items:center; }
  .row > * { flex:1; }
  .row > .shrink { flex:0 0 auto; }
  button { padding:10px 14px; border:0; border-radius:8px; background:#2e2a45; color:var(--text); font:inherit; cursor:pointer; }
  button.primary { background:var(--accent); font-weight:600; }
  button.link { background:none; color:#b9a0ff; padding:0; text-decoration:underline; }
  button:disabled { opacity:.5; cursor:default; }
  .check { display:flex; gap:10px; align-items:flex-start; padding:6px 0; cursor:pointer; }
  .check input { margin-top:4px; }
  .check small { display:block; color:var(--muted); }
  .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:0 16px; }
  @media (max-width:600px) { .grid2 { grid-template-columns:1fr; } }
  .status { font-size:13px; margin-top:8px; min-height:1.2em; }
  .ok { color:var(--ok); } .err { color:var(--err); } .warn { color:var(--warn); }
  code { background:#120f1f; padding:2px 6px; border-radius:4px; word-break:break-all; }
  .code-big { font-size:28px; letter-spacing:4px; font-weight:700; padding:8px 14px; display:inline-block; }
  details { margin-top:10px; color:var(--muted); font-size:13px; }
  .results { display:grid; grid-template-columns:repeat(auto-fill, minmax(120px,1fr)); gap:10px; margin-top:10px; }
  .res { background:#120f1f; border-radius:8px; overflow:hidden; font-size:12px; display:flex; flex-direction:column; }
  .res img, .res .noimg { width:100%; aspect-ratio:2/3; object-fit:cover; background:#241f38; }
  .res .t { padding:6px; flex:1; }
  .res .b { display:flex; }
  .res .b button { flex:1; border-radius:0; padding:6px; font-size:16px; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; min-height:24px; }
  .chip { background:#2e2a45; border-radius:999px; padding:3px 4px 3px 10px; font-size:13px; display:inline-flex; align-items:center; gap:4px; }
  .chip button { padding:0 6px; background:none; color:var(--muted); }
  .prov { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px,1fr)); gap:6px; margin-top:8px; }
  .prov label { display:flex; align-items:center; gap:8px; font-size:13px; padding:4px; cursor:pointer; }
  .prov img { width:28px; height:28px; border-radius:6px; }
  .banner { background:#3b2f0b; border:1px solid #7a5b10; color:#fde68a; border-radius:10px; padding:10px 14px; margin-bottom:16px; display:none; }
  .savebar { position:fixed; left:0; right:0; bottom:0; background:rgba(15,13,26,.95); border-top:1px solid var(--line); padding:12px 20px; }
  .savebar .inner { max-width:720px; margin:0 auto; display:flex; gap:10px; align-items:center; }
  .savebar .msg { flex:1; font-size:13px; color:var(--muted); }
  #install { display:none; }
  .badge { font-size:12px; padding:2px 8px; border-radius:999px; background:#123524; color:var(--ok); }
</style>
</head>
<body>
<main>
  <header>
    <h1>Sinemood</h1>
    <select id="lang" class="small" title="Dil / Language">
      <option value="tr-TR">Türkçe</option>
      <option value="en-US">English</option>
    </select>
  </header>
  <p class="lead"><span data-i18n="lead"></span> <span class="ver" id="ver"></span></p>
  <div class="banner" id="update"></div>
  <div class="banner warn" id="reinstall" style="display:none"><span id="reinstallText"></span> <a id="reinstallBtn"><button type="button" class="primary" id="reinstallBtnText"></button></a></div>

  <section>
    <h2 data-i18n="tmdbTitle"></h2>
    <p class="hint" id="tmdbHint"><span data-i18n="tmdbHint"></span> <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">themoviedb.org → Settings → API</a></p>
    <input type="text" id="tmdbKey" autocomplete="off" spellcheck="false" data-i18n-ph="tmdbPh">
    <div class="row"><button type="button" class="shrink" id="checkTmdb" data-i18n="verify"></button><span></span></div>
    <div class="status" id="tmdbStatus"></div>
  </section>

  <section>
    <h2><span data-i18n="stremioTitle"></span> <span class="badge" id="stremioBadge" style="display:none" data-i18n="connected"></span></h2>
    <p class="hint" data-i18n="stremioHint"></p>
    <div class="row">
      <input type="email" id="email" autocomplete="username" data-i18n-ph="emailPh">
      <input type="password" id="password" autocomplete="current-password" data-i18n-ph="passPh">
    </div>
    <div class="row"><button type="button" class="shrink" id="login" data-i18n="login"></button><button type="button" class="shrink link" id="logout" data-i18n="disconnect"></button><span></span></div>
    <div class="status" id="loginStatus"></div>
    <details>
      <summary data-i18n="pasteKey"></summary>
      <p><span data-i18n="pasteKeyHint"></span><br><code>JSON.parse(localStorage.getItem("profile")).auth.key</code></p>
      <input type="text" id="authKey" autocomplete="off" spellcheck="false" placeholder="authKey">
    </details>
  </section>

  <section>
    <h2><span data-i18n="traktTitle"></span> <span class="badge" id="traktBadge" style="display:none" data-i18n="connected"></span></h2>
    <p class="hint" data-i18n="traktHint"></p>
    <div id="traktSetup">
      <details>
        <summary data-i18n="traktHow"></summary>
        <ol>
          <li><span data-i18n="traktStep1"></span> <a href="https://trakt.tv/oauth/applications/new" target="_blank" rel="noopener">trakt.tv/oauth/applications/new</a></li>
          <li><span data-i18n="traktStep2"></span> <code>urn:ietf:wg:oauth:2.0:oob</code></li>
          <li data-i18n="traktStep3"></li>
        </ol>
      </details>
      <div class="row">
        <input type="text" id="traktId" autocomplete="off" spellcheck="false" placeholder="Client ID">
        <input type="password" id="traktSecret" autocomplete="off" placeholder="Client Secret (isteğe bağlı / optional)">
      </div>
      <div class="row"><button type="button" class="shrink" id="traktConnect" data-i18n="traktConnect"></button><span></span></div>
    </div>
    <div id="traktCode" style="display:none">
      <p data-i18n="traktEnterCode"></p>
      <p><a id="traktUrl" target="_blank" rel="noopener"></a> → <code class="code-big" id="traktUserCode"></code></p>
    </div>
    <div class="row" id="traktDone" style="display:none"><button type="button" class="shrink link" id="traktDisconnect" data-i18n="disconnect"></button><span></span></div>
    <div class="status" id="traktStatus"></div>
  </section>

  <section>
    <h2 data-i18n="tasteTitle"></h2>
    <p class="hint" data-i18n="tasteHint"></p>
    <input type="search" id="search" data-i18n-ph="searchPh">
    <div class="results" id="results"></div>
    <h3 data-i18n="liked"></h3><div class="chips" id="likes"></div>
    <h3 data-i18n="disliked"></h3><div class="chips" id="dislikes"></div>
  </section>

  <section>
    <h2 data-i18n="catTitle"></h2>
    <h3 data-i18n="grpPersonal"></h3>
    <div class="grid2" id="catPersonal"></div>
    <h3 data-i18n="grpGeneral"></h3>
    <div class="grid2" id="catGeneral"></div>
    <h3 data-i18n="grpRegional"></h3>
    <div class="grid2" id="catRegional"></div>
    <h3 data-i18n="grpProviders"></h3>
    <div class="row">
      <select id="region" class="small shrink">
        <option value="TR">Türkiye</option><option value="US">USA</option><option value="GB">UK</option>
        <option value="DE">Deutschland</option><option value="NL">Nederland</option><option value="FR">France</option>
        <option value="AZ">Azərbaycan</option><option value="CA">Canada</option>
      </select>
      <button type="button" class="shrink" id="loadProviders" data-i18n="loadProviders"></button><span></span>
    </div>
    <div class="prov" id="providers"></div>
  </section>

  <section id="install">
    <h2 data-i18n="installTitle"></h2>
    <p class="hint" data-i18n="installHint"></p>
    <div class="row">
      <a id="installBtn" class="shrink"><button type="button" class="primary" data-i18n="install"></button></a>
      <button type="button" class="shrink" id="copy" data-i18n="copy"></button><span></span>
    </div>
    <p class="hint" style="margin-top:10px"><code id="url"></code></p>
    <p class="hint"><a href="/debug/profile.json" target="_blank" data-i18n="debug"></a></p>
  </section>
</main>

<div class="savebar"><div class="inner">
  <span class="msg" id="saveMsg"></span>
  <button type="button" class="primary" id="save" data-i18n="save"></button>
</div></div>

<script>
var T = {
  tr: {
    lead: 'IMDb Top 250, trendler, platformlar ve izleme alışkanlığına göre kişisel öneriler. Yayınlar mevcut Real-Debrid eklentinden gelmeye devam eder.',
    version: 'Sürüm', update: 'Yeni sürüm var: ', download: 'İndir',
    tmdbTitle: '1. TMDB API anahtarı', tmdbHint: 'Ücretsiz:', tmdbPh: 'TMDB API Key veya Read Access Token', verify: 'Doğrula',
    serverKey: 'Bu bilgisayarda .env içinde bir anahtar tanımlı; boş bırakabilirsin.',
    keyOk: 'Anahtar geçerli ✓', keyBad: 'Geçersiz: ', enterKey: 'Önce anahtarı gir.',
    stremioTitle: '2. Stremio hesabı', connected: 'Bağlı ✓', disconnect: 'Bağlantıyı kes',
    stremioHint: 'İzleme geçmişin, yarım kalanlar ve yeni bölümler için. Şifren saklanmaz; sadece oturum anahtarı bu bilgisayarda tutulur.',
    emailPh: 'Stremio e-posta', passPh: 'Şifre', login: 'Giriş yap', loginOk: 'Bağlandı ✓', needEmail: 'E-posta ve şifre gir.',
    pasteKey: 'Ya da oturum anahtarını elle yapıştır', pasteKeyHint: 'web.stremio.com\'da giriş yapıp tarayıcı konsolunda çalıştır:',
    traktTitle: '3. Trakt (isteğe bağlı)',
    traktHint: 'Trakt kullanıyorsan verdiğin puanlar (1-10), izlediklerin ve izleme listen önerilere katılır. Beğenmediklerin (düşük puan) benzerlerini aşağı iter.',
    traktHow: 'Client ID / Secret nasıl alınır?', traktStep1: 'Trakt\'a giriş yap ve yeni uygulama oluştur:',
    traktStep2: 'Ad: Sinemood, Redirect URI:', traktStep3: 'Kaydet; çıkan Client ID\'yi buraya yapıştır. Secret verilmediyse (yeni uygulamalar) o alanı boş bırak.',
    traktConnect: 'Trakt\'a bağlan', traktEnterCode: 'Bu adresi aç ve kodu gir (bu sayfa kendiliğinden devam eder):',
    traktOk: 'Trakt bağlandı ✓', traktWait: 'Kod bekleniyor…',
    tasteTitle: '4. Zevkin', tasteHint: 'Sevdiğin ve sevmediğin film/dizileri ekle. Geçmişin boşsa bile öneriler buradan başlar. Değişiklikler hemen kaydedilir.',
    searchPh: 'Film veya dizi ara…', liked: '👍 Sevdiklerim', disliked: '👎 Sevmediklerim', none: '—',
    catTitle: '5. Kataloglar', grpPersonal: 'Kişisel (Stremio, Trakt veya beğeni gerekir)', grpGeneral: 'Genel', grpRegional: 'Bölgesel', grpProviders: 'Platformlar',
    loadProviders: 'Platformları göster', needTmdb: 'Önce TMDB anahtarını kaydet.',
    c_rec: ['Sana Özel', 'Tüm geçmişine göre öneriler'],
    c_because: ['Son İzlediklerine Benzer', 'En son izlediğin 3 yapıma göre'],
    c_people: ['Sevdiğin Yönetmen ve Oyunculardan', 'Sık izlediğin kişilerin kaçırdığın işleri'],
    c_continue: ['Yarım Kalanlar / Yeni Bölümler', 'Yarım bıraktığın filmler, yeni bölümü çıkan diziler (Stremio gerekir)'],
    c_tonight: ['Bu Akşam Ne İzlesem?', 'Önerilerinden her gün değişen 12 seçim'],
    c_imdb: ['IMDb Top 250', 'IMDb\'nin kendi puan verisiyle'],
    c_top: ['En Yüksek Puanlılar', 'Çok oy almış en yüksek puanlılar'],
    c_trend: ['Bu Hafta Trend', 'Haftanın en çok konuşulanları'],
    c_popular: ['Popüler', 'Şu an en popüler olanlar'],
    c_new: ['Yeni ve Beğenilen', 'Son 12 ayın en beğenilenleri'],
    c_upcoming: ['Yakında / Yeni Başlayanlar', 'Önümüzdeki 4 ayın filmleri, yeni başlayan diziler'],
    c_turkish: ['Türk Yapımları', 'Türk filmleri ve dizileri'],
    c_korean: ['Kore Yapımları', 'Kore filmleri ve dizileri'],
    c_anime: ['Anime', 'Japon animasyon filmleri ve dizileri'],
    installTitle: 'Stremio\'ya yükle', installHint: 'İlk kurulumda ve katalog seçimini değiştirdiğinde yükle. Beğeniler, hesaplar ve dil dışındaki değişiklikler yeniden yüklemeden uygulanır.',
    install: 'Stremio\'ya yükle', copy: 'Adresi kopyala', copied: 'Kopyalandı ✓',
    debug: 'Önerilerim neye göre? (profil özeti)',
    save: 'Kaydet', saved: 'Kaydedildi ✓', saving: 'Kaydediliyor…', unsaved: 'Kaydedilmemiş değişiklik var',
    reinstall: 'Kaydedildi ✓ Katalogları veya dili değiştirdin: Stremio\'ya tekrar yükle.',
    needsReinstall: 'Stremio\'daki katalog adları ve listesi eski ayarlarına göre. Değişikliklerin görünmesi için eklentiyi tekrar yükle (eskisinin yerine geçer).', reinstallBtn: 'Stremio\'ya tekrar yükle',
  },
  en: {
    lead: 'IMDb Top 250, trending, streaming services and personal recommendations from your watch habits. Streams keep coming from your Real-Debrid addon.',
    version: 'Version', update: 'New version available: ', download: 'Download',
    tmdbTitle: '1. TMDB API key', tmdbHint: 'Free:', tmdbPh: 'TMDB API Key or Read Access Token', verify: 'Verify',
    serverKey: 'A key is set in .env on this computer; you can leave this empty.',
    keyOk: 'Key is valid ✓', keyBad: 'Invalid: ', enterKey: 'Enter the key first.',
    stremioTitle: '2. Stremio account', connected: 'Connected ✓', disconnect: 'Disconnect',
    stremioHint: 'Used for your watch history, unfinished movies and new episodes. Your password is not stored; only the session key stays on this computer.',
    emailPh: 'Stremio email', passPh: 'Password', login: 'Log in', loginOk: 'Connected ✓', needEmail: 'Enter email and password.',
    pasteKey: 'Or paste the session key manually', pasteKeyHint: 'Log in at web.stremio.com and run this in the browser console:',
    traktTitle: '3. Trakt (optional)',
    traktHint: 'If you use Trakt, your ratings (1-10), watched items and watchlist feed the recommendations. Low ratings push similar titles down.',
    traktHow: 'How to get a Client ID / Secret?', traktStep1: 'Log in to Trakt and create a new application:',
    traktStep2: 'Name: Sinemood, Redirect URI:', traktStep3: 'Save, then paste the Client ID here. If no Secret was issued (new apps), leave that field empty.',
    traktConnect: 'Connect Trakt', traktEnterCode: 'Open this address and enter the code (this page continues on its own):',
    traktOk: 'Trakt connected ✓', traktWait: 'Waiting for the code…',
    tasteTitle: '4. Your taste', tasteHint: 'Add movies/series you love or dislike. Recommendations start from here even with an empty history. Changes save instantly.',
    searchPh: 'Search movies or series…', liked: '👍 Liked', disliked: '👎 Disliked', none: '—',
    catTitle: '5. Catalogs', grpPersonal: 'Personal (needs Stremio, Trakt or likes)', grpGeneral: 'General', grpRegional: 'Regional', grpProviders: 'Streaming services',
    loadProviders: 'Show services', needTmdb: 'Save your TMDB key first.',
    c_rec: ['For You', 'Recommendations from your whole history'],
    c_because: ['Like What You Just Watched', 'Based on your 3 most recent titles'],
    c_people: ['Directors & Actors You Like', 'Missed work of people you watch often'],
    c_continue: ['Unfinished / New Episodes', 'Movies you left halfway, series with new episodes (needs Stremio)'],
    c_tonight: ['What To Watch Tonight?', '12 picks from your recommendations, new every day'],
    c_imdb: ['IMDb Top 250', 'Using IMDb\'s own rating data'],
    c_top: ['Top Rated', 'Highest rated with many votes'],
    c_trend: ['Trending This Week', 'Most talked about this week'],
    c_popular: ['Popular', 'Most popular right now'],
    c_new: ['New & Acclaimed', 'Best of the last 12 months'],
    c_upcoming: ['Upcoming / New Series', 'Movies in the next 4 months, newly started series'],
    c_turkish: ['Turkish', 'Turkish movies and series'],
    c_korean: ['Korean', 'Korean movies and series'],
    c_anime: ['Anime', 'Japanese animated movies and series'],
    installTitle: 'Install in Stremio', installHint: 'Install the first time and whenever you change catalogs or language. Likes and accounts apply without reinstalling.',
    install: 'Install in Stremio', copy: 'Copy address', copied: 'Copied ✓',
    debug: 'What are my recommendations based on? (profile summary)',
    save: 'Save', saved: 'Saved ✓', saving: 'Saving…', unsaved: 'You have unsaved changes',
    reinstall: 'Saved ✓ You changed catalogs or language: install in Stremio again.',
    needsReinstall: 'Stremio still shows catalog names and list from your old settings. Install the addon again to apply your changes (it replaces the old one).', reinstallBtn: 'Install in Stremio again',
  },
};
var GROUPS = {
  catPersonal: ['rec', 'because', 'people', 'continue', 'tonight'],
  catGeneral: ['imdb', 'top', 'trend', 'popular', 'new', 'upcoming'],
  catRegional: ['turkish', 'korean', 'anime'],
};
var S = null;           // kayıtlı ayarlar
var serverHasKey = false;
var providerList = [];  // gösterilen platformlar
var lastInstalled = ''; // katalog+dil imzası
var $ = function (id) { return document.getElementById(id); };
var L = function () { return T[$('lang').value.indexOf('tr') === 0 ? 'tr' : 'en']; };

function api(path, body) {
  var opt = { headers: { 'x-izleme': '1' } };
  if (body !== undefined) { opt.method = 'POST'; opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  return fetch(path, opt).then(function (r) { return r.json(); });
}
function status(el, cls, msg) { el.className = 'status ' + cls; el.textContent = msg; }
function el(tag, attrs, children) {
  var e = document.createElement(tag);
  for (var k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'onclick') e.onclick = attrs[k]; else e.setAttribute(k, attrs[k]); }
  (children || []).forEach(function (c) { e.appendChild(c); });
  return e;
}

function applyLang() {
  var t = L();
  document.documentElement.lang = t === T.tr ? 'tr' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(function (e) { var v = t[e.getAttribute('data-i18n')]; if (typeof v === 'string') e.textContent = v; });
  document.querySelectorAll('[data-i18n-ph]').forEach(function (e) { e.placeholder = t[e.getAttribute('data-i18n-ph')]; });
  if (serverHasKey) $('tmdbHint').textContent = t.serverKey;
  renderCatalogs();
  renderTaste();
}

function renderCatalogs() {
  var t = L();
  var chosen = S ? S.catalogs : [];
  Object.keys(GROUPS).forEach(function (g) {
    var box = $(g);
    var checked = {};
    box.querySelectorAll('input').forEach(function (i) { checked[i.value] = i.checked; });
    box.innerHTML = '';
    GROUPS[g].forEach(function (key) {
      var input = el('input', { type: 'checkbox', name: 'cat', value: key });
      input.checked = key in checked ? checked[key] : chosen.indexOf(key) >= 0;
      input.onchange = dirty;
      box.appendChild(el('label', { class: 'check' }, [input, el('span', {}, [el('b', { text: t['c_' + key][0] }), el('small', { text: t['c_' + key][1] })])]));
    });
  });
}

function renderProviders() {
  var box = $('providers');
  box.innerHTML = '';
  var chosen = {};
  (S.providers || []).forEach(function (p) { chosen[p.id] = true; });
  var list = providerList.length ? providerList : S.providers;
  list.forEach(function (p) {
    var input = el('input', { type: 'checkbox', value: String(p.id), 'data-name': p.name });
    input.checked = !!chosen[p.id];
    input.onchange = dirty;
    var kids = [input];
    if (p.logo) kids.push(el('img', { src: p.logo, alt: '' }));
    kids.push(el('span', { text: p.name }));
    box.appendChild(el('label', {}, kids));
  });
}

function chip(item, listName) {
  return el('span', { class: 'chip' }, [
    el('span', { text: item.name + (item.type === 'series' ? ' 📺' : '') }),
    el('button', { type: 'button', text: '×', onclick: function () {
      S[listName] = S[listName].filter(function (x) { return x.id !== item.id; });
      renderTaste(); saveTaste();
    } }),
  ]);
}
function renderTaste() {
  if (!S) return;
  ['likes', 'dislikes'].forEach(function (k) {
    var box = $(k); box.innerHTML = '';
    if (!S[k].length) box.appendChild(el('span', { class: 'hint', text: L().none }));
    S[k].forEach(function (it) { box.appendChild(chip(it, k)); });
  });
}
function saveTaste() {
  api('/api/settings', { likes: S.likes, dislikes: S.dislikes }).then(function (r) {
    if (r.ok) $('saveMsg').textContent = L().saved;
  });
}
function rate(r, list) {
  api('/api/resolve', { tmdbId: r.tmdbId, tmdbType: r.tmdbType }).then(function (x) {
    if (!x.imdb) return;
    var item = { id: x.imdb, type: r.type, name: r.name + (r.year ? ' (' + r.year + ')' : '') };
    S.likes = S.likes.filter(function (i) { return i.id !== item.id; });
    S.dislikes = S.dislikes.filter(function (i) { return i.id !== item.id; });
    S[list].push(item);
    renderTaste(); saveTaste();
  });
}

var searchTimer = null;
$('search').oninput = function () {
  clearTimeout(searchTimer);
  var q = this.value.trim();
  searchTimer = setTimeout(function () {
    if (!q) { $('results').innerHTML = ''; return; }
    api('/api/search?q=' + encodeURIComponent(q)).then(function (r) {
      var box = $('results'); box.innerHTML = '';
      (r.results || []).forEach(function (x) {
        var img = x.poster ? el('img', { src: x.poster, alt: '' }) : el('div', { class: 'noimg' });
        box.appendChild(el('div', { class: 'res' }, [
          img,
          el('div', { class: 't', text: x.name + (x.year ? ' (' + x.year + ')' : '') + (x.type === 'series' ? ' 📺' : '') }),
          el('div', { class: 'b' }, [
            el('button', { type: 'button', text: '👍', onclick: function () { rate(x, 'likes'); } }),
            el('button', { type: 'button', text: '👎', onclick: function () { rate(x, 'dislikes'); } }),
          ]),
        ]));
      });
    });
  }, 350);
};

function collect() {
  var cats = [];
  document.querySelectorAll('input[name=cat]:checked').forEach(function (c) { cats.push(c.value); });
  var provs = [];
  $('providers').querySelectorAll('input:checked').forEach(function (c) { provs.push({ id: Number(c.value), name: c.getAttribute('data-name') }); });
  return {
    lang: $('lang').value,
    region: $('region').value,
    tmdbKey: $('tmdbKey').value.trim(),
    authKey: $('authKey').value.trim(),
    catalogs: cats,
    providers: provs,
  };
}
function signature(s) { return JSON.stringify([s.lang, s.catalogs, s.providers, !!s.authKey]); }
function dirty() { $('saveMsg').textContent = L().unsaved; }

function manifestUrl() { return location.origin + '/manifest.json'; }
var needsReinstall = false;
function showReinstall() {
  var b = $('reinstall');
  if (!needsReinstall) { b.style.display = 'none'; return; }
  $('reinstallText').textContent = L().needsReinstall;
  $('reinstallBtnText').textContent = L().reinstallBtn;
  $('reinstallBtn').href = 'stremio:///addons?addon=' + encodeURIComponent(manifestUrl());
  b.style.display = 'block';
}
function checkReinstall() {
  api('/api/status').then(function (st) { needsReinstall = !!(st && st.needsReinstall); showReinstall(); });
}
setInterval(function () { if (needsReinstall) checkReinstall(); }, 4000);
function showInstall() {
  var m = manifestUrl();
  $('url').textContent = m;
  $('installBtn').href = 'stremio:///addons?addon=' + encodeURIComponent(m);
  $('install').style.display = 'block';
}

$('save').onclick = function () {
  var t = L();
  $('save').disabled = true;
  $('saveMsg').textContent = t.saving;
  var next = collect();
  api('/api/settings', next).then(function (r) {
    $('save').disabled = false;
    if (!r.ok) { $('saveMsg').textContent = r.error || 'Error'; return; }
    S = r.settings;
    var sig = signature(S);
    $('saveMsg').textContent = lastInstalled && sig !== lastInstalled ? t.reinstall : t.saved;
    lastInstalled = sig;
    checkReinstall();
    $('stremioBadge').style.display = S.authKey ? '' : 'none';
    showInstall();
  });
};

$('lang').onchange = function () { applyLang(); showReinstall(); dirty(); };
$('region').onchange = function () { providerList = []; dirty(); };

$('checkTmdb').onclick = function () {
  var key = $('tmdbKey').value.trim();
  if (!key) return status($('tmdbStatus'), 'err', L().enterKey);
  $('checkTmdb').disabled = true;
  api('/api/check-tmdb', { key: key }).then(function (r) {
    $('checkTmdb').disabled = false;
    status($('tmdbStatus'), r.ok ? 'ok' : 'err', r.ok ? L().keyOk : L().keyBad + (r.error || ''));
  });
};

$('login').onclick = function () {
  var email = $('email').value.trim(), password = $('password').value;
  if (!email || !password) return status($('loginStatus'), 'err', L().needEmail);
  $('login').disabled = true;
  api('/api/stremio-login', { email: email, password: password }).then(function (r) {
    $('login').disabled = false;
    $('password').value = '';
    if (r.authKey) { $('authKey').value = r.authKey; status($('loginStatus'), 'ok', L().loginOk); $('save').click(); }
    else status($('loginStatus'), 'err', r.error || 'Error');
  });
};
$('logout').onclick = function () { $('authKey').value = ''; $('save').click(); };

$('loadProviders').onclick = function () {
  api('/api/settings', collect()).then(function (r) {
    if (r.ok) S = r.settings;
    if (!S.tmdbKey && !serverHasKey) return alert(L().needTmdb);
    api('/api/providers?region=' + $('region').value).then(function (x) {
      providerList = x.providers || [];
      renderProviders();
    });
  });
};

var traktTimer = null;
function traktState(connected) {
  $('traktBadge').style.display = connected ? '' : 'none';
  $('traktSetup').style.display = connected ? 'none' : '';
  $('traktDone').style.display = connected ? '' : 'none';
  $('traktCode').style.display = 'none';
}
$('traktConnect').onclick = function () {
  api('/api/trakt/start', { clientId: $('traktId').value, clientSecret: $('traktSecret').value }).then(function (r) {
    if (r.error) return status($('traktStatus'), 'err', r.error);
    $('traktCode').style.display = '';
    $('traktUrl').href = r.verification_url; $('traktUrl').textContent = r.verification_url;
    $('traktUserCode').textContent = r.user_code;
    status($('traktStatus'), 'warn', L().traktWait);
    window.open(r.verification_url, '_blank');
    var interval = (r.interval || 5) * 1000, until = Date.now() + (r.expires_in || 600) * 1000;
    clearInterval(traktTimer);
    traktTimer = setInterval(function () {
      if (Date.now() > until) { clearInterval(traktTimer); return; }
      api('/api/trakt/poll', { device_code: r.device_code }).then(function (p) {
        if (p.state === 'ok') { clearInterval(traktTimer); traktState(true); status($('traktStatus'), 'ok', L().traktOk); }
        else if (p.state === 'error') { clearInterval(traktTimer); status($('traktStatus'), 'err', p.error); }
      });
    }, interval);
  });
};
$('traktDisconnect').onclick = function () { api('/api/trakt/disconnect', {}).then(function () { traktState(false); }); };

$('copy').onclick = function () {
  navigator.clipboard.writeText($('url').textContent).then(function () {
    $('copy').textContent = L().copied;
    setTimeout(function () { $('copy').textContent = L().copy; }, 1500);
  });
};

Promise.all([api('/api/settings'), api('/api/status')]).then(function (res) {
  var r = res[0], st = res[1];
  S = r.settings; serverHasKey = r.serverHasKey;
  $('lang').value = S.lang; $('region').value = S.region;
  $('tmdbKey').value = S.tmdbKey; $('authKey').value = S.authKey;
  if (S.trakt) { $('traktId').value = S.trakt.clientId; $('traktSecret').value = S.trakt.clientSecret || ''; }
  $('stremioBadge').style.display = S.authKey ? '' : 'none';
  traktState(st.trakt.connected);
  $('ver').textContent = '· ' + L().version + ' ' + st.version;
  if (st.update) {
    var b = $('update'); b.style.display = 'block';
    b.textContent = L().update + st.update.version + ' ';
    b.appendChild(el('a', { href: st.update.url, target: '_blank', rel: 'noopener', text: L().download }));
  }
  needsReinstall = !!st.needsReinstall;
  applyLang();
  showReinstall();
  renderProviders();
  if (S.tmdbKey || serverHasKey) { lastInstalled = signature(S); showInstall(); }
});
</script>
</body>
</html>`;

export function configurePage() {
  return PAGE;
}
