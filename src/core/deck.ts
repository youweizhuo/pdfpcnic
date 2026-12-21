import { badLength, hasLength, readNote, readOldNote } from "./pace.ts";
import type { PdfpcFile, PdfpcPage } from "./pdfpc.ts";

/** Where a link on a slide leads: a page of the deck, a web page, or a PDF named action (NextPage, GoBack…). */
export type LinkTarget = { page: number } | { url: string } | { action: string };

/** A link on a page: its box, in fractions of the page from its top left, and where it leads. */
export interface Link {
  x: number;
  y: number;
  width: number;
  height: number;
  to: LinkTarget;
}

/** What the PDF engine reads from a page. */
export interface PageInfo {
  /** Size in PDF points, rotation applied. */
  width: number;
  height: number;
  /** The PDF's page label, if it has one. */
  label: string | null;
  /** Text of the page's note annotations (sticky notes, highlights), which pdfpc takes for notes. */
  note: string;
  links: Link[];
}

/** An entry at the top of the PDF's outline (its bookmarks): its title and the page it opens. */
export interface OutlineEntry {
  title: string;
  page: number;
}

/** A section of the talk, from the PDF's outline: its title and the slide it starts on. */
export interface Section {
  title: string;
  slide: number;
}

export interface Page {
  index: number;
  /** PDF page label, or the page number when the PDF has none. */
  label: string;
  /** The logical slide this page belongs to (pdfpc's "user slide"). */
  slide: number;
  /** 0-based reveal step inside its slide. */
  step: number;
  forcedOverlay?: boolean;
  hidden: boolean;
  note: string;
  /** Planned seconds from here on, from the note's length; null for a page that goes on with the step before: a hidden one has none, and a note repeated on a slide's steps counts once. */
  seconds: number | null;
  links: Link[];
  /** Size in PDF points, rotation applied. */
  width: number;
  height: number;
}

export interface Deck {
  name: string;
  pages: Page[];
  /** Page indices of each logical slide. */
  slides: number[][];
  /** Running slide count at each slide. An unnumbered divider keeps the previous count. */
  numbers: number[];
  /** Last slide of the talk proper; later ones are backup. */
  endSlide: number;
  savedSlide: number | null;
  /** Minutes, 0 when the talk has no set length. */
  duration: number;
  startTime?: string;
  endTime?: string;
  markdown: boolean;
  noteFontSize?: number;
  /** Sections from the PDF's outline, in order; none when it only names slides. */
  sections: Section[];
  warnings: string[];
}

/** The number to show, or null for a slide on which the counter was frozen. */
export function slideNumber(deck: Pick<Deck, "numbers">, slide: number): number | null {
  return deck.numbers[slide] === deck.numbers[slide - 1] ? null : deck.numbers[slide];
}

/** Refer to unnumbered slides by their PDF page. */
export function slideRef(deck: Deck, slide: number): string {
  const number = slideNumber(deck, slide);
  return number === null ? `page ${deck.slides[slide][0] + 1}` : `slide ${number}`;
}

/** Puts a PDF's pages, its outline and its `.pdfpc` file together into slides, as pdfpc does. */
export function buildDeck(name: string, info: PageInfo[], meta: PdfpcFile | null, outline: OutlineEntry[] = []): Deck {
  const n = info.length;
  const label = (i: number) => info[i].label || String(i + 1);

  // Touying can freeze the counter on an outline. The label repeats, but
  // overlay restarts at zero. Resolve that before locating notes by label.
  const overlays = new Map<number, number>();
  for (const p of meta?.pages ?? []) {
    if (p.idx < n && p.label === label(p.idx) && p.overlay !== undefined) overlays.set(p.idx, p.overlay);
  }
  // A bookmark by itself can point into a genuine reveal. Look for links
  // to several bookmarked pages that also repeat the preceding label.
  const sections = new Set(outline.map((entry) => entry.page).filter((i) => i > 0 && i < n && label(i) === label(i - 1)));
  const run: number[] = [];
  for (let i = 0; i < n; i++) {
    run[i] = 0;
    if (i === 0 || label(i) !== label(i - 1)) continue;
    const overlay = overlays.get(i);
    if (overlay === 0) continue;
    if (overlay === undefined && linksToSections(info[i], sections) && !linksToSections(info[i - 1], sections)) continue;
    run[i] = run[i - 1] + 1;
  }

  const warnings: string[] = [];
  const forced = new Set<number>();
  const hidden = new Set<number>();
  const notes = new Map<number, string>();
  let unplaced = 0;
  for (const p of meta?.pages ?? []) {
    const i = locate(p, n, label, run);
    if (i === null) {
      unplaced++;
      continue;
    }
    if (p.forcedOverlay) forced.add(i);
    if (p.hidden) hidden.add(i);
    if (p.note) notes.set(i, p.note);
  }
  if (unplaced) warnings.push(`${unplaced} pages in the .pdfpc file are past the end of the PDF. Do the two files match?`);

  // A divider gets a slide of its own for navigation, notes and timing.
  const pages: Page[] = [];
  const slides: number[][] = [];
  const numbers: number[] = [];
  // pdfpc lets notes embedded in the PDF win over the .pdfpc file.
  const raw = info.map((p, i) => p.note || notes.get(i) || "");
  const read = raw.some(hasLength) ? readNote : readOldNote;
  let said = new Set<string>();
  let badTags = new Set<string>();
  let prev: string | null = null;
  for (let i = 0; i < n; i++) {
    const divider = i > 0 && run[i] === 0 && label(i) === label(i - 1);
    if (slides.length === 0 || ((label(i) !== prev || divider) && !forced.has(i))) {
      const count = numbers.at(-1) ?? 0;
      numbers.push(label(i) === prev ? count : count + 1);
      slides.push([]);
      said = new Set();
      badTags = new Set();
      prev = label(i);
    }
    const slide = slides.length - 1;
    const { seconds, note, said: saying } = read(raw[i]);
    if (seconds === null && !hidden.has(i)) {
      const bad = badLength(raw[i]);
      if (bad && !badTags.has(bad)) {
        badTags.add(bad);
        const where = slideNumber({ numbers }, slide) === null ? `Page ${i + 1}` : `Slide ${numbers[slide]}`;
        warnings.push(`${where}'s note opens with "${bad}", which wasn't read as a length (use [36s], [2m], [1.5min], [1m30s] or [1:30]).`);
      }
    }
    const counts = seconds !== null && !hidden.has(i) && !said.has(saying);
    if (counts) said.add(saying);
    pages.push({
      index: i,
      label: label(i),
      slide,
      step: slides[slide].length,
      ...(forced.has(i) ? { forcedOverlay: true } : {}),
      hidden: hidden.has(i),
      note,
      seconds: counts ? seconds : null,
      links: info[i].links,
      width: info[i].width,
      height: info[i].height,
    });
    slides[slide].push(i);
  }

  const last = slides.length - 1;
  // The .pdfpc file indexes numbered slides, excluding frozen dividers.
  const resolveSlide = (s: number | undefined) => {
    if (s === undefined) return undefined;
    const slide = numbers.indexOf(s + 1);
    return slide < 0 ? last : slide;
  };
  return {
    name,
    pages,
    slides,
    numbers,
    endSlide: resolveSlide(meta?.endSlide) ?? last,
    savedSlide: resolveSlide(meta?.savedSlide) ?? null,
    duration: meta?.duration ?? 0,
    startTime: meta?.startTime,
    endTime: meta?.endTime,
    markdown: !meta?.disableMarkdown,
    noteFontSize: meta?.noteFontSize,
    sections: sectionsOf(outline, pages, slides.length),
    warnings,
  };
}

/** With only a PDF, look for an outline linking to multiple distinct bookmarks. */
function linksToSections(page: PageInfo, sections: Set<number>): boolean {
  let first: number | undefined;
  for (const { to } of page.links) {
    if (!("page" in to) || !sections.has(to.page)) continue;
    if (first !== undefined && first !== to.page) return true;
    first = to.page;
  }
  return false;
}

/**
 * The outline's top level as sections, each starting at the slide its page
 * is on. An outline with an entry for every other slide or more names slides
 * rather than grouping them, as the demo's titles do: no sections.
 */
export function sectionsOf(outline: OutlineEntry[], pages: Page[], slides: number): Section[] {
  if (outline.length * 2 > slides) return [];
  const sections: Section[] = [];
  for (const { title, page } of outline) {
    const slide = pages[page]?.slide;
    if (slide === undefined || !title.trim() || slide <= (sections.at(-1)?.slide ?? -1)) continue;
    sections.push({ title: title.trim(), slide });
  }
  return sections;
}

/** Finds the page a .pdfpc entry describes, as pdfpc does: by index if the label agrees, else by label. */
function locate(p: PdfpcPage, n: number, label: (i: number) => string, run: number[]): number | null {
  const overlay = p.overlay ?? 0;
  if (p.label !== undefined) {
    if (p.idx < n && label(p.idx) === p.label && run[p.idx] === overlay) return p.idx;
    for (let i = 0; i < n; i++) {
      if (label(i) === p.label && run[i] === overlay) return i;
    }
  }
  return p.idx < n ? p.idx : null;
}
