import { broughtOf } from './project';
import { describe, expect, it } from 'vitest';
import { ITERATIONS, isBox, seal, unseal, WrongPasswordError } from './crypto';
import { decryptCredentials, decryptFile, FileError, fileName, parse, serialize } from './file';
import { emptyProject, mergeFollowers, mergeUsers } from './project';

const SECRET = 'INVENTED-TOKEN-not-a-real-one';
const KEYS = { key: 'INVENTED-KEY', secret: SECRET };
const PASSWORD = 'una contraseña larga';

function sample() {
  const p = emptyProject({ perClick: 10, capUsd: 3 });
  const u = (id: string) => ({ id, username: `invented_${id}`, name: `Invented ${id}`, bio: 'bio ñ 🐍', photo: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg', createdAt: '2020-01-01T00:00:00.000Z', followers: 3, following: 2, posts: 1, protected: false });
  mergeUsers(p, [u('1')], '2026-01-01T00:00:00.000Z');
  mergeFollowers(p, '1', [u('2')], 'tok1', '2026-01-01T00:00:00.000Z');
  p.title = 'Prueba';
  p.head = '1';
  p.categories = [{ id: 'c1', name: 'Mine', color: '#112233' }, { id: 'c2', name: 'Also mine', color: '#445566' }];
  p.profiles[1].categories = ['c1', 'c2'];
  p.profiles[1].notes = 'private note';
  p.profiles[1].starred = true;
  return p;
}

describe('encryption', () => {
  it('opens only with the password, and only for the same purpose', async () => {
    const box = await seal('hola 🐍', PASSWORD, 'credentials');
    expect(await unseal(box, PASSWORD, 'credentials')).toBe('hola 🐍');
    await expect(unseal(box, 'another password', 'credentials')).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(unseal(box, PASSWORD, 'file')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('notices any change', async () => {
    const box = await seal('hola', PASSWORD, 'file');
    const data = (box.data[0] === 'A' ? 'B' : 'A') + box.data.slice(1);
    await expect(unseal({ ...box, data }, PASSWORD, 'file')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('uses a new salt and IV each time, and the OWASP iterations', async () => {
    const [a, b] = await Promise.all([seal('x', PASSWORD, 'file'), seal('x', PASSWORD, 'file')]);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.data).not.toBe(b.data);
    expect(a.iterations).toBe(600_000);
    expect(ITERATIONS).toBe(600_000);
  });

  it('refuses weakened or absurd settings from a file', async () => {
    const box = await seal('x', PASSWORD, 'file');
    expect(isBox(box)).toBe(true);
    expect(isBox({ ...box, iterations: 1000 })).toBe(false);
    expect(isBox({ ...box, iterations: 1e12 })).toBe(false);
  });
});

describe('saving and opening', () => {
  it('gives back the same project', async () => {
    const parsed = parse(await serialize(sample()));
    expect(parsed).toEqual({ kind: 'plain', project: sample(), credentials: null });
  });

  it('never writes the credentials readable', async () => {
    const plain = await serialize(sample());
    expect(plain).not.toContain('credentials');
    const text = await serialize(sample(), { credentials: KEYS, password: PASSWORD });
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(KEYS.key);
    expect(text).not.toContain(btoa(SECRET).slice(0, 20));
    expect(text).not.toContain(PASSWORD);
    expect(text).toContain('private note');
    const parsed = parse(text);
    if (parsed.kind !== 'plain' || !parsed.credentials) throw new Error('no credentials');
    expect(await decryptCredentials(parsed.credentials, PASSWORD)).toEqual(KEYS);
    await expect(decryptCredentials(parsed.credentials, 'wrong password!')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('refuses to save credentials without a password', async () => {
    await expect(serialize(sample(), { credentials: KEYS })).rejects.toThrow('password-needed');
    await expect(serialize(sample(), { encryptAll: true })).rejects.toThrow('password-needed');
  });

  it('hides everything when the whole file is encrypted', async () => {
    const text = await serialize(sample(), { credentials: KEYS, encryptAll: true, password: PASSWORD });
    for (const word of ['invented_', 'private note', 'Prueba', SECRET]) expect(text).not.toContain(word);
    const parsed = parse(text);
    if (parsed.kind !== 'encrypted') throw new Error('not encrypted');
    const { project, credentials } = await decryptFile(parsed.box, PASSWORD);
    expect(project).toEqual(sample());
    expect(await decryptCredentials(credentials!, PASSWORD)).toEqual(KEYS);
  });

  it('says what is wrong with other files', () => {
    const problem = (text: string) => {
      try {
        parse(text);
      } catch (e) {
        return (e as FileError).problem;
      }
    };
    expect(problem('hola')).toBe('not-json');
    expect(problem('{"nodes":[]}')).toBe('not-project');
    expect(problem('{"format":"snakeheads","version":99}')).toBe('newer');
    expect(problem('{"format":"snakeheads","version":1}')).toBe('damaged');
    expect(problem('{"format":"snakeheads-encrypted","version":1,"content":{}}')).toBe('damaged');
  });

  it('drops what a tampered file should not have', () => {
    const parsed = parse(JSON.stringify({
      format: 'snakeheads', version: 1, settings: { perClick: 5000 }, credentials: KEYS,
      profiles: [
        { id: '1', username: 'ok', photo: 'https://tracker.example/x.png', category: 'nope' },
        { id: '1', username: 'repeated' },
        { id: 'x', username: 'bad' },
        { id: '3', username: '../../x' },
      ],
      follows: [{ source: '1', target: '9' }, { source: '1', target: '1' }],
    }));
    if (parsed.kind !== 'plain') throw new Error();
    expect(parsed.credentials).toBeNull();
    expect(parsed.project.settings.perClick).toBe(50);
    expect(parsed.project.follows).toEqual([]);
    expect(parsed.project.profiles).toHaveLength(1);
    expect(parsed.project.profiles[0]).toMatchObject({ username: 'ok', photo: '', categories: [] });
  });

  it('names files so that git ignores them', () => {
    expect(fileName(sample(), new Date(2026, 0, 2, 3, 4))).toBe('Prueba-2026-01-02-0304.snakeheads.json');
  });
});

describe('Bearer Token instead of the two keys', () => {
  it('is saved only encrypted, and comes back', async () => {
    const text = await serialize(sample(), { credentials: { bearer: SECRET }, password: PASSWORD });
    expect(text).not.toContain(SECRET);
    const back = parse(text);
    if (back.kind !== 'plain' || !back.credentials) throw new Error('expected credentials');
    expect(await decryptCredentials(back.credentials, PASSWORD)).toEqual({ bearer: SECRET });
  });
});

describe('several categories', () => {
  const read = (value: unknown) => {
    const back = parse(JSON.stringify(value));
    return back.kind === 'plain' ? back.project.profiles[1].categories : null;
  };
  it('survive saving, and a file without them opens', async () => {
    const saved = JSON.parse(await serialize(sample()));
    expect(read(saved)).toEqual(['c1', 'c2']);
    delete saved.profiles[1].categories;
    expect(read(saved)).toEqual([]);
  });
  it('unknown, repeated or odd ones are dropped', async () => {
    const saved = JSON.parse(await serialize(sample()));
    saved.profiles[1].categories = ['c2', 'c2', 'nope', 7, null];
    expect(read(saved)).toEqual(['c2']);
  });
});

describe('posts', () => {
  it('survive saving; odd ones and unknown people are dropped', async () => {
    const p = sample();
    const post = { id: '99', author: 'invented', name: 'the one', people: [p.profiles[0].id], repostsAt: '2026-01-01T00:00:00.000Z', page: { state: 'more' as const, token: 'abc' } };
    p.posts = [post];
    const saved = JSON.parse(await serialize(p));
    saved.posts[0].people.push('404', 7);
    saved.posts.push({ id: 'x' }, null);
    const back = parse(JSON.stringify(saved));
    expect(back.kind === 'plain' && back.project.posts).toEqual([post]);
    delete saved.posts;
    const older = parse(JSON.stringify({ ...saved, version: 1 }));
    expect(older.kind === 'plain' && older.project.posts).toEqual([]);
  });
});

describe('everything X said', () => {
  it('survives saving', async () => {
    const p = sample();
    p.profiles[0].extra = { likes: 5, media: 2, listed: 0, verifiedFollowers: null, location: 'Invented', link: 'https://shop.example', banner: 'https://pbs.twimg.com/profile_banners/1/2', verified: 'blue', identity: true, parody: false };
    p.profiles[0].past = [{ at: '2025-01-01T00:00:00.000Z', username: 'before', name: 'Before', followers: 1, following: null, posts: 3, likes: null }];
    const back = parse(await serialize(p));
    expect(back.kind === 'plain' && back.project.profiles).toEqual(p.profiles);
  });
});

describe('highlighted profiles', () => {
  it('survive saving, and older files have none', async () => {
    const text = await serialize(sample());
    const stars = (source: string) => {
      const back = parse(source);
      return back.kind === 'plain' ? back.project.profiles.map((p) => p.starred) : null;
    };
    expect(stars(text)).toEqual([false, true]);
    expect(stars(text.replaceAll('"starred"', '"other"'))).toEqual([false, false]);
  });
});

describe('dates of what was asked', () => {
  it('survive saving, and older files get the closest date there is', async () => {
    const text = await serialize(sample());
    const back = parse(text);
    if (back.kind !== 'plain') throw new Error('expected a readable file');
    expect(back.project.profiles.map((p) => p.followersAt)).toEqual(['2026-01-01T00:00:00.000Z', null]);
    const old = JSON.parse(text);
    for (const p of old.profiles ?? old.project.profiles) delete p.followersAt;
    const again = parse(JSON.stringify(old));
    if (again.kind !== 'plain') throw new Error('expected a readable file');
    expect(again.project.profiles.map((p) => p.followersAt)).toEqual(['2026-01-01T00:00:00.000Z', null]);
  });
});

describe('who a profile follows', () => {
  it('survives saving', async () => {
    const p = sample();
    const [a, b] = p.profiles.map((x) => x.id);
    p.follows = [{ source: a, target: b, via: 'following' }];
    Object.assign(p.profiles[0], { followingAt: '2026-01-02T00:00:00.000Z', followingPage: { state: 'more', token: 'abc' } });
    const back = parse(await serialize(p));
    expect(back.kind === 'plain' && back.project).toEqual(p);
  });
  it('a file from before knew only followers, and stays so', async () => {
    const p = sample();
    const [a, b] = p.profiles.map((x) => x.id);
    p.follows = [{ source: a, target: b }, { source: b, target: a, manual: true }];
    const back = parse(JSON.stringify({ ...JSON.parse(await serialize(p)), version: 3 }));
    if (back.kind !== 'plain') throw new Error('expected a plain file');
    expect(back.project.follows).toEqual(p.follows);
    expect([broughtOf(back.project, b, 'followers'), broughtOf(back.project, a, 'following'), back.project.profiles[0].followingAt]).toEqual([1, 0, undefined]);
  });
});
