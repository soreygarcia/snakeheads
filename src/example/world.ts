import type { Answer, Question } from '../api';
import { foldText } from '../data/project';
import type { Example, Tweet, XUser } from '../data/model';

/**
 * An absurd world to try the app with: weather characters that talk about the
 * climate. Nobody here exists. Every username is longer than the 15 characters X
 * allows, so none can be a real account, and its questions never leave the page.
 */
const DAY = 86_400_000;
type Two = [en: string, es: string];

interface Character {
  username: string;
  face: string;
  name: Two;
  bio: Two;
  place: Two;
  followers: number;
  following: number;
  posts: number;
  perDay: number;
  /** Days since the account was created, and the hour (UTC). */
  age: number;
  hour?: number;
  link?: string;
  verified?: 'blue' | 'business';
  identity?: boolean;
  parody?: boolean;
  private?: boolean;
  /** X says it suspended it when it is updated. */
  gone?: boolean;
  /** Its username until a few days before the example was opened. */
  before?: string;
  plain?: boolean;
}

const POLE: Two = ['North Pole, third door, Lukewarm Planet', 'Polo Norte, tercera puerta, Planeta Tibio'];
const CLOUDS: Two = ['Cloudville, Lukewarm Planet', 'Nublandia, Planeta Tibio'];
const PUDDLE: Two = ['Puddle No. 4, Cloudville', 'Charco n.º 4, Nublandia'];
const FRIDGE: Two = ['Inside the fridge', 'Dentro de la nevera'];

const CAST = {
  penguin: { username: 'pinguino_abanicos', face: '🐧', name: ['Penguin with 4,000 Fans', 'Pingüino con 4.000 Abanicos'], bio: ['Climate influencer 🧊 I cool the Pole with paper fans. Adviser to @nube_con_paraguas, proud wrist of @abanicos_polares_sa. #OneMoreBreeze', 'Influencer del clima 🧊 Enfrío el Polo con abanicos de papel. Asesor de @nube_con_paraguas y muñeca oficial de @abanicos_polares_sa. #UnSoplitoMás'], place: POLE, followers: 48_213, following: 64, posts: 9_120, perDay: 11, age: 3000, link: 'https://breeze.example/fans', verified: 'blue', identity: true },
  cloud: { username: 'nube_con_paraguas', face: '☁️', name: ['Cloud with an Umbrella', 'Nube con Paraguas'], bio: ['I am a cloud and I hate getting wet ☔ Weekly podcast about myself. #OneMoreBreeze', 'Soy una nube y odio mojarme ☔ Pódcast semanal sobre mí misma. #UnSoplitoMás'], place: CLOUDS, followers: 31_870, following: 212, posts: 15_300, perDay: 6, age: 2710, verified: 'blue' },
  bear: { username: 'oso_en_chancletas', face: '🐻‍❄️', name: ['Polar Bear in Flip-Flops', 'Oso Polar en Chancletas'], bio: ['I moved to the beach by mistake 🩴 Reviews of ice cubes, one to five stars.', 'Me mudé a la playa por error 🩴 Reseñas de cubos de hielo, de una a cinco estrellas.'], place: ['A very confusing beach', 'Una playa muy confusa'], followers: 22_640, following: 95, posts: 3_410, perDay: 3, age: 1980 },
  seal: { username: 'foca_con_ventilador', face: '🦭', name: ['Seal with a Fan', 'Foca con Ventilador'], bio: ['Plugged in since 2019 🔌 I applaud every degree that goes down.', 'Enchufada desde 2019 🔌 Aplaudo cada grado que baja.'], place: POLE, followers: 8_930, following: 410, posts: 6_020, perDay: 9, age: 2480 },
  sun: { username: 'sol_con_bloqueador', face: '☀️', name: ['Sun Wearing Sunscreen', 'Sol con Bloqueador'], bio: ['Factor 9,000. It was not me ☀️', 'Factor 9.000. Yo no fui ☀️'], place: ['150 million km away', 'A 150 millones de km'], followers: 912_400, following: 1, posts: 4_600, perDay: 1, age: 4700, verified: 'blue' },
  iceberg: { username: 'iceberg_friolento', face: '🧊', name: ['Iceberg Who Gets Cold', 'Iceberg Friolento'], bio: ['You only see 10% of my sweater 🧶', 'Solo ves el 10 % de mi suéter 🧶'], place: POLE, followers: 640, following: 380, posts: 1_220, perDay: 2, age: 1490 },
  whale: { username: 'ballena_meteorologa', face: '🐋', name: ['Weather Whale', 'Ballena Meteoróloga'], bio: ['Tomorrow: water 🌊 The day after: more water.', 'Mañana: agua 🌊 Pasado mañana: más agua.'], place: ['The whole ocean', 'Todo el océano'], followers: 154_000, following: 380, posts: 21_900, perDay: 7, age: 3920, verified: 'blue' },
  volcano: { username: 'volcan_con_fiebre', face: '🌋', name: ['Volcano with a Fever', 'Volcán con Fiebre'], bio: ['It is just a tickle in my throat 🤒', 'Es solo una cosquillita en la garganta 🤒'], place: ['Under a blanket', 'Debajo de una cobija'], followers: 2_310, following: 120, posts: 760, perDay: 1, age: 1310, gone: true },
  frog: { username: 'rana_pluviometro', face: '🐸', name: ['Rain Gauge Frog', 'Rana Pluviómetro'], bio: ['I measure the rain with my mouth open 🌧️', 'Mido la lluvia con la boca abierta 🌧️'], place: PUDDLE, followers: 730, following: 540, posts: 2_950, perDay: 5, age: 1610 },
  cow: { username: 'vaca_que_contiene', face: '🐄', name: ['Cow Holding It In', 'Vaca que se Aguanta'], bio: ['Holding in my gas since 2014, for the planet 🌍 Send help.', 'Aguantándome los gases desde 2014, por el planeta 🌍 Auxilio.'], place: ['A very tense meadow', 'Un prado muy tenso'], followers: 77_300, following: 48, posts: 812, perDay: 0.4, age: 4200, parody: true },
  cactus: { username: 'cactus_sin_abrazos', face: '🌵', name: ['Cactus Nobody Hugs', 'Cactus sin Abrazos'], bio: ['My profile is private and so is my water 💧', 'Mi perfil es privado y mi agua también 💧'], place: ['A dry corner', 'Un rincón seco'], followers: 214, following: 160, posts: 90, perDay: 0.2, age: 880, private: true },
  rainbow: { username: 'arcoiris_daltonico', face: '🌈', name: ['Color-Blind Rainbow', 'Arcoíris Daltónico'], bio: ['I have seven colors, or so they tell me 🌈', 'Tengo siete colores, o eso me dicen 🌈'], place: CLOUDS, followers: 1_480, following: 620, posts: 2_210, perDay: 2, age: 1220 },
  thunder: { username: 'trueno_que_susurra', face: '⚡', name: ['Whispering Thunder', 'Trueno que Susurra'], bio: ['boom (sorry) ⚡', 'bum (perdón) ⚡'], place: CLOUDS, followers: 950, following: 700, posts: 410, perDay: 0.5, age: 1120 },
  puffer: { username: 'pez_globo_calentado', face: '🐡', name: ['Warming Pufferfish', 'Pez Globo Calentado'], bio: ['They said "global warming" and I took it personally 🐡', 'Dijeron «calentamiento globo» y me lo tomé personal 🐡'], place: ['The warm side of the reef', 'El lado tibio del arrecife'], followers: 5_120, following: 330, posts: 4_480, perDay: 62, age: 1040 },
  turtle: { username: 'tortuga_sin_pajilla', face: '🐢', name: ['Turtle Without a Straw', 'Tortuga sin Pajilla'], bio: ['I drink straight from the glass, like a lady 🥤', 'Tomo directo del vaso, como una dama 🥤'], place: PUDDLE, followers: 3_050, following: 290, posts: 1_340, perDay: 1, age: 2900 },
  cat: { username: 'gato_del_termostato', before: 'gato_sin_termostato', face: '🐈', name: ['Thermostat Cat', 'Gato del Termostato'], bio: ['I lower it one degree each time you look away 😼', 'Lo bajo un grado cada vez que no miras 😼'], place: FRIDGE, followers: 4_210, following: 385, posts: 7_600, perDay: 8, age: 1750 },
  wind: { username: 'viento_sin_direccion', face: '🌬️', name: ['Wind with No Direction', 'Viento sin Dirección'], bio: ['I was going somewhere 🍃', 'Yo iba para alguna parte 🍃'], place: ['Everywhere', 'Por todas partes'], followers: 60, following: 1_900, posts: 830, perDay: 1, age: 700 },
  snail: { username: 'caracol_acelerado', face: '🐌', name: ['Speedy Snail', 'Caracol Acelerado'], bio: ['Zero emissions, zero hurry 🐌', 'Cero emisiones, cero afán 🐌'], place: ['On my way', 'En camino'], followers: 380, following: 220, posts: 12, perDay: 0.01, age: 2500 },
  lettuce: { username: 'lechuga_al_sol_hoy', face: '🥬', name: ['Sunbathing Lettuce', 'Lechuga al Sol'], bio: ['Compost in progress 🥬 Do not rush me.', 'Compost en proceso 🥬 No me apuren.'], place: FRIDGE, followers: 410, following: 300, posts: 540, perDay: 1, age: 820 },
  thermometer: { username: 'termometro_nervioso', face: '🌡️', name: ['Nervous Thermometer', 'Termómetro Nervioso'], bio: ['I go up when people look at me 🌡️', 'Me subo cuando me miran 🌡️'], place: FRIDGE, followers: 690, following: 440, posts: 8_800, perDay: 70, age: 930 },
  puddle: { username: 'charco_ambicioso', face: '💧', name: ['Ambitious Puddle', 'Charco Ambicioso'], bio: ['When I grow up I want to be an ocean 🌊', 'De grande quiero ser océano 🌊'], place: PUDDLE, followers: 1_150, following: 900, posts: 2_020, perDay: 3, age: 610 },
  moon: { username: 'luna_de_vacaciones', face: '🌙', name: ['Moon on Vacation', 'Luna de Vacaciones'], bio: ['Out of office. The tides are on their own 🌙', 'Fuera de la oficina. Las mareas quedan solas 🌙'], place: ['Dark side, poolside', 'Lado oscuro, junto a la piscina'], followers: 288_000, following: 9, posts: 365, perDay: 0.1, age: 5000, verified: 'blue' },
  duck: { username: 'pato_impermeable_ya', face: '🦆', name: ['Waterproof Duck', 'Pato Impermeable'], bio: ['Everything slides off me 🦆', 'Todo me resbala 🦆'], place: PUDDLE, followers: 820, following: 610, posts: 1_900, perDay: 2, age: 1390 },
  scarf: { username: 'bufanda_en_agosto', face: '🧣', name: ['Scarf in August', 'Bufanda en Agosto'], bio: ['Optimist 🧣', 'Optimista 🧣'], place: ['The bottom drawer', 'El último cajón'], followers: 300, following: 270, posts: 75, perDay: 0.1, age: 1010 },
  icecream: { username: 'helado_sobreviviente', face: '🍦', name: ['Surviving Ice Cream', 'Helado Sobreviviente'], bio: ['Day 4. Still standing 🍦', 'Día 4. Sigo de pie 🍦'], place: FRIDGE, followers: 9_400, following: 180, posts: 260, perDay: 4, age: 64 },
  plant: { username: 'planta_fotogenica', face: '🪴', name: ['Photogenic Plant', 'Planta Fotogénica'], bio: ['I do photosynthesis, mostly the photo part 📸', 'Hago fotosíntesis, sobre todo la parte de la foto 📸'], place: ['By the window', 'Junto a la ventana'], followers: 18_700, following: 240, posts: 5_900, perDay: 5, age: 1560 },
  ozone: { username: 'capa_de_ozono_3000', face: '🧅', name: ['Ozone Layer 3000', 'Capa de Ozono 3000'], bio: ['I come in layers 🧅 Please stop poking me.', 'Vengo por capas 🧅 Dejen de hacerme huecos.'], place: ['20 km above you', 'A 20 km sobre ti'], followers: 65_900, following: 77, posts: 1_987, perDay: 1, age: 4400 },
  dino: { username: 'dino_ya_lo_vivimos', face: '🦕', name: ['Dinosaur Who Has Seen It', 'Dino que ya lo Vivió'], bio: ['We already went through this. Bring a hat 🎩', 'Ya pasamos por esto. Lleven sombrero 🎩'], place: ['66 million years ago', 'Hace 66 millones de años'], followers: 120_500, following: 66, posts: 1_066, perDay: 0.3, age: 4900, parody: true },
  institute: { username: 'instituto_de_nubes', face: '🔭', name: ['Institute of Cloud Shapes', 'Instituto de Formas de Nubes'], bio: ['Official: that one looks like a rabbit 🐇', 'Oficial: esa de allá parece un conejo 🐇'], place: CLOUDS, followers: 40_200, following: 130, posts: 11_000, perDay: 4, age: 3600, link: 'https://rabbit-clouds.example', verified: 'business' },
  fans: { username: 'abanicos_polares_sa', face: '🎐', name: ['Polar Fans Inc.', 'Abanicos Polares S. A.'], bio: ['We have been selling wind since before it was cool 🎐', 'Vendemos viento desde antes de que soplara 🎐'], place: POLE, followers: 3_900, following: 88, posts: 640, perDay: 1, age: 2000, link: 'https://breeze.example/fans', verified: 'business' },
} satisfies Record<string, Character>;
export type CastId = keyof typeof CAST;

const ORDER = Object.keys(CAST) as CastId[];
const FLAKES = 14;
const SOCKS = 12;
const DROPS = 9000;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Ids inside the example: characters from 101, snowflakes from 201, socks from 301 and raindrops from 1000. */
export const cast = (id: CastId): string => String(101 + ORDER.indexOf(id));
export const flake = (n: number): string => String(200 + n);
const sock = (n: number): string => String(300 + n);
const drop = (n: number): string => String(1000 + (n % DROPS));

const FLAKE_TAIL = [48213, 90577, 31846, 77120, 25098, 63341, 18472, 59906, 84015, 37729, 46650, 92384, 10863, 71597];

/** Anyone in this world by id, or null. */
function characterOf(id: string): Character | null {
  const n = Number(id);
  if (n > 100 && n <= 100 + ORDER.length) return CAST[ORDER[n - 101]];
  if (n > 200 && n <= 200 + FLAKES) {
    const i = n - 200;
    return { username: `copo_de_nieve_${FLAKE_TAIL[i - 1]}`, face: '', plain: true, name: [`Snowflake ${i}`, `Copo ${i}`], bio: ['I am a unique snowflake, like no other ❄️', 'Soy un copo único e irrepetible ❄️'], place: ['The same cloud', 'La misma nube'], followers: i % 4, following: 1_800 + i * 37, posts: 2_300 + i * 41, perDay: 76 + i, age: 31, hour: 3 + i / 30, link: 'https://melted-iceberg.example/buy' };
  }
  if (n > 300 && n <= 300 + SOCKS) {
    const i = n - 300;
    return { username: `calcetin_humedo_${String(i).padStart(2, '0')}`, face: '', plain: true, name: [`Damp Sock No. ${i}`, `Calcetín Húmedo n.º ${i}`], bio: ['', ''], place: ['', ''], followers: 0, following: 30 + i * 3, posts: 0, perDay: 0, age: 140 + i * 17, hour: i * 1.7 };
  }
  if (n >= 1000 && n < 1000 + DROPS) {
    const i = n - 1000;
    const places: Two[] = [CLOUDS, PUDDLE, ['On a window', 'En una ventana'], ['', ''], ['Somebody’s shoe', 'El zapato de alguien'], ['', '']];
    const followers = 14 + ((i * 29) % 170);
    return { username: `gota_de_lluvia_${String(i).padStart(4, '0')}`, face: ['💦', '🌧️', '☔', '🫧'][i % 4], name: [`Raindrop ${i}`, `Gota ${i}`], bio: i % 5 ? [`Raindrop number ${i}. I fell on purpose.`, `Gota número ${i}. Me caí a propósito.`] : ['', ''], place: places[i % 6], followers, following: 20 + ((i * 47) % (followers * 5)), posts: 9 + ((i * 83) % 2600), perDay: (i % 9) / 4, age: 260 + ((i * 131) % 3900), hour: (i * 7.3) % 24 };
  }
  return null;
}

/** A picture drawn here: nothing is loaded from anywhere. */
const drawn = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const hueOf = (id: string) => (Number(id) * 67) % 360;
const faceOf = (id: string, emoji: string) => drawn(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl(${hueOf(id)} 62% 82%)"/><text x="48" y="51" font-size="56" text-anchor="middle" dominant-baseline="central">${emoji}</text></svg>`);
// What comes after # isn't part of the picture: the app adds a size to the end of these addresses.
const bannerOf = (id: string) => `${drawn(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hueOf(id)} 65% 72%)"/><stop offset="1" stop-color="hsl(${hueOf(id) + 50} 60% 58%)"/></linearGradient></defs><rect width="600" height="200" fill="url(#g)"/><circle cx="480" cy="60" r="90" fill="#fff" opacity=".25"/><circle cx="90" cy="190" r="110" fill="#fff" opacity=".18"/></svg>`)}#`;

/** A project file never brings pictures from outside X: those of the example are drawn again. */
export function picturesOf(id: string): { photo: string; banner: string } {
  const c = characterOf(id);
  return { photo: c?.face ? faceOf(id, c.face) : '', banner: c && !c.plain ? bannerOf(id) : '' };
}

/** How someone is at a given time: the numbers grow, so updating a profile shows changes. */
function userOf(id: string, example: Example, when: number): XUser | null {
  const c = characterOf(id);
  if (!c) return null;
  const opened = Date.parse(example.at);
  const days = (when - opened) / DAY;
  const say = ([en, es]: Two) => (example.lang === 'es' ? es : en);
  const grown = (base: number, each: number) => Math.max(0, Math.round(base + each * days));
  const born = Math.floor(opened / DAY - c.age) * DAY + (c.hour ?? (Number(id) * 5.3) % 24) * 3_600_000;
  const { photo, banner } = picturesOf(id);
  return {
    id,
    username: c.before && days < -4 ? c.before : c.username,
    name: say(c.name),
    bio: say(c.bio),
    photo,
    createdAt: new Date(Math.round(born / 1000) * 1000).toISOString(),
    followers: grown(c.followers, c.followers / 900),
    following: c.following,
    posts: grown(c.posts, c.perDay),
    protected: !!c.private,
    extra: {
      likes: grown(c.plain ? c.posts * 2 : c.posts * 0.7 + Number(id) % 90, c.perDay * 1.4),
      media: Math.round(c.posts * (c.plain ? 0 : 0.18)),
      listed: Math.round(c.followers / 260),
      verifiedFollowers: Math.round(c.followers / 75),
      location: say(c.place),
      link: c.link ?? '',
      banner,
      verified: c.verified ?? '',
      identity: !!c.identity,
      parody: !!c.parody,
    },
  };
}

const some = (...ids: CastId[]) => ids.map(cast);
/** Who starts each list, newest first. Raindrops fill the rest. */
const FOLLOWERS: Partial<Record<CastId, string[]>> = {
  penguin: [...some('cloud', 'seal', 'puddle'), ...range(1, 4).map(drop), ...some('frog', 'cat', 'turtle'), ...range(1, 9).map(flake), drop(5), ...some('scarf', 'thermometer'), ...range(6, 9).map(drop), ...range(1, 7).map(sock), ...some('snail', 'puffer', 'lettuce'), ...range(10, 14).map(drop), ...some('icecream', 'wind', 'cactus')],
  cloud: [...some('penguin', 'puddle', 'rainbow', 'frog'), ...range(20, 23).map(drop), ...some('duck', 'thunder', 'scarf'), flake(3), flake(10), ...range(24, 29).map(drop), sock(8), sock(9), ...some('wind')],
  seal: [...some('penguin', 'cat', 'puffer', 'turtle', 'thermometer'), ...range(30, 36).map(drop), sock(10)],
  bear: [...range(10, 14).map(flake), ...some('iceberg', 'icecream'), ...range(1, 3).map(flake), ...range(40, 44).map(drop), ...some('snail'), sock(11), sock(12)],
};
const FOLLOWING: Partial<Record<CastId, string[]>> = {
  penguin: some('cloud', 'sun', 'whale', 'seal', 'cow', 'volcano', 'dino', 'institute', 'moon', 'ozone', 'plant', 'bear'),
  cloud: some('penguin', 'institute', 'whale', 'rainbow', 'sun'),
  bear: some('iceberg', 'penguin', 'icecream', 'sun'),
};

/** The n-th of a list, or null when it ends. */
function memberOf(id: string, side: 'followers' | 'following', at: number, total: number): string | null {
  if (at >= total) return null;
  const known = ORDER[Number(id) - 101];
  const first = (known && (side === 'followers' ? FOLLOWERS : FOLLOWING)[known]) ?? [ORDER[(Number(id) * 7) % ORDER.length], ORDER[(Number(id) * 11 + 3) % ORDER.length]].map(cast);
  const list = [...new Set(first)].filter((x) => x !== id);
  return at < list.length ? list[at] : drop(Number(id) * 53 + at);
}

/** The posts of this world: who reposted each one. */
export const POSTS: Record<string, { author: CastId; people: string[] }> = {
  '501': { author: 'penguin', people: [...range(1, 12).map(flake), ...some('cat', 'seal', 'puddle', 'frog', 'turtle', 'duck', 'plant'), ...range(1, 4).map(drop), ...range(50, 58).map(drop)] },
  '502': { author: 'cloud', people: [...some('penguin', 'rainbow', 'thunder', 'duck', 'bear'), ...range(20, 25).map(drop), flake(13), flake(14), ...range(60, 72).map(drop)] },
};
export const postLink = (id: string): string => `https://x.com/${CAST[POSTS[id].author].username}/status/${id}`;
export const NEW_PROFILE = CAST.fans.username;
/** X's usernames have 15 characters at most; those here are longer on purpose. */
export const EXAMPLE_NAME = 20;

const HOUR = 3_600_000;
/** Always the same number from 0 to 1 for the same two. */
const chance = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const isFlake = (id: string) => Number(id) > 200 && Number(id) <= 200 + FLAKES;
/** Ids grow with time, as in X. */
const tweetId = (ms: number, n: number) => `${Math.floor(ms / 1000)}${String(n % 10_000).padStart(4, '0')}`;
export const exampleTag = (lang: Example['lang']) => (lang === 'es' ? 'UnSoplitoMás' : 'OneMoreBreeze');

/** How many tweets someone posts in an hour. Snowflakes all wake up at once; the rest have a day of their own. */
function tweetsAt(id: string, c: Character, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (isFlake(id)) return [3, 4, 9, 15, 16, 21].includes(h) ? Math.round((c.perDay / 6) * (0.85 + 0.3 * chance(Number(id), hour))) : 0;
  const middle = 11 + (Number(id) * 5) % 12;
  const far = Math.min(Math.abs(h - middle), 24 - Math.abs(h - middle));
  return Math.floor((c.perDay / 24) * Math.max(0, 2.6 - far / 3.2) + chance(Number(id), hour) * 0.95);
}

/** The last seven days, hour by hour. */
function week(when: number, of: (hour: number) => number) {
  const last = Math.floor(when / HOUR);
  return range(last - 167, last).map((hour) => ({ start: new Date(hour * HOUR).toISOString(), count: of(hour) }));
}

const SHARED_LINK = 'https://melted-iceberg.example/buy';
/** The tweets of someone, newest first. */
function tweetsOf(id: string, c: Character, example: Example, when: number): (Tweet & { author: string })[] {
  const names = (['penguin', 'cloud', 'fans', 'sun', 'seal', 'institute', 'cow', 'whale'] as const).map((x) => CAST[x].username).filter((x) => x !== c.username);
  const tags = example.lang === 'es' ? ['UnSoplitoMás', 'HieloConHielo', 'PingüinosAlPoder'] : ['OneMoreBreeze', 'IceOnIce', 'PenguinPower'];
  const out: (Tweet & { author: string })[] = [];
  for (let hour = Math.floor(when / HOUR); out.length < 220 && hour > when / HOUR - 24 * 40; hour--) {
    const n = tweetsAt(id, c, hour);
    for (let k = n - 1; k >= 0; k--) {
      const luck = chance(Number(id) + k * 7, hour);
      const at = hour * HOUR + Math.floor(((k + 0.2 + luck * 0.6) / n) * HOUR);
      if (at > when) continue;
      const flaky = isFlake(id);
      const kind = flaky ? (luck < 0.85 ? 'repost' : 'post') : luck < 0.3 ? 'repost' : luck < 0.55 ? 'reply' : luck < 0.65 ? 'quote' : 'post';
      const to = flaky ? names[luck < 0.6 ? 0 : 2] : names[Math.floor(chance(hour, Number(id) + k) * names.length)];
      out.push({ id: tweetId(at, Number(id)), at: new Date(at).toISOString(), author: id, kind, ...(kind === 'post' ? {} : { to }), tags: flaky || luck > 0.5 ? [tags[flaky ? 0 : Math.floor(luck * 29) % 3]] : [], links: flaky && luck > 0.3 ? [SHARED_LINK] : c.link && luck > 0.8 ? [c.link] : [] });
    }
  }
  return out;
}

/** One afternoon, everybody talked about it. */
const peakOf = (example: Example) => Math.floor(Date.parse(example.at) / DAY - 2) * DAY + 20 * HOUR;
interface Said {
  author: string;
  at: number;
}
/** The snowflakes, seconds apart, and the rest whenever they could. */
const crowd = (start: number, others: string[], flakes: number): Said[] => [...range(1, flakes).map((n) => ({ author: flake(n), at: start + n * 2900 })), ...others.map((author, i) => ({ author, at: start + Math.round(((chance(i, 3) - 0.25) * 20 + i) * 0.5 * HOUR) }))];

const LISTS: { name: Two; people: string[] }[] = [
  { name: ['Penguins Who Talk Too Much', 'Pingüinos que hablan mucho'], people: [...some('penguin', 'seal', 'cloud', 'whale')] },
  { name: ['Things That Melt', 'Cosas que se derriten'], people: [...some('icecream', 'iceberg', 'penguin', 'bear'), ...range(1, 14).map(flake)] },
  { name: ['Climate influencers (unofficial)', 'Influencers del clima (no oficial)'], people: some('penguin', 'cloud', 'sun', 'cow', 'dino', 'institute', 'cat', 'whale', 'moon', 'seal') },
  { name: ['Wet but happy', 'Mojados pero felices'], people: [...some('cloud', 'frog', 'duck', 'puddle', 'seal', 'rainbow'), ...range(1, 8).map(drop)] },
  { name: ['Do not invite to the sauna', 'No invitar al sauna'], people: some('iceberg', 'icecream', 'penguin', 'cat', 'thermometer') },
];
const listId = (i: number) => String(701 + i);

/** What can be asked besides people: null when the question is another one. */
function tellMore(q: Question, example: Example, when: number): Answer | null {
  const say = ([en, es]: Two) => (example.lang === 'es' ? es : en);
  const users = (ids: string[]) => [...new Set(ids)].flatMap((id) => userOf(id, example, when) ?? []);
  const unknown: Answer = { ok: false, code: 'example-only' };
  const page = <T,>(all: T[], max: number, token: string | null) => {
    const from = Number(/^p(\d{1,6})$/.exec(token ?? '')?.[1] ?? 0);
    return { some: all.slice(from, from + max), next: from + max < all.length ? `p${from + max}` : null };
  };
  const among = <T extends { id: string }>(all: T[], x: { max: number; since?: string; until?: string }) => all.filter((y) => (!x.since || BigInt(y.id) > BigInt(x.since)) && (!x.until || BigInt(y.id) < BigInt(x.until))).slice(0, x.max);
  const said = (all: Said[], kind: Tweet['kind'], x: { max: number; since?: string; until?: string }): Answer => {
    const tweets = among(all.filter((y) => y.at <= when).sort((a, b) => b.at - a.at).map((y) => ({ id: tweetId(y.at, Number(y.author)), at: new Date(y.at).toISOString(), author: y.author, kind, tags: [], links: [] })), x);
    return { ok: true, tweets, users: users(tweets.map((y) => y.author)) };
  };
  const ownTag = (topic: { kind: string; text: string }) => topic.kind === 'tag' && topic.text.toLowerCase() === exampleTag(example.lang).toLowerCase();
  const peak = peakOf(example);
  switch (q.op) {
    case 'count': {
      if ('topic' in q) {
        const much = ownTag(q.topic) ? 1 : 0.15;
        return { ok: true, buckets: week(when, (hour) => Math.round(much * (6 + 14 * chance(hour, 5) + 240 * Math.exp(-(((hour - peak / HOUR - 0.5) / 2.2) ** 2))))) };
      }
      const id = ORDER.map(cast).concat(range(1, FLAKES).map(flake), range(1, SOCKS).map(sock)).find((x) => characterOf(x)!.username === q.username) ?? (/^gota_de_lluvia_(\d{4})$/.exec(q.username) ? drop(Number(q.username.slice(-4))) : null);
      const c = id && characterOf(id);
      if (!id || !c) return unknown;
      return c.private ? { ok: false, code: 'private' } : { ok: true, buckets: week(when, (hour) => tweetsAt(id, c, hour)) };
    }
    case 'tweets': {
      const c = characterOf(q.id);
      if (!c) return unknown;
      return c.private ? { ok: false, code: 'private' } : { ok: true, tweets: among(tweetsOf(q.id, c, example, when), q) };
    }
    case 'mentions':
      if (!characterOf(q.id)) return unknown;
      return said(crowd(peak - 30 * HOUR, [...some('cloud', 'seal', 'cow', 'dino', 'turtle', 'whale', 'cat', 'frog'), ...range(80, 92).map(drop)], 5).filter((x) => x.author !== q.id), 'post', q);
    case 'search':
      if ('conversation' in q) return POSTS[q.conversation] ? said(crowd(peak - 8 * HOUR, [...some('turtle', 'cat', 'cow', 'dino', 'puffer', 'lettuce', 'snail'), ...range(1, 6).map(drop)], 0), 'reply', q) : unknown;
      return said(ownTag(q.topic) ? crowd(peak, [...some('penguin', 'cloud', 'seal', 'puddle', 'frog', 'duck', 'cat', 'turtle', 'rainbow'), ...range(1, 12).map(drop)], 14) : crowd(peak, range(100, 106).map(drop), 0), 'post', q);
    case 'times': {
      const post = POSTS[q.id];
      if (!post) return unknown;
      const first = Date.parse(example.at) - 50 * HOUR;
      const all = post.people.map((author, i) => ({ author, at: isFlake(author) ? first + 2 * HOUR + i * 1800 : first + Math.round(chance(i, 9) ** 2 * 20 * HOUR) }));
      const { some: part, next } = page(all, q.max, q.token);
      return { ok: true, tweets: part.map((x) => ({ id: tweetId(x.at, Number(x.author)), at: new Date(x.at).toISOString(), author: x.author, kind: 'repost', tags: [], links: [] })), next };
    }
    case 'lists': {
      if (!characterOf(q.id)) return unknown;
      const { some: part, next } = page(LISTS.flatMap((x, i) => (x.people.includes(q.id) ? [{ id: listId(i), name: say(x.name), members: x.people.length }] : [])), q.max, q.token);
      return { ok: true, lists: part, next };
    }
    case 'members':
    case 'affiliates': {
      const all = q.op === 'members' ? LISTS.find((_, i) => listId(i) === q.id)?.people : q.id === cast('institute') ? some('cloud', 'rainbow', 'thunder', 'moon') : q.id === cast('fans') ? some('penguin', 'seal') : characterOf(q.id) ? [] : undefined;
      if (!all) return unknown;
      const { some: part, next } = page(all, q.max, q.token);
      return { ok: true, users: users(part), next };
    }
    case 'found': {
      const word = foldText(q.words);
      const { some: part, next } = page(ORDER.filter((x) => foldText([CAST[x].username, ...CAST[x].name, ...CAST[x].bio].join(' ')).includes(word)).map(cast), q.max, q.token);
      return { ok: true, users: users(part), next };
    }
    default:
      return null;
  }
}

/** Answers like X would, from this page alone. */
export function exampleAnswer(q: Question, example: Example, when = Date.now()): Answer {
  if (q.op === 'connect') return { ok: true };
  const more = tellMore(q, example, when);
  if (more) return more;
  if (q.op !== 'user' && q.op !== 'reposts' && q.op !== 'followers' && q.op !== 'following') return { ok: false, code: 'example-only' };
  const people = (ids: string[], next: string | null): Answer => ({ ok: true, users: ids.flatMap((id) => userOf(id, example, when) ?? []), next });
  if (q.op === 'user') {
    const wanted = 'username' in q ? q.username.toLowerCase() : '';
    const id = 'id' in q ? q.id : ORDER.map(cast).find((x) => characterOf(x)!.username === wanted);
    const c = id ? characterOf(id) : null;
    if (!id || !c) return { ok: false, code: 'example-only' };
    return c.gone ? { ok: false, code: 'suspended' } : people([id], null);
  }
  const from = Number(/^p(\d{1,6})$/.exec(q.token ?? '')?.[1] ?? 0);
  const places = range(from, from + q.max - 1);
  const ids: string[] = [];
  let goesOn = false;
  if (q.op === 'reposts') {
    const post = POSTS[q.id];
    if (!post) return { ok: false, code: 'example-only' };
    ids.push(...post.people.slice(from, from + q.max));
    goesOn = from + q.max < post.people.length;
  } else {
    const c = characterOf(q.id);
    if (!c) return { ok: false, code: 'example-only' };
    if (c.private) return { ok: false, code: 'private' };
    const total = c[q.op];
    for (const at of places) {
      const id = memberOf(q.id, q.op, at, total);
      if (id) ids.push(id);
    }
    goesOn = from + q.max < total;
  }
  return people(ids, goesOn ? `p${from + q.max}` : null);
}
