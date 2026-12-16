const fs = require('fs');
const { MOVIES_JSON, STUDIOS_JSON } = require('../config/paths');

const STUDIOS = JSON.parse(fs.readFileSync(STUDIOS_JSON, 'utf8'))
  .map((item) => String(item.filterStudio || item.id || '').trim())
  .filter(Boolean);

/** Known title.uz (lowercase) → studio slug(s) */
const byTitle = {
  'john wick 4': ['universal'],
  'mission: impossible 7': ['universal'],
  'fast x': ['universal'],
  'the equalizer 3': ['sony'],
  'extraction 2': ['netflix'],
  sicario: ['sony'],
  'indiana jones va taqdir diali': ['disney'],
  uncharted: ['sony'],
  'jungle cruise': ['disney'],
  'jumanji: keyingi daraja': ['sony'],
  'tomb raider': ['mgm', 'warner-bros'],
  'the lost city': ['universal'],
  'muz ii': ['disney'],
  'toy story 4': ['pixar', 'disney'],
  'shrek 2': ['dreamworks'],
  madagaskar: ['dreamworks'],
  'kung fu panda 4': ['dreamworks'],
  coco: ['pixar', 'disney'],
  ruh: ['pixar', 'disney'],
  'ruh 2 - treyler': ['pixar', 'disney'],
  oppenheimer: ['universal'],
  'oppenheimer 2 - teaser': ['universal'],
  "o'rgimchak-odam: uyga yo'l yo'q": ['marvel', 'sony'],
  'guzallik va maxluq': ['disney'],
  dune: ['warner-bros'],
  betmen: ['warner-bros'],
  'top gun: maverick': ['universal'],
  'ajoyib oilaviy': ['pixar', 'disney'],
  'stranger things': ['netflix'],
  'yomon kimyoviy': ['sony'],
  "taxtlar o'yini": ['warner-bros'],
  jodugar: ['netflix'],
  'qora oyna': ['netflix'],
  sherlock: ['warner-bros'],
  godfather: ['universal'],
  'back to the future': ['universal'],
  "e.t. - o'zga sayyoralik": ['universal'],
  terminator: ['mgm'],
  'dirty dancing': ['mgm'],
  'the shawshank redemption': ['warner-bros'],
  titanik: ['20th-fox'],
  notebook: ['warner-bros'],
  'la la land': ['sony'],
  'the fault in our stars': ['20th-fox'],
  'crazy rich asians': ['warner-bros'],
  'pride and prejudice': ['universal'],
  inception: ['warner-bros'],
  'qora ritsar': ['warner-bros'],
  interstellar: ['warner-bros'],
  'a quiet place': ['universal'],
  'the conjuring: iblis menga topildi': ['warner-bros'],
  smile: ['universal'],
  'evil dead rise': ['warner-bros'],
  'get out': ['universal'],
  'qichqiriq 6': ['universal'],
  'qichqiriq 7': ['universal'],
  'multfilim 2025': ['disney'],
  'boevik - teaser': ['marvel'],
  'anime - yangi seriya': ['netflix'],
  'romantika - yangi mavsum': ['20th-fox'],
  'sarguzasht - teaser': ['disney'],
};

const byCategory = {
  animations: ['disney', 'pixar', 'dreamworks'],
  anime: ['netflix', 'sony'],
  actionMovies: ['marvel', 'universal', 'warner-bros', 'sony'],
  adventureMovies: ['disney', 'sony', '20th-fox'],
  horrorMovies: ['warner-bros', 'universal', 'mgm'],
  kinolar: ['warner-bros', 'universal', 'disney', '20th-fox'],
  koreaDrama: ['netflix', 'sony'],
  russianMovies: ['universal', 'mgm'],
  turkishSeries: ['netflix', 'mgm'],
  tvSeries: ['netflix', 'warner-bros', 'sony'],
  romanceMovies: ['20th-fox', 'universal', 'sony'],
  retroMovies: ['universal', 'mgm', 'warner-bros', '20th-fox'],
  uzbekMovies: ['universal', 'sony'],
  worldMovies: ['sony', 'netflix', 'warner-bros'],
  anonslar: ['disney', 'netflix', 'marvel', 'universal'],
};

const movies = JSON.parse(fs.readFileSync(MOVIES_JSON, 'utf8'));
if (!Array.isArray(movies) || !movies.length) {
  throw new Error('movie.json is empty or invalid');
}

let rr = 0;
const counts = Object.fromEntries(STUDIOS.map((s) => [s, 0]));

for (const movie of movies) {
  const title = String(movie.title?.uz || '')
    .trim()
    .toLowerCase();
  let studios = byTitle[title];

  if (!studios || !studios.length) {
    const pool = byCategory[movie.categoryName] || STUDIOS;
    studios = [pool[rr % pool.length]];
    rr += 1;
  }

  studios = [...new Set(studios.filter((s) => STUDIOS.includes(s)))];
  if (!studios.length) {
    studios = [STUDIOS[rr % STUDIOS.length]];
    rr += 1;
  }

  movie.movieStudios = studios;
  for (const studio of studios) counts[studio] += 1;
}

fs.writeFileSync(MOVIES_JSON, `${JSON.stringify(movies, null, 2)}\n`, 'utf8');

console.log(`Assigned movieStudios to ${movies.length} movies`);
console.log('Studio counts:', counts);
