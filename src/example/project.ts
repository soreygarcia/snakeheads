import type { Question } from '../api';
import type { Example, Profile, Project } from '../data/model';
import { emptyProject, mergeLookup, mergeReposts, mergeSide, noteFollows } from '../data/project';
import { cast, exampleAnswer, flake, picturesOf } from './world';

const HOUR = 3_600_000;

/** The example as if someone had been using it for some days, with something of everything the app does. */
export function exampleProject(lang: Example['lang'], now = Date.now()): Project {
  const example: Example = { at: new Date(now).toISOString(), lang };
  const say = (en: string, es: string) => (lang === 'es' ? es : en);
  const project: Project = { ...emptyProject(), example, title: say('The climate, according to penguins', 'El clima, según los pingüinos') };
  const ask = (hoursAgo: number, q: Question) => {
    const when = now - hoursAgo * HOUR;
    const answer = exampleAnswer(q, example, when);
    if (!answer.ok) throw new Error(answer.code);
    const users = answer.users ?? [];
    if (q.op !== 'connect') project.spending.push({ at: new Date(when).toISOString(), kind: q.op, profiles: users.length, usd: users.length * project.settings.pricePerProfile, about: 'id' in q ? q.id : users[0]?.id });
    return { users, next: answer.next ?? null, at: new Date(when).toISOString() };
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
  // Loose on purpose: getting its followers joins it to the rest.
  look(3, bear);

  project.categories = [
    { id: 'cold', name: say('Makes it colder', 'Enfría la cosa'), color: '#4c6ef5' },
    { id: 'hot', name: say('Suspiciously warm', 'Sospechosamente tibio'), color: '#e8590c' },
    { id: 'show', name: say('Only here for the show', 'Solo vino por el espectáculo'), color: '#7048e8' },
  ];
  const own = (id: string, change: Partial<Pick<Profile, 'categories' | 'notes' | 'starred'>>) => Object.assign(project.profiles.find((p) => p.id === id)!, change);
  own(penguin, { categories: ['cold'], notes: say('Claims 4,000 fans. I counted 3,998.', 'Dice que tiene 4.000 abanicos. Yo conté 3.998.') });
  own(cloud, { categories: ['cold', 'show'], starred: true, notes: say('Cancels every time it rains.', 'Cancela cada vez que llueve.') });
  own(seal, { categories: ['cold'], starred: true });
  own(bear, { starred: true, notes: say('Loose for now. Who joins him to the penguin?', 'Por ahora está suelto. ¿Quién lo une con el pingüino?') });
  own(cast('sun'), { categories: ['hot', 'show'] });
  own(cast('volcano'), { categories: ['hot'], notes: say('Try “Update…”: something happened to it.', 'Prueba «Actualizar…»: algo le pasó.') });
  own(cast('cow'), { categories: ['hot'] });
  own(flake(1), { starred: true, notes: say('Unique, it says. Like the other thirteen.', 'Único, dice. Igual que los otros trece.') });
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
