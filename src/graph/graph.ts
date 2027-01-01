import { followKey, type Category, type Post, type Profile, type Project } from '../data/model';

export type Adjacency = Map<string, Set<string>>;

/** A dot on the map: a profile or, when it has `post`, a post that people reposted. */
export type GraphNode = Profile & { post?: Post };

export const postNodeId = (id: string): string => `post-${id}`;

export function nodeName(n: GraphNode | undefined): string {
  if (!n) return '';
  if (!n.post) return `@${n.username}`;
  const name = n.post.name || (n.post.author ? `@${n.post.author}` : `…${n.post.id.slice(-5)}`);
  return `↻ ${name.length > 28 ? `${name.slice(0, 27)}…` : name}`;
}

const postNode = (post: Post): GraphNode => ({
  id: postNodeId(post.id), username: '', name: '', bio: '', photo: '', createdAt: null, followers: null, following: null, posts: null, protected: false,
  fetchedAt: post.repostsAt, lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: post.page, post,
});

/** Fast lookups over a project: profiles by id, who follows whom, and neighbors either way. */
export class GraphIndex {
  readonly nodes = new Map<string, GraphNode>();
  readonly adjacency: Adjacency = new Map();
  readonly categories = new Map<string, Category>();
  private readonly followSet = new Set<string>();
  private readonly noted = new Set<string>();

  /** `shown` and `withPost`: which profiles and posts to include (all of them, unless told otherwise). */
  constructor(project: Project, shown: (p: Profile) => boolean = () => true, withPost: (x: Post) => boolean = () => true) {
    for (const c of project.categories) this.categories.set(c.id, c);
    for (const p of project.profiles) {
      if (!shown(p)) continue;
      this.nodes.set(p.id, p);
      this.adjacency.set(p.id, new Set());
    }
    for (const { source, target, manual } of project.follows) {
      if (!this.nodes.has(source) || !this.nodes.has(target)) continue;
      this.followSet.add(followKey(source, target));
      if (manual) this.noted.add(followKey(source, target));
      this.adjacency.get(source)!.add(target);
      this.adjacency.get(target)!.add(source);
    }
    for (const post of project.posts) {
      if (!withPost(post)) continue;
      const id = postNodeId(post.id);
      const near = new Set<string>();
      this.nodes.set(id, postNode(post));
      this.adjacency.set(id, near);
      // Its author, when already on the map, and those who reposted it.
      const author = post.author.toLowerCase();
      for (const p of project.profiles) if (author && this.nodes.has(p.id) && p.username.toLowerCase() === author) near.add(p.id);
      for (const p of post.people) if (this.nodes.has(p)) near.add(p);
      for (const p of near) this.adjacency.get(p)!.add(id);
    }
  }

  has(id: string): boolean {
    return this.nodes.has(id);
  }
  get(id: string): GraphNode | undefined {
    return this.nodes.get(id);
  }
  neighbors(id: string): Set<string> {
    return this.adjacency.get(id) ?? new Set();
  }
  /** Whether `a` follows `b`, as far as the project knows. */
  follows(a: string, b: string): boolean {
    return this.followSet.has(followKey(a, b));
  }
  /** Whether that `a` follows `b` was noted by the person, not said by X. */
  isNoted(a: string, b: string): boolean {
    return this.noted.has(followKey(a, b));
  }
  /** How much of the connection between two profiles was noted by the person. */
  notedBetween(a: string, b: string): 'all' | 'part' | null {
    const own = [this.isNoted(a, b), this.isNoted(b, a)].filter(Boolean).length;
    if (!own) return null;
    return own === [this.follows(a, b), this.follows(b, a)].filter(Boolean).length ? 'all' : 'part';
  }
  /** The shortest way between two dots, both included, whoever follows whom. Null when nothing joins them yet. */
  path(from: string, to: string): string[] | null {
    if (!this.nodes.has(from) || !this.nodes.has(to)) return null;
    const before = new Map<string, string | null>([[to, null]]);
    // Searched from the end, so following `before` reads forwards.
    for (const id of before.keys()) {
      if (id === from) break;
      for (const nb of this.neighbors(id)) if (!before.has(nb)) before.set(nb, id);
    }
    if (!before.has(from)) return null;
    const way: string[] = [];
    for (let at: string | null | undefined = from; at; at = before.get(at)) way.push(at);
    return way;
  }
  /** The posts it reposted. */
  repostedBy(id: string): GraphNode[] {
    return [...this.neighbors(id)].flatMap((nb) => {
      const n = this.nodes.get(nb);
      return n?.post?.people.includes(id) ? [n] : [];
    });
  }
  /** The posts it wrote or reposted. */
  postsOf(id: string): GraphNode[] {
    return [...this.neighbors(id)].flatMap((nb) => (this.nodes.get(nb)?.post ? [this.nodes.get(nb)!] : []));
  }
  /** Its categories, always in the project's order. */
  categoriesOf(id: string): Category[] {
    const own = this.nodes.get(id)?.categories;
    return own?.length ? [...this.categories.values()].filter((c) => own.includes(c.id)) : [];
  }
  /** The first one: it decides the slice of the circle a profile goes in. */
  categoryOf(id: string): Category | undefined {
    return this.categoriesOf(id)[0];
  }
  degree(id: string): number {
    return this.neighbors(id).size;
  }
}
