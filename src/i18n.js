/** Stremio'da görünen metinler. TMDB dil kodundan (tr-TR, en-US) arayüz dili seçilir. */
export const uiLang = (lang) => (String(lang).startsWith('tr') ? 'tr' : 'en');

const STRINGS = {
  tr: {
    addonDescription:
      'IMDb Top 250, en yüksek puanlılar, trendler, platformlar ve Stremio/Trakt geçmişine göre kişisel öneriler.',
    catalogs: {
      rec: { movie: 'Sana Özel Filmler', series: 'Sana Özel Diziler' },
      because: { movie: 'Son İzlediklerine Benzer Filmler', series: 'Son İzlediklerine Benzer Diziler' },
      people: { movie: 'Sevdiğin Yönetmen ve Oyunculardan', series: 'Sevdiğin Oyunculardan Diziler' },
      continue: { movie: 'Yarım Kalan Filmler', series: 'Yeni Bölümü Çıkan Diziler' },
      tonight: { movie: 'Bu Akşam Ne İzlesem? (Film)', series: 'Bu Akşam Ne İzlesem? (Dizi)' },
      imdb: { movie: 'IMDb Top 250 Filmler', series: 'IMDb En İyi Diziler' },
      top: { movie: 'En Yüksek Puanlı Filmler', series: 'En Yüksek Puanlı Diziler' },
      trend: { movie: 'Bu Hafta Trend Filmler', series: 'Bu Hafta Trend Diziler' },
      popular: { movie: 'Popüler Filmler', series: 'Popüler Diziler' },
      new: { movie: 'Yeni ve Beğenilen Filmler', series: 'Yeni ve Beğenilen Diziler' },
      upcoming: { movie: 'Yakında Çıkacak Filmler', series: 'Yeni Başlayan Diziler' },
      turkish: { movie: 'Türk Filmleri', series: 'Türk Dizileri' },
      korean: { movie: 'Kore Filmleri', series: 'Kore Dizileri' },
      anime: { movie: 'Anime Filmleri', series: 'Anime Dizileri' },
    },
    provider: (name, type) => `${name}: Popüler ${type === 'movie' ? 'Filmler' : 'Diziler'}`,
    because: (names) => `💡 ${names.join(', ')} izlediğin için`,
    becauseOne: (name) => `💡 Çünkü ${name} izledin`,
    liked: (names) => `💡 ${names.join(', ')} beğendiğin için`,
    crossType: (genres) => `💡 ${genres} zevkine göre`,
    person: (name, role) => `${role === 'director' ? '🎬' : '🎭'} ${name}`,
    resume: (pct) => `▶️ %${pct} izlendi`,
    newEpisode: (s, e, date) => `🆕 ${s}. sezon ${e}. bölüm yayında (${date})`,
    releases: (date) => `📅 Çıkış: ${date}`,
    rating: (avg, count) => `⭐ ${avg} TMDB (${count} oy)`,
    imdbRating: (r, v) => `⭐ IMDb ${r} (${v} oy)`,
    imdbRank: (n) => `🏆 IMDb #${n}`,
  },
  en: {
    addonDescription:
      'IMDb Top 250, top rated, trending, streaming services and personal recommendations from your Stremio/Trakt history.',
    catalogs: {
      rec: { movie: 'Movies For You', series: 'Series For You' },
      because: { movie: 'Like What You Just Watched (Movies)', series: 'Like What You Just Watched (Series)' },
      people: { movie: 'From Directors & Actors You Like', series: 'Series With Actors You Like' },
      continue: { movie: 'Unfinished Movies', series: 'New Episodes Available' },
      tonight: { movie: 'What To Watch Tonight? (Movie)', series: 'What To Watch Tonight? (Series)' },
      imdb: { movie: 'IMDb Top 250 Movies', series: 'IMDb Top Series' },
      top: { movie: 'Top Rated Movies', series: 'Top Rated Series' },
      trend: { movie: 'Trending Movies This Week', series: 'Trending Series This Week' },
      popular: { movie: 'Popular Movies', series: 'Popular Series' },
      new: { movie: 'New & Acclaimed Movies', series: 'New & Acclaimed Series' },
      upcoming: { movie: 'Upcoming Movies', series: 'New Series' },
      turkish: { movie: 'Turkish Movies', series: 'Turkish Series' },
      korean: { movie: 'Korean Movies', series: 'Korean Series' },
      anime: { movie: 'Anime Movies', series: 'Anime Series' },
    },
    provider: (name, type) => `Popular ${type === 'movie' ? 'Movies' : 'Series'} on ${name}`,
    because: (names) => `💡 Because you watched ${names.join(', ')}`,
    becauseOne: (name) => `💡 Because you watched ${name}`,
    liked: (names) => `💡 Because you liked ${names.join(', ')}`,
    crossType: (genres) => `💡 Matches your taste in ${genres}`,
    person: (name, role) => `${role === 'director' ? '🎬' : '🎭'} ${name}`,
    resume: (pct) => `▶️ ${pct}% watched`,
    newEpisode: (s, e, date) => `🆕 S${s}E${e} is out (${date})`,
    releases: (date) => `📅 Release: ${date}`,
    rating: (avg, count) => `⭐ ${avg} TMDB (${count} votes)`,
    imdbRating: (r, v) => `⭐ IMDb ${r} (${v} votes)`,
    imdbRank: (n) => `🏆 IMDb #${n}`,
  },
};

export const t = (lang) => STRINGS[uiLang(lang)];

export function formatCount(n, lang) {
  return Number(n).toLocaleString(uiLang(lang) === 'tr' ? 'tr-TR' : 'en-US');
}
