import { chapters } from "../src/data/curriculum";
import legacy from "../src/data/legacy.json";

let errors = 0;
function fail(message: string) { console.error(`FAIL: ${message}`); errors++; }

const expectedRomans = ["III", "IV", "V", "VI", "VII"];
if (chapters.length !== 5) fail(`Expected textbook chapters III–VII (5 chapters), found ${chapters.length}`);
chapters.forEach((chapter, index) => {
  if (chapter.number !== index + 3 || chapter.roman !== expectedRomans[index]) {
    fail(`Unexpected chapter order at index ${index}: ${chapter.number}/${chapter.roman}`);
  }
  if (!chapter.sections.length) fail(`Chapter ${chapter.number} has no sections`);
  const ids = new Set<string>();
  for (const section of chapter.sections) {
    if (ids.has(section.id)) fail(`${section.id} is duplicated`);
    ids.add(section.id);
    if (!section.title.trim()) fail(`${section.id} has no title`);
    if (!section.paragraphs.length || section.paragraphs.some(p => !p.trim())) fail(`${section.id} has empty notes`);
    if (!section.quiz.length) fail(`${section.id} has no quiz`);
    for (const [index, item] of section.quiz.entries()) {
      if (!item.q.trim()) fail(`${section.id} question ${index + 1} has no prompt`);
      if (item.options.length !== 4) fail(`${section.id} question ${index + 1} does not have four options`);
      if (new Set(item.options).size !== 4) fail(`${section.id} question ${index + 1} has duplicate options`);
      if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.options.length) fail(`${section.id} question ${index + 1} has invalid answer index`);
      if (!item.explanation.trim()) fail(`${section.id} question ${index + 1} has no explanation`);
    }
    for (const visual of section.visuals ?? []) {
      if (!visual.src.startsWith("/images/textbook/")) fail(`${section.id} uses a non-textbook image path`);
    }
  }
});

for (const [chapterIndex, topics] of (legacy as any).chapters.entries()) {
  for (const topic of topics) {
    if (!topic.s?.length) fail(`Legacy chapter ${chapterIndex + 1}, ${topic.id} has no notes`);
    for (const [index, line] of topic.q.entries()) {
      const parts = line.split("|");
      const question = (parts.shift() ?? "").replace(/^[A-Za-z0-9_]+#/, "");
      const options = parts.slice(0, 4);
      if (!question || options.length !== 4) fail(`Legacy chapter ${chapterIndex + 1}, ${topic.id}, question ${index + 1} malformed`);
      if (new Set(options).size !== 4) fail(`Legacy chapter ${chapterIndex + 1}, ${topic.id}, question ${index + 1} has duplicate options`);
    }
  }
}

if (errors) {
  console.error(`Content validation failed: ${errors} issue(s)`);
  process.exit(1);
}
const sectionCount = chapters.reduce((n, chapter) => n + chapter.sections.length, 0);
const questionCount = chapters.reduce((n, chapter) => n + chapter.sections.reduce((s, section) => s + section.quiz.length, 0), 0);
console.log(`Content validation passed: ${chapters.length} new chapters, ${sectionCount} new sections, ${questionCount} new questions, plus legacy chapters I–II.`);
