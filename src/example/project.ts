import type { Question } from '../api';
import { costOf } from '../data/gate';
import { aboutId, mergeGroup, mergeLists, mergeRhythm, mergeTimes, mergeTopicCount, mergeTopicPeople, mergeTweets, parseTopic } from '../data/extras';
import type { Example, Profile, Project, SpendKind } from '../data/model';
import { emptyProject, mergeLookup, mergeReposts, mergeSide, noteFollows } from '../data/project';
import { cast, exampleAnswer, exampleTag, flake, picturesOf } from './world';

const HOUR = 3_600_000;

/** The example as if someone had been using it for some days, with something of everything the app does. */
export function exampleProject(lang: Example['lang'], now = Date.now()): Project {
  const example: Example = { at: new Date(now).toISOString(), lang };
  const say = (en: string, es: string) => (lang === 'es' ? es : en);
  const project: Project = { ...emptyProject(), example, title: say('The climate, according to penguins', 'El clima, según los pingüinos') };
  const ask = (hoursAgo: number, q: Question, kind?: SpendKind, about?: string) => {
    const when = now - hoursAgo * HOUR;
    const answer = exampleAnswer(q, example, when);
    if (!answer.ok) throw new Error(answer.code);
    const users = answer.users ?? [];
    const bill = { profiles: users.length, posts: answer.tweets?.length ?? 0, lists: answer.lists?.length ?? 0, counts: q.op === 'count' ? 1 : 0 };
    if (q.op !== 'connect') project.spending.push({ at: new Date(when).toISOString(), kind: kind ?? (q.op as SpendKind), profiles: bill.profiles, ...(bill.posts ? { posts: bill.posts } : {}), ...(bill.lists ? { lists: bill.lists } : {}), usd: costOf(bill, project.settings), about: about ?? ('id' in q ? q.id : users[0]?.id) });
    return { ...answer, users, next: answer.next ?? null, at: new Date(when).toISOString() };
  };
  const look = (hoursAgo: number, id: string) => {
    const a = ask(hoursAgo, { op: 'user', id, bearer: '' });
    mergeLookup(project, a.users, a.at);
  };
  const side = (hoursAgo: number, op: 'followers' | 'following', id: string, max: number, token: string | null = null) => {
    const a = ask(hoursAgo, { op, id, max, token, bearer: '' });
    mergeSide(project, id, op, a.users, a.next, a.at);
  };

  const [penguin, cloud, seal, bear] = (['penguin', 'cloud', 'seal', 'bear'] as const).map(cast);
  look(220, penguin);
  project.head = penguin;
  side(219, 'followers', penguin, 20);
  side(218, 'followers', penguin, 20, 'p20');
  side(150, 'followers', cloud, 20);
  side(75, 'followers', seal, 12);
  side(52, 'following', penguin, 9);
  const reposts = ask(26, { op: 'reposts', id: '501', max: 24, token: null, bearer: '' });
  mergeReposts(project, { id: '501', author: project.profiles.find((p) => p.id === penguin)!.username }, reposts.users, reposts.next, reposts.at);
  project.posts[0].name = say('The day he fanned a glacier', 'El día que abanicó un glaciar');
  // What else was asked, a little of each, so every screen has something to show.
  const said = (a: ReturnType<typeof ask>) => (a.tweets ?? []).map((x) => ({ id: x.id, at: x.at, author: x.author!, kind: x.kind }));
  const many = [penguin, cloud, seal, cast('cat'), cast('puffer'), cast('thermometer'), ...[1, 2, 3, 4, 5, 6].map(flake)];
  many.forEach((id, i) => {
    const rhythm = ask(22 - i / 100, { op: 'count', username: project.profiles.find((p) => p.id === id)!.username, bearer: '' }, 'rhythm', id);
    mergeRhythm(project, id, rhythm.buckets ?? [], rhythm.at);
  });
  many.slice(0, 9).forEach((id, i) => {
    const latest = ask(21 - i / 100, { op: 'tweets', id, max: 20, bearer: '' });
    mergeTweets(project, id, (latest.tweets ?? []).map(({ author: _, ...x }) => x), latest.at);
  });
  for (const id of [penguin, cloud, seal, cast('cat')]) {
    const lists = ask(20, { op: 'lists', id, max: 20, token: null, bearer: '' });
    mergeLists(project, id, lists.lists ?? [], lists.next, lists.at);
  }
  const tag = parseTopic(`#${exampleTag(lang)}`)!;
  const used = ask(19, { op: 'count', topic: tag, bearer: '' }, 'count', tag.id);
  mergeTopicCount(project, tag, used.buckets ?? [], used.at);
  const who = ask(18.9, { op: 'search', topic: tag, max: 40, bearer: '' }, 'people', tag.id);
  mergeTopicPeople(project, tag, said(who), who.users, who.at);
  const times = ask(18, { op: 'times', id: '501', max: 40, token: null, bearer: '' });
  mergeTimes(project, '501', said(times), times.next, times.at);
  const club = aboutId('affiliates', cast('institute'));
  const affiliates = ask(17, { op: 'affiliates', id: cast('institute'), max: 20, token: null, bearer: '' }, 'affiliates', club.id);
  mergeGroup(project, club, affiliates.users, affiliates.next, affiliates.at);
  project.spending.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  // Loose on purpose: getting its followers joins it to the rest.
  look(3, bear);

  project.categories = [
    { id: 'cold', name: say('Makes it colder', 'Enfría la cosa'), color: '#4c6ef5' },
    { id: 'hot', name: say('Rather warm', 'Más bien tibio'), color: '#e8590c' },
    { id: 'show', name: say('Only here for the show', 'Solo vino por el espectáculo'), color: '#7048e8' },
  ];
  const own = (id: string, change: Partial<Pick<Profile, 'categories' | 'notes' | 'starred'>>) => Object.assign(project.profiles.find((p) => p.id === id)!, change);
  own(penguin, { categories: ['cold'], notes: say('3,998 fans at the last count. Two are at the laundry.', '3.998 abanicos en el último conteo. Dos están en la lavandería.') });
  own(cloud, { categories: ['cold', 'show'], starred: true, notes: say('Cancels every time it rains.', 'Cancela cada vez que llueve.') });
  own(seal, { categories: ['cold'], starred: true });
  own(bear, { starred: true, notes: say('Loose for now. Who joins him to the penguin?', 'Por ahora está suelto. ¿Quién lo une con el pingüino?') });
  own(cast('sun'), { categories: ['hot', 'show'] });
  own(cast('volcano'), { categories: ['hot'], notes: say('Try “Update…”: something happened to it.', 'Prueba «Actualizar…»: algo le pasó.') });
  own(cast('cow'), { categories: ['hot'] });
  own(flake(1), { starred: true, notes: say('One of fourteen snowflakes from the same snowfall.', 'Uno de catorce copos de la misma nevada.') });
  noteFollows(project, [[cast('dino'), cast('cow')]]);
  return project;
}

/** Pictures aren't read from files: they are drawn again. */
export function drawPictures(project: Project): void {
  for (const p of project.profiles) {
    const { photo, banner } = picturesOf(p.id);
    p.photo = photo;
    if (p.extra) p.extra.banner = banner;
  }
}
