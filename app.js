const STORAGE_KEY = "sat-question-bank-progress-v1";
const QUESTION_SOURCE = "./data/questions.json";

const els = {
  stats: document.getElementById("stats"),
  searchInput: document.getElementById("searchInput"),
  topicFilter: document.getElementById("topicFilter"),
  difficultyFilter: document.getElementById("difficultyFilter"),
  statusFilter: document.getElementById("statusFilter"),
  sortFilter: document.getElementById("sortFilter"),
  resultCount: document.getElementById("resultCount"),
  questionList: document.getElementById("questionList"),
  activeQuestion: document.getElementById("activeQuestion"),
  importBtn: document.getElementById("importBtn"),
  exportBtn: document.getElementById("exportBtn"),
  fileInput: document.getElementById("fileInput"),
  templateFileInput: document.getElementById("templateFileInput"),
  shuffleBtn: document.getElementById("shuffleBtn"),
  prevBtn: document.getElementById("prevBtn"),
  nextBtn: document.getElementById("nextBtn"),
};

const state = {
  questions: [],
  filtered: [],
  activeId: null,
  showAnswer: false,
  search: "",
  topic: "all",
  difficulty: "all",
  status: "all",
  sort: "recommended",
  progress: loadProgress(),
};

init().catch((error) => {
  console.error(error);
  els.activeQuestion.innerHTML = `<p class="empty">Something went wrong loading the app.</p>`;
});

async function init() {
  bindEvents();
  const questions = await loadQuestions();
  state.questions = questions.length ? questions : [];
  state.filtered = state.questions.slice();
  state.activeId = state.questions[0]?.id ?? null;
  populateFilters();
  syncFilterLabels();
  render();
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.search = els.searchInput.value.trim().toLowerCase();
    filterAndRender();
  });

  els.topicFilter.addEventListener("change", () => {
    state.topic = els.topicFilter.value;
    filterAndRender();
  });

  els.difficultyFilter.addEventListener("change", () => {
    state.difficulty = els.difficultyFilter.value;
    filterAndRender();
  });

  els.statusFilter.addEventListener("change", () => {
    state.status = els.statusFilter.value;
    filterAndRender();
  });

  els.sortFilter.addEventListener("change", () => {
    state.sort = els.sortFilter.value;
    filterAndRender();
  });

  els.importBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", handleFileImport);
  els.templateFileInput.addEventListener("change", handleFileImport);

  els.exportBtn.addEventListener("click", exportProgress);
  els.shuffleBtn.addEventListener("click", shuffleActiveQuestion);
  els.prevBtn.addEventListener("click", () => moveActive(-1));
  els.nextBtn.addEventListener("click", () => moveActive(1));
}

async function loadQuestions() {
  try {
    const response = await fetch(QUESTION_SOURCE, { cache: "no-store" });
    if (!response.ok) {
      return [];
    }
    const raw = await response.json();
    return normalizeQuestions(raw);
  } catch {
    return [];
  }
}

function normalizeQuestions(raw) {
  const source = Array.isArray(raw) ? raw : Array.isArray(raw?.questions) ? raw.questions : [];

  return source
    .map((question, index) => {
      const choices = Array.isArray(question.choices)
        ? question.choices.map((choice) => String(choice))
        : [];
      const correctIndex = normalizeAnswer(question.answer, choices.length);
      const id = String(question.id ?? `q-${index + 1}`);
      return {
        id,
        order: Number.isFinite(question.order) ? question.order : index + 1,
        section: String(question.section ?? question.subject ?? "SAT"),
        topic: String(question.topic ?? "General"),
        skill: String(question.skill ?? question.category ?? ""),
        difficulty: String(question.difficulty ?? "medium").toLowerCase(),
        prompt: String(question.prompt ?? question.question ?? ""),
        choices,
        correctIndex,
        explanation: String(question.explanation ?? ""),
        page: String(question.page ?? question.sourcePage ?? ""),
        tags: Array.isArray(question.tags) ? question.tags.map(String) : [],
        passage: String(question.passage ?? ""),
      };
    })
    .filter((question) => question.prompt || question.choices.length);
}

function normalizeAnswer(answer, choiceCount) {
  if (typeof answer === "number" && answer >= 0 && answer < choiceCount) {
    return answer;
  }

  if (typeof answer === "string") {
    const trimmed = answer.trim().toUpperCase();
    if (/^[A-D]$/.test(trimmed)) {
      return trimmed.charCodeAt(0) - 65;
    }

    const parsed = Number(trimmed);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= choiceCount) {
      return parsed - 1;
    }
  }

  return -1;
}

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}

function populateFilters() {
  const topics = uniqueValues(state.questions.map((question) => question.topic)).sort();
  const difficulties = uniqueValues(state.questions.map((question) => question.difficulty));

  fillSelect(els.topicFilter, ["all", ...topics]);
  fillSelect(els.difficultyFilter, ["all", ...difficulties]);
  fillSelect(els.statusFilter, ["all", "new", "review", "mastered", "favorite"]);
  fillSelect(els.sortFilter, ["recommended", "order", "topic", "difficulty"]);
}

function fillSelect(select, values) {
  const current = select.value || "all";
  select.innerHTML = values
    .map((value) => {
      const label = value === "all" ? "All" : labelize(value);
      return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
    })
    .join("");

  if (values.includes(current)) {
    select.value = current;
  } else {
    select.value = values[0];
  }
}

function labelize(value) {
  return String(value)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function syncFilterLabels() {
  els.searchInput.value = state.search;
  els.topicFilter.value = state.topic;
  els.difficultyFilter.value = state.difficulty;
  els.statusFilter.value = state.status;
  els.sortFilter.value = state.sort;
}

function filterAndRender() {
  const next = state.questions.filter((question) => matchesSearch(question) && matchesFilters(question));
  state.filtered = sortQuestions(next);

  if (!state.filtered.some((question) => question.id === state.activeId)) {
    state.activeId = state.filtered[0]?.id ?? null;
    state.showAnswer = false;
  }

  render();
}

function matchesSearch(question) {
  if (!state.search) {
    return true;
  }

  const haystack = [
    question.prompt,
    question.topic,
    question.skill,
    question.section,
    question.explanation,
    question.page,
    question.tags.join(" "),
    question.choices.join(" "),
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(state.search);
}

function matchesFilters(question) {
  const progress = getProgress(question.id);
  const status = progress.status || "new";

  if (state.topic !== "all" && question.topic !== state.topic) {
    return false;
  }

  if (state.difficulty !== "all" && question.difficulty !== state.difficulty) {
    return false;
  }

  if (state.status !== "all") {
    if (state.status === "favorite") {
      return progress.favorite === true;
    }
    if (state.status !== status) {
      return false;
    }
  }

  return true;
}

function sortQuestions(questions) {
  const copy = questions.slice();
  switch (state.sort) {
    case "topic":
      return copy.sort((a, b) => a.topic.localeCompare(b.topic) || a.order - b.order);
    case "difficulty":
      return copy.sort((a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty) || a.order - b.order);
    case "order":
      return copy.sort((a, b) => a.order - b.order);
    default:
      return copy.sort((a, b) => progressPriority(b.id) - progressPriority(a.id) || a.order - b.order);
  }
}

function difficultyRank(value) {
  return ({ easy: 1, medium: 2, hard: 3 }[value] ?? 4);
}

function progressPriority(id) {
  const progress = getProgress(id);
  return (progress.favorite ? 3 : 0) + (progress.status === "mastered" ? 2 : progress.status === "review" ? 1 : 0) + (progress.attempts || 0) * 0.01;
}

function render() {
  renderStats();
  renderQuestionList();
  renderActiveQuestion();
  updateNavButtons();
}

function renderStats() {
  const total = state.questions.length;
  const mastered = state.questions.filter((question) => getProgress(question.id).status === "mastered").length;
  const review = state.questions.filter((question) => getProgress(question.id).status === "review").length;
  const favorites = state.questions.filter((question) => getProgress(question.id).favorite).length;
  const accuracy = calculateAccuracy();

  els.stats.innerHTML = [
    { label: "Questions", value: total },
    { label: "Mastered", value: mastered },
    { label: "In Review", value: review },
    { label: "Accuracy", value: `${accuracy}%` },
  ]
    .map(
      (item) => `
        <article class="stat">
          <div class="stat-label">${escapeHtml(item.label)}</div>
          <div class="stat-value">${escapeHtml(String(item.value))}</div>
        </article>
      `
    )
    .join("");

  const favoriteSummary = document.querySelector(".hero .lede");
  if (favoriteSummary) {
    favoriteSummary.textContent = total
      ? `Search, filter, quiz, and track progress across ${total} questions. ${favorites} starred for quick review, ${mastered} already mastered.`
      : "Import a question bank to begin. You can load a JSON file directly or generate one from the PDF with the extractor.";
  }
}

function calculateAccuracy() {
  const attempts = state.questions.reduce((sum, question) => sum + (getProgress(question.id).attempts || 0), 0);
  const correct = state.questions.reduce((sum, question) => sum + (getProgress(question.id).correct || 0), 0);
  if (!attempts) {
    return 0;
  }
  return Math.round((correct / attempts) * 100);
}

function renderQuestionList() {
  els.resultCount.textContent = `${state.filtered.length} question${state.filtered.length === 1 ? "" : "s"}`;

  if (!state.filtered.length) {
    const emptyMessage = state.questions.length
      ? "No questions match these filters. Try a broader search or import a bank."
      : "No questions are loaded yet. Import the JSON export from the PDF to begin studying.";
    els.questionList.innerHTML = `
      <div class="question-card" style="cursor: default;">
        <p class="empty">${escapeHtml(emptyMessage)}</p>
      </div>
    `;
    return;
  }

  els.questionList.innerHTML = state.filtered
    .map((question) => {
      const progress = getProgress(question.id);
      const statusBadge = progressBadge(progress);
      const favoriteBadge = progress.favorite ? `<span class="badge warn">Starred</span>` : "";
      const excerpt = question.prompt.length > 240 ? `${question.prompt.slice(0, 240)}...` : question.prompt;

      return `
        <article class="question-card ${question.id === state.activeId ? "active" : ""}" data-id="${escapeHtml(question.id)}">
          <div class="topline">
            <div class="question-title">
              <span>#${escapeHtml(String(question.order))}</span>
              <span>${escapeHtml(question.topic)}</span>
            </div>
            <div class="meta-row">${statusBadge}${favoriteBadge}</div>
          </div>
          <p class="prompt clamped">${escapeHtml(excerpt)}</p>
          <div class="meta-row">
            <span class="badge">${escapeHtml(question.difficulty)}</span>
            ${question.skill ? `<span class="badge">${escapeHtml(question.skill)}</span>` : ""}
            ${question.page ? `<span class="badge">Page ${escapeHtml(question.page)}</span>` : ""}
          </div>
        </article>
      `;
    })
    .join("");

  els.questionList.querySelectorAll(".question-card[data-id]").forEach((card) => {
    card.addEventListener("click", () => {
      state.activeId = card.dataset.id;
      state.showAnswer = false;
      render();
      scrollActiveIntoView();
    });
  });
}

function progressBadge(progress) {
  if (progress.status === "mastered") {
    return `<span class="badge good">Mastered</span>`;
  }
  if (progress.status === "review") {
    return `<span class="badge warn">Review</span>`;
  }
  return `<span class="badge">New</span>`;
}

function renderActiveQuestion() {
  const question = state.questions.find((item) => item.id === state.activeId);
  if (!question) {
    els.activeQuestion.innerHTML = `<p class="empty">Load a question bank to start studying.</p>`;
    return;
  }

  const progress = getProgress(question.id);
  const selectedCorrect = state.showAnswer && question.correctIndex >= 0;
  const selectedExplanation = state.showAnswer ? question.explanation || "No explanation provided yet." : "";

  els.activeQuestion.innerHTML = `
    <div class="study-question">
      <div class="study-header">
        <div>
          <div class="meta-row">
            <span class="badge">${escapeHtml(question.section)}</span>
            <span class="badge">${escapeHtml(question.topic)}</span>
            <span class="badge">${escapeHtml(question.difficulty)}</span>
            ${question.page ? `<span class="badge">Page ${escapeHtml(question.page)}</span>` : ""}
          </div>
          <h3>${escapeHtml(question.prompt || `Question ${question.order}`)}</h3>
        </div>
      </div>

      ${question.passage ? `<div class="explanation">${escapeHtml(question.passage)}</div>` : ""}

      <div class="choices">
        ${question.choices
          .map((choice, index) => {
            const classes = ["choice"];
            if (state.showAnswer && index === question.correctIndex) classes.push("correct");
            if (state.showAnswer && index !== question.correctIndex && progress.lastSelectedIndex === index) classes.push("incorrect");
            return `<div class="${classes.join(" ")}">${String.fromCharCode(65 + index)}. ${escapeHtml(choice)}</div>`;
          })
          .join("")}
      </div>

      <div class="study-actions">
        <button class="primary" data-action="toggle-answer">${state.showAnswer ? "Hide answer" : "Reveal answer"}</button>
        <button class="secondary" data-action="mark-correct">I got it</button>
        <button class="secondary" data-action="mark-review">Need review</button>
        <button class="ghost" data-action="toggle-favorite">${progress.favorite ? "Unstar" : "Star"}</button>
      </div>

      <div class="explanation ${state.showAnswer ? "" : "hidden"}">
        <strong>${selectedCorrect ? "Correct answer" : "Answer hidden"}</strong>
        <div style="margin-top: 8px;">${selectedExplanation ? escapeHtml(selectedExplanation) : "Add an explanation to the JSON if you want richer study feedback."}</div>
      </div>

      <label>
        <span class="stat-label" style="display:block; margin-bottom: 8px;">Personal note</span>
        <textarea class="question-note" data-action="note" placeholder="Write a quick reminder or trap to avoid...">${escapeHtml(progress.note || "")}</textarea>
      </label>
    </div>
  `;

  els.activeQuestion.querySelectorAll("[data-action]").forEach((element) => {
    const action = element.dataset.action;
    if (action === "toggle-answer") {
      element.addEventListener("click", () => {
        state.showAnswer = !state.showAnswer;
        renderActiveQuestion();
      });
    }
    if (action === "mark-correct") {
      element.addEventListener("click", () => {
        updateProgress(question.id, {
          status: "mastered",
          attempts: (progress.attempts || 0) + 1,
          correct: (progress.correct || 0) + 1,
          lastSelectedIndex: question.correctIndex,
        });
        state.showAnswer = true;
        filterAndRender();
      });
    }
    if (action === "mark-review") {
      element.addEventListener("click", () => {
        updateProgress(question.id, {
          status: "review",
          attempts: (progress.attempts || 0) + 1,
          lastSelectedIndex: progress.lastSelectedIndex ?? -1,
        });
        state.showAnswer = true;
        filterAndRender();
      });
    }
    if (action === "toggle-favorite") {
      element.addEventListener("click", () => {
        updateProgress(question.id, { favorite: !progress.favorite });
        render();
      });
    }
  });

  const noteField = els.activeQuestion.querySelector("[data-action='note']");
  if (noteField) {
    noteField.addEventListener("input", () => {
      updateProgress(question.id, { note: noteField.value });
    });
  }
}

function updateProgress(id, patch) {
  const current = getProgress(id);
  state.progress[id] = { ...current, ...patch };
  saveProgress();
}

function getProgress(id) {
  return state.progress[id] || { status: "new", favorite: false, attempts: 0, correct: 0, note: "", lastSelectedIndex: -1 };
}

function moveActive(delta) {
  if (!state.filtered.length) {
    return;
  }
  const currentIndex = state.filtered.findIndex((question) => question.id === state.activeId);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const nextIndex = (safeIndex + delta + state.filtered.length) % state.filtered.length;
  state.activeId = state.filtered[nextIndex].id;
  state.showAnswer = false;
  render();
  scrollActiveIntoView();
}

function shuffleActiveQuestion() {
  if (!state.filtered.length) {
    return;
  }
  const pick = state.filtered[Math.floor(Math.random() * state.filtered.length)];
  state.activeId = pick.id;
  state.showAnswer = false;
  render();
  scrollActiveIntoView();
}

function scrollActiveIntoView() {
  const activeCard = els.questionList.querySelector(".question-card.active");
  activeCard?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function updateNavButtons() {
  const enabled = state.filtered.length > 1;
  els.prevBtn.disabled = !enabled;
  els.nextBtn.disabled = !enabled;
}

function exportProgress() {
  const payload = {
    exportedAt: new Date().toISOString(),
    progress: state.progress,
    totalQuestions: state.questions.length,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "sat-question-bank-progress.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

async function handleFileImport(event) {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  const text = await file.text();
  const parsed = JSON.parse(text);
  const normalized = normalizeQuestions(parsed);
  if (!normalized.length) {
    alert("That file did not look like a question bank. Please import an array of question objects.");
    return;
  }

  state.questions = normalized;
  state.filtered = normalized.slice();
  state.activeId = normalized[0]?.id ?? null;
  state.showAnswer = false;
  populateFilters();
  filterAndRender();
  event.target.value = "";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
