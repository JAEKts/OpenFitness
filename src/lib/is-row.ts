/**
 * Whether a long list asks for a row with an item in it. When the list changes while it's being drawn, such as
 * while you type in its search box, React Native can ask for a row with what was in that place before, and that
 * can be a whole section. The right item follows at once, so until then the row stays empty.
 */
export const isRow = <T extends object>(item: T | null | undefined): item is T => item != null && !('data' in item);
