/** A pretend one with the same calls as index.ts, for trying the page in a browser. */
const inside = new Map<string, string>();
export const healthConnect = {
  isAvailable: () => true,
  save: async (entries: { id: string; kind: string }[]) => entries.forEach(({ id, kind }) => inside.set(id, kind)),
  remove: async (_kind: string, ids: string[]) => ids.forEach((id) => inside.delete(id)),
  clear: async (kind: string) => inside.forEach((other, id) => other === kind && inside.delete(id)),
  read: async () => [],
  openSettings: () => console.log(`${inside.size} things in Health Connect`),
};
