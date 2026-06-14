/** Distinct colors for object classes. Class colors rotate through this palette. */
export const CLASS_COLORS = [
  "#e6194c", // red
  "#4363d8", // blue
  "#3cb44b", // green
  "#f58231", // orange
  "#911eb4", // purple
  "#008080", // teal
  "#f032e6", // magenta
] as const;

/** Color for a class index, rotating through the palette. */
export function colorForClass(classId: number): string {
  return CLASS_COLORS[((classId % CLASS_COLORS.length) + CLASS_COLORS.length) % CLASS_COLORS.length];
}
