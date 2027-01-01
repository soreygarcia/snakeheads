import type { GraphIndex } from '../graph/graph';
import type { Advice } from './advice';
import type { Project } from './model';
import { leanOf, startingPoints } from './patterns';

/**
 * Who is worth a place on the map: those that shine, those the person did
 * something with, and whoever joins the accounts looked into. The rest stay in
 * the project, one click away.
 */
export function notableIds(project: Project, advice: Map<string, Advice>, suggested: Set<string>, graph: GraphIndex): Set<string> {
  const starts = startingPoints(project).map((s) => s.id);
  const keep = new Set([...starts, ...suggested]);
  if (project.head) keep.add(project.head);
  for (const p of project.profiles) {
    const lean = leanOf(p);
    // Following many isn't enough for an account that nobody follows or that never posted.
    const shines = lean === 'followed' || (lean === 'follows' && !!p.followers && p.posts !== 0);
    const joins = advice.get(p.id)?.look.some((r) => r.kind === 'joins');
    if (shines || joins || p.starred || p.categories.length || p.notes.trim()) keep.add(p.id);
  }
  for (const f of project.follows) if (f.manual) keep.add(f.source).add(f.target);
  // Without those in between, two accounts that are joined would look loose.
  if (project.head) for (const id of starts) for (const step of graph.path(id, project.head) ?? []) keep.add(step);
  return keep;
}
