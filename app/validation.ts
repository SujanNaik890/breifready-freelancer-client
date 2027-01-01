type Project = {
  id: string;
  version: number;
  approvals: string[];
  rows: { status: string; quote: string; answer: string }[];
  tasks: { title: string; state: number }[];
  name: string;
  body: string;
  due: string;
  history: Project[];
  change?: string;
  cancel: boolean;
  paid?: boolean;
};
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const core = (p: Project) => [
  p.body,
  p.rows,
  p.due,
  p.tasks.map((t) => t.title),
];
export function validChanges(previous: Project[], next: Project[]) {
  try {
    const old = new Map(previous.map((p) => [p.id, p]));
    if (
      !next.length ||
      next.length > 300 ||
      new Set(next.map((p) => p.id)).size !== next.length
    )
      return false;
    for (const p of next) {
      const prior = old.get(p.id);
      if (
        !p.id ||
        !p.body?.trim() ||
        !p.name?.trim() ||
        p.rows.length !== 8 ||
        !p.tasks.length ||
        p.tasks.some((t) => !t.title.trim() || ![0, 1, 2].includes(t.state))
      )
        return false;
      if (
        p.approvals.length > 2 ||
        !eq(p.approvals, ["Freelancer", "Client"].slice(0, p.approvals.length))
      )
        return false;
      if (
        p.approvals.length &&
        p.rows.some(
          (r) => r.status !== "Confirmed" || (!r.quote && !r.answer.trim()),
        )
      )
        return false;
      if (p.approvals.length < 2 && p.tasks.some((t) => t.state !== 0))
        return false;
      if (p.paid && p.tasks.some((t) => t.state !== 2)) return false;
      if (!prior) {
        if (p.version !== 1 || p.approvals.length || p.history.length)
          return false;
        continue;
      }
      old.delete(p.id);
      if (p.version === prior.version) {
        if (
          !eq(core(p), core(prior)) ||
          p.name !== prior.name ||
          !eq(prior.history, p.history)
        )
          return false;
        const added = p.approvals.length - prior.approvals.length;
        if (added < 0 || added > 1 || (added && (prior.cancel || prior.change)))
          return false;
        if (
          p.tasks.some((t, i) => Math.abs(t.state - prior.tasks[i].state) > 1)
        )
          return false;
      } else {
        const h = p.history[p.history.length - 1];
        if (
          prior.cancel ||
          p.version !== prior.version + 1 ||
          p.approvals.length ||
          !eq(prior.history, p.history.slice(0, -1)) ||
          !eq(core(prior), core(h)) ||
          !eq(prior.approvals, h.approvals) ||
          h.version !== prior.version
        )
          return false;
      }
    }
    return old.size === 0;
  } catch {
    return false;
  }
}
