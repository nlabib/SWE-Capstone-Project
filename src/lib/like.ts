/**
 * Escapes LIKE/ILIKE wildcards so text from a web page or a form matches
 * literally. Without it, an acronym such as "AI_%" would match every
 * conference whose acronym starts with "AI".
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
