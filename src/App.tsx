import { useEffect, useMemo, useState } from "react";
import {
  chapters as newChapters,
  type Chapter,
  type Section,
  type QuizQuestion,
} from "./data/curriculum";
import legacyData from "./data/legacy.json";

type LegacyTopic = {
  id: string;
  t: string;
  s: [string, string][];
  q: string[];
  p?: string[];
};
type LegacyFigure = [number, string, string];
type LegacyChapter = LegacyTopic[];
type TermMap = Record<string, string>;
type View = { chapter: number | null; target: string | null };

const legacy = legacyData as unknown as {
  chapters: LegacyChapter[];
  terms: Record<string, [string, string, string]>;
  chapterNames: string[];
  chapterRoman: string[];
  chapterOneFigures: LegacyFigure[][];
  chapterTwoFigures: LegacyFigure[][];
};
const names = [
  "Молекулярная биология",
  "Клеточная биология",
  ...newChapters.map((c) => c.title),
];
const romans = ["I", "II", ...newChapters.map((c) => c.roman)];

function getView(): View {
  const hash = window.location.hash;
  const m = hash.match(/^#chapter-(\d+)/);
  return { chapter: m ? Number(m[1]) : null, target: null };
}
function setChapter(n: number | null) {
  window.location.hash = n === null ? "#home" : `#chapter-${n}`;
}
function slug(id: string) {
  return `section-${id.replace(".", "-")}`;
}
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function randomizeQuestions(items: QuizQuestion[]): QuizQuestion[] {
  return shuffle(items).map((item) => {
    const pairs = shuffle(
      item.options.map((option, index) => ({ option, index })),
    );
    return {
      ...item,
      options: pairs.map((x) => x.option),
      answer: pairs.findIndex((x) => x.index === item.answer),
    };
  });
}
function legacyQuestions(raw: string[]): QuizQuestion[] {
  return raw
    .map((line) => {
      const parts = line.split("|");
      let question = parts.shift() ?? "";
      question = question.replace(/^[A-Za-z0-9_]+#/, "");
      const options = parts.slice(0, 4);
      return {
        q: question,
        options,
        answer: 0,
        explanation:
          "Правильный ответ указан в конспекте соответствующего раздела.",
      };
    })
    .filter((x) => x.options.length === 4);
}
function getNewChapter(n: number): Chapter | undefined {
  return newChapters.find((c) => c.number === n);
}
function legacyTerms(): TermMap {
  return Object.fromEntries(
    Object.entries(legacy.terms).map(([k, v]) => [k, v[1]]),
  );
}
const globalTerms = legacyTerms();
function buildFullTextbookContext() {
  const firstChapters = legacy.chapters.map((sections, index) => {
    const content = sections
      .map(
        (section) =>
          `${section.id}. ${section.t}\n` +
          section.s.map(([heading, text]) => `${heading}\n${text}`).join("\n"),
      )
      .join("\n\n");

    return `Глава ${legacy.chapterRoman[index]} — ${legacy.chapterNames[index]}\n${content}`;
  });

  const remainingChapters = newChapters.map((chapter) => {
    const content = chapter.sections
      .map(
        (section) =>
          `${section.id}. ${section.title}\n` +
          section.paragraphs.join("\n") +
          "\nТермины: " +
          Object.entries(section.terms ?? {})
            .map(([term, definition]) => `${term}: ${definition}`)
            .join("; "),
      )
      .join("\n\n");

    return `Глава ${chapter.roman} — ${chapter.title}\n${content}`;
  });

  return [...firstChapters, ...remainingChapters].join("\n\n");
}

const fullTextbookContext = buildFullTextbookContext();

function Term({ label, definition }: { label: string; definition: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={`term-wrap ${open ? "term-open" : ""}`}>
      <button
        type="button"
        className="term"
        aria-expanded={open}
        title={definition}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      <span className="term-popover" role="tooltip">
        <strong>{label}</strong>
        {definition}
      </span>
    </span>
  );
}
function renderPlain(text: string, terms: TermMap) {
  const keys = Object.keys(terms)
    .filter((k) => k.length > 1)
    .sort((a, b) => b.length - a.length);
  if (!keys.length) return text;
  const pattern = new RegExp(
    `(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi",
  );
  return text.split(pattern).map((part, i) => {
    const key = keys.find((k) => k.toLowerCase() === part.toLowerCase());
    return key ? (
      <Term key={`${i}-${key}`} label={part} definition={terms[key]} />
    ) : (
      part
    );
  });
}
function RichText({ text, terms }: { text: string; terms: TermMap }) {
  const parts = text.split(/(\[\[[^|\]]+(?:\|[^\]]+)?\]\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/);
        if (match) {
          const key = match[1],
            label = match[2] ?? key;
          const definition = terms[key] ?? globalTerms[key];
          return definition ? (
            <Term key={i} label={label} definition={definition} />
          ) : (
            label
          );
        }
        return <span key={i}>{renderPlain(part, terms)}</span>;
      })}
    </>
  );
}

function Quiz({ questions }: { questions: QuizQuestion[] }) {
  const [items, setItems] = useState(() => randomizeQuestions(questions));
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    setItems(randomizeQuestions(questions));
    setAnswers({});
    setSubmitted(false);
  }, [questions]);
  const score = items.reduce(
    (sum, item, i) => sum + (answers[i] === item.answer ? 1 : 0),
    0,
  );
  const reset = () => {
    setItems(randomizeQuestions(questions));
    setAnswers({});
    setSubmitted(false);
  };
  return (
    <section className="quiz" aria-label="Тест по теме">
      <div className="quiz-heading">
        <div>
          <span className="eyebrow">ПРОВЕРЬТЕ СЕБЯ</span>
          <h4>Тест по теме</h4>
        </div>
        <span className="question-count">{items.length} вопросов</span>
      </div>
      {items.map((item, i) => (
        <div className="question" key={`${i}-${item.q}`}>
          <p className="question-title">
            {i + 1}. {item.q}
          </p>
          <div className="options">
            {item.options.map((option, j) => {
              const selected = answers[i] === j,
                correct = item.answer === j;
              let cls = "option";
              if (submitted && correct) cls += " correct";
              else if (submitted && selected && !correct) cls += " incorrect";
              else if (selected) cls += " selected";
              return (
                <button
                  type="button"
                  key={j}
                  className={cls}
                  disabled={submitted}
                  onClick={() => setAnswers((v) => ({ ...v, [i]: j }))}
                >
                  <span className="option-letter">
                    {String.fromCharCode(65 + j)}
                  </span>
                  {option}
                  {submitted && correct ? (
                    <span className="answer-mark">✓</span>
                  ) : null}
                  {submitted && selected && !correct ? (
                    <span className="answer-mark">×</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {submitted ? <p className="explanation">{item.explanation}</p> : null}
        </div>
      ))}
      <div className="quiz-actions">
        {!submitted ? (
          <button
            className="primary-btn"
            onClick={() => setSubmitted(true)}
            disabled={Object.keys(answers).length !== items.length}
          >
            Проверить ответы
          </button>
        ) : (
          <>
            <div className="score">
              Результат: {score} из {items.length}
            </div>
            <button className="secondary-btn" onClick={reset}>
              Пройти ещё раз
            </button>
          </>
        )}
      </div>
      {!submitted ? (
        <p className="quiz-hint">
          Ответьте на все вопросы, чтобы увидеть результат и правильные ответы.
        </p>
      ) : null}
    </section>
  );
}

function AIHelper({ context, title }: { context: string; title: string }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || loading) return;
    setLoading(true);
    setError("");
    setAnswer("");
    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          context,
          title,
          textbookContext: fullTextbookContext,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error ?? "Не удалось получить ответ от AI API.");
      setAnswer(data.answer ?? "AI API вернул пустой ответ.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Неизвестная ошибка соединения.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="ai-helper">
      <div className="ai-title">
        <span className="ai-spark">✦</span>
        <div>
          <strong>ИИ-помощник по учебнику</strong>
          <small>
            ИИ ищет ответы по всему учебнику и дополняет их объяснениями.
          </small>
        </div>
      </div>
      <form onSubmit={ask} className="ai-form">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Задайте вопрос по теме…"
          aria-label="Вопрос ИИ-помощнику"
        />
        <button
          type="submit"
          className="secondary-btn"
          disabled={loading || !question.trim()}
        >
          {loading ? "Отправка…" : "Спросить"}
        </button>
      </form>
      {error ? (
        <p className="ai-error" role="alert">
          {error}
        </p>
      ) : null}
      {answer ? (
        <div className="ai-answer">
          <strong>Ответ</strong>
          <p>{answer}</p>
        </div>
      ) : null}
    </div>
  );
}

function SectionCard({
  section,
  terms,
  chapterNumber,
  legacyMode = false,
  legacyFigures = [],
}: {
  section: Section | LegacyTopic;
  terms: TermMap;
  chapterNumber: number;
  legacyMode?: boolean;
  legacyFigures?: LegacyFigure[];
}) {
  const isLegacy = legacyMode;
  const title = isLegacy
    ? (section as LegacyTopic).t
    : (section as Section).title;
  const id = section.id;
  const paragraphs = isLegacy
    ? (section as LegacyTopic).s.map((x) => ({ heading: x[0], text: x[1] }))
    : (section as Section).paragraphs.map((x, i) => ({ heading: "", text: x }));
  const questions = isLegacy
    ? legacyQuestions((section as LegacyTopic).q)
    : ((section as Section).quiz ?? []);
  const pageText = isLegacy ? "" : (section as Section).pages;
  const visuals = isLegacy
    ? legacyFigures.map((f) => ({
        src: `/images/legacy/${f[1]}.jpg`,
        caption: f[2],
        page: f[0],
      }))
    : ((section as Section).visuals ?? []);
  const context = paragraphs.map((p) => `${p.heading} ${p.text}`).join("\n\n");
  return (
    <article className="section-card" id={slug(id)}>
      <div className="section-top">
        <div>
          <span className="section-number">{id}</span>
          <h3>{title}</h3>
        </div>
        {pageText ? (
          <span className="page-ref">Страницы {pageText}</span>
        ) : null}
      </div>
      <div className="notes-content">
        {paragraphs.map((p, i) => (
          <div className="note-block" key={i}>
            {p.heading ? <h4>{p.heading}</h4> : null}
            <p>
              <RichText text={p.text} terms={terms} />
            </p>
          </div>
        ))}
      </div>
      {visuals.length > 0 ? (
        <div className="visual-grid">
          {visuals.map((v, i) => (
            <figure className="textbook-visual" key={i}>
              <a href={v.src} target="_blank" rel="noreferrer">
                <img src={v.src} alt={v.caption} />
              </a>
              <figcaption>
                {v.caption} <span>— стр. {v.page}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      <details className="test-details">
        <summary>Проверить знания · {questions.length} вопросов</summary>
        <Quiz questions={questions} />
      </details>
      <AIHelper context={context} title={`${id} ${title}`} />
    </article>
  );
}

function Home({ onOpen }: { onOpen: (n: number) => void }) {
  return (
    <>
      <header className="hero">
        <div className="hero-kicker">УЧЕБНЫЙ МАТЕРИАЛ · 10 КЛАСС</div>
        <h1>
          Биология
          <br />
          10 класс
        </h1>
        <hr />
        <p>
          Конспекты по учебнику, интерактивные термины, иллюстрации и тесты к
          каждой теме.
        </p>
        <div className="hero-meta">
          <span>7 глав учебника</span>
          <i /> <span>Тесты и термины</span>
          <i /> <span>Материал на русском</span>
        </div>
      </header>
      <main className="home-main">
        <div className="home-intro">
          <span className="eyebrow">СОДЕРЖАНИЕ</span>
          <h2>Выберите главу</h2>
         
        </div>
        <div className="chapter-grid">
          {names.map((name, i) => (
            <button
              className="chapter-card"
              key={i}
              onClick={() => onOpen(i + 1)}
            >
              <span className="chapter-index">ГЛАВА {romans[i]}</span>
              <strong>{name}</strong>
              <span className="chapter-description">
                {i < 2
                  ? `${legacy.chapters[i]?.length ?? 0} разделов с конспектами и тестами`
                  : `${getNewChapter(i + 1)?.sections.length ?? 0} разделов с конспектами и тестами`}
              </span>
              <span className="card-arrow">
                Открыть главу <b>→</b>
              </span>
            </button>
          ))}
        </div>
        <p className="chapter-note">
          В предоставленном PDF семь глав. Последняя глава учебника —
          «Эволюция».
        </p>
      </main>
    </>
  );
}

function ChapterPage({
  number,
  onBack,
}: {
  number: number;
  onBack: () => void;
}) {
  const legacyMode = number <= 2;
  const chapter = getNewChapter(number);
  const oldSections = legacyMode ? legacy.chapters[number - 1] : [];
  const sections = chapter?.sections ?? [];
  const title = names[number - 1] ?? "";
  const terms: TermMap = legacyMode
    ? globalTerms
    : Object.assign({}, ...sections.map((s) => s.terms ?? {}));
  const allSections = (legacyMode ? oldSections : sections) as (
    | Section
    | LegacyTopic
  )[];
  return (
    <main className="chapter-main">
      <button className="back-link" onClick={onBack}>
        ← Все главы
      </button>
      <header className="chapter-heading">
        <span className="eyebrow">ГЛАВА {romans[number - 1]}</span>
        <h1>{title}</h1>
        <p>
          {chapter?.intro ??
            "Конспекты и тесты по материалу первых глав исходного сайта."}
        </p>
      </header>
      <nav className="section-index" aria-label="Навигация по темам">
        {allSections.map((s) => (
          <button
            key={s.id}
            onClick={() =>
              document
                .getElementById(slug(s.id))
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            {s.id}
          </button>
        ))}
      </nav>
      {allSections.map((s, i) => (
        <SectionCard
          key={s.id}
          section={s}
          terms={terms}
          chapterNumber={number}
          legacyMode={legacyMode}
          legacyFigures={
            legacyMode
              ? number === 1
                ? legacy.chapterOneFigures[i]
                : legacy.chapterTwoFigures[i]
              : []
          }
        />
      ))}
      <div className="chapter-pagination">
        <button
          className="secondary-btn"
          onClick={() => setChapter(Math.max(1, number - 1))}
          disabled={number === 1}
        >
          ← Предыдущая
        </button>
        <button
          className="secondary-btn"
          onClick={() => setChapter(Math.min(7, number + 1))}
          disabled={number === 7}
        >
          Следующая глава →
        </button>
      </div>
    </main>
  );
}

export default function App() {
  const [view, setView] = useState<View>(() => getView());
  const [search, setSearch] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const fn = () => setView(getView());
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const results = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (query.length < 2) return [];
    const found: {
      chapter: number;
      id: string;
      title: string;
      snippet: string;
    }[] = [];
    for (let n = 1; n <= 7; n++) {
      const items =
        n <= 2 ? legacy.chapters[n - 1] : (getNewChapter(n)?.sections ?? []);
      for (const item of items ?? []) {
        const text =
          n <= 2
            ? (item as LegacyTopic).s.map((x) => x.join(" ")).join(" ")
            : (item as Section).paragraphs.join(" ");
        const title =
          n <= 2 ? (item as LegacyTopic).t : (item as Section).title;
        const termsText =
          n <= 2
            ? JSON.stringify(legacy.terms)
            : JSON.stringify((item as Section).terms ?? {});
        if (
          `${item.id} ${title} ${text} ${termsText}`
            .toLowerCase()
            .includes(query)
        ) {
          const idx = text.toLowerCase().indexOf(query);
          found.push({
            chapter: n,
            id: item.id,
            title,
            snippet:
              idx >= 0
                ? text.slice(
                    Math.max(0, idx - 65),
                    Math.min(text.length, idx + 130),
                  )
                : "Открыть раздел",
          });
        }
      }
    }
    return found.slice(0, 8);
  }, [search]);
  function openSearchResult(n: number, id: string) {
    setChapter(n);
    setSearch("");
    setShowResults(false);
    window.setTimeout(
      () =>
        document
          .getElementById(slug(id))
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      120,
    );
  }
  return (
    <div className="site-shell">
      <nav className="top-nav">
        <button className="brand" onClick={() => setChapter(null)}>
          Биология <span>10</span>
        </button>
        <div className="nav-links">
          {names.map((n, i) => (
            <button
              key={i}
              className={view.chapter === i + 1 ? "active" : ""}
              onClick={() => setChapter(i + 1)}
            >
              {romans[i]}
            </button>
          ))}
        </div>
        <div className="search-wrap">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShowResults(true);
            }}
            onFocus={() => setShowResults(true)}
            placeholder="Поиск термина или темы"
            aria-label="Поиск"
          />
          {showResults && search.trim().length >= 2 ? (
            <div className="search-results">
              {results.length ? (
                results.map((r, i) => (
                  <button
                    key={i}
                    onClick={() => openSearchResult(r.chapter, r.id)}
                  >
                    <strong>
                      {r.id} · {r.title}
                    </strong>
                    <small>
                      Глава {romans[r.chapter - 1]} · {r.snippet}
                    </small>
                  </button>
                ))
              ) : (
                <p>Ничего не найдено.</p>
              )}
            </div>
          ) : null}
        </div>
        <button
          className="theme-toggle"
          onClick={() => setDark((v) => !v)}
          aria-label="Переключить тему"
        >
          {dark ? "☼" : "☾"}
        </button>
      </nav>
      <div
        onClick={() => showResults && setShowResults(false)}
        className="page-content"
      >
        {view.chapter === null ? (
          <Home onOpen={(n) => setChapter(n)} />
        ) : (
          <ChapterPage
            number={Math.min(7, Math.max(1, view.chapter))}
            onBack={() => setChapter(null)}
          />
        )}
      </div>
     <footer className="site-footer">
  <div className="footer-main">
    <div className="footer-brand">
      <h2>Биология 10</h2>
      <p>Изучайте. Исследуйте. Открывайте.</p>
    </div>

    <div className="footer-author">
      <span className="footer-label">DESIGNED & DEVELOPED BY</span>
      <strong>Malika Djurayeva</strong>

      <a
        href="https://t.me/malikadjrv"
        target="_blank"
        rel="noreferrer"
        className="footer-telegram"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21.9 4.2 18.6 20c-.25 1.12-.9 1.4-1.82.88l-5.03-3.7-2.43 2.34c-.27.27-.5.5-1.02.5l.36-5.1 9.28-8.38c.4-.36-.09-.56-.62-.2L5.85 13.6.9 12.05c-1.08-.34-1.1-1.08.23-1.58L20.5 2.9c.9-.33 1.7.22 1.4 1.3Z" />
        </svg>
        <span>@malikadjrv</span>
      </a>
    </div>
  </div>

  <div className="footer-bottom">
    <span>© 2026 Malika Djurayeva</span>
    <span>All rights reserved.</span>
  </div>
</footer>
    </div>
  );
}
