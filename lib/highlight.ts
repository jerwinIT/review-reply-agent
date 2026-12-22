export interface Segment {
  text: string;
  marked: boolean;
}

/** Splits text into marked and unmarked runs. Overlapping phrases merge into one mark. */
export function highlight(text: string, phrases: string[]): Segment[] {
  const marked = new Array<boolean>(text.length).fill(false);
  for (const phrase of phrases) {
    if (!phrase) continue;
    for (let at = text.indexOf(phrase); at !== -1; at = text.indexOf(phrase, at + phrase.length))
      marked.fill(true, at, at + phrase.length);
  }
  const segments: Segment[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = segments.at(-1);
    if (last && last.marked === marked[i]) last.text += text[i];
    else segments.push({ text: text[i], marked: marked[i] });
  }
  return segments;
}
