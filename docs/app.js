(function () {
  const data = window.APP_DATA;
  const app = document.getElementById("app");
  const heroStats = document.getElementById("hero-stats");
  const pdfRuntime = {
    modulePromise: null,
    documentPromise: null,
    document: null,
    renderToken: 0,
    renderTask: null,
  };

  const STORAGE_KEYS = {
    done: "prijemni-math-done",
    notes: "prijemni-math-notes",
  };

  const state = {
    view: "home",
    selectedTestId: data.tests[0]?.id ?? null,
    selectedExamId: data.pastExams[0]?.id ?? null,
    testSearch: "",
    examSearch: "",
    topicFilter: "sve",
    examTopicFilter: "sve",
    miniMode: "solutions-only",
    miniExam: [],
    pdfModal: null,
    done: readStorage(STORAGE_KEYS.done, {}),
    notes: readStorage(STORAGE_KEYS.notes, {}),
  };

  const allTestItems = data.tests.flatMap((test) =>
    test.items.map((item) => ({
      ...item,
      groupId: test.id,
      groupTitle: test.title,
      sourceType: "test",
    }))
  );

  const allPastExamItems = data.pastExams.flatMap((exam) =>
    exam.items.map((item) => ({
      ...item,
      groupId: exam.id,
      groupTitle: exam.title,
      sourceType: "past-exam",
    }))
  );

  renderHeroStats();
  render();
  window.addEventListener("resize", debounce(() => {
    if (state.pdfModal) {
      renderPdfPage();
    }
  }, 150), { passive: true });

  function renderHeroStats() {
    heroStats.innerHTML = `
      <div class="stat-card">
        <strong>${data.meta.testCount}</strong>
        <span>testova iz zbirke sa zadacima i rešenjima</span>
      </div>
      <div class="stat-card">
        <strong>${data.meta.pastExamCount}</strong>
        <span>ranijih prijemnih rokova u bazi</span>
      </div>
      <div class="stat-card">
        <strong>${data.meta.totalSolvedTasks}</strong>
        <span>zadataka sa dostupnim rešenjem</span>
      </div>
      <div class="stat-card">
        <strong>${Object.keys(state.done).length}</strong>
        <span>zadataka koje si označio kao urađene</span>
      </div>
    `;
  }

  function render() {
    document.body.classList.toggle("modal-open", Boolean(state.pdfModal));

    if (state.view === "home") {
      app.innerHTML = renderHome();
    } else if (state.view === "tests") {
      app.innerHTML = renderTests();
    } else if (state.view === "pastExams") {
      app.innerHTML = renderPastExams();
    } else if (state.view === "miniExam") {
      app.innerHTML = renderMiniExam();
    }

    app.insertAdjacentHTML("beforeend", renderPdfModal());
    bindGlobalEvents();

    if (state.pdfModal) {
      syncPdfModalUi();
      renderPdfPage();
    }
  }

  function renderHome() {
    return `
      <section class="screen">
        <div class="screen-header">
          <div>
            <h2>Izaberi režim rada</h2>
            <p>
              Aplikacija je napunjena direktno iz zbirke koju si poslao, pa možeš da prelaziš između
              testova, ranijih ispita i simulacije prijemnog bez traženja po PDF-u. Za tačan prikaz formula
              koristi dugmad za originalni PDF koja se nalaze na svakoj kartici.
            </p>
          </div>
        </div>

        <div class="menu-grid">
          <article class="menu-card">
            <div class="menu-meta">
              <span class="chip source">40 testova</span>
              <span class="chip solution">zadaci + rešenja</span>
            </div>
            <h3>Zadaci iz zbirke</h3>
            <p>
              Pregledaj kompletne testove iz zbirke. Svaki zadatak ima tekst, oblast, dugme za prikaz rešenja,
              lične beleške i oznaku da si ga završio.
            </p>
            <button class="button" data-nav="tests">Otvori zbirku</button>
          </article>

          <article class="menu-card">
            <div class="menu-meta">
              <span class="chip source">${data.meta.pastExamCount} rokova</span>
              <span class="chip topic">raniji prijemni</span>
            </div>
            <h3>Raniji ispiti</h3>
            <p>
              Biraj konkretan rok i rešavaj zadatke kao sa pravog prijemnog. Gde je uspelo automatsko poklapanje,
              dobićeš i pridruženo rešenje iz zbirke.
            </p>
            <button class="button" data-nav="pastExams">Otvori rokove</button>
          </article>

          <article class="menu-card">
            <div class="menu-meta">
              <span class="chip source">6 zadataka</span>
              <span class="chip topic">simulacija ispita</span>
            </div>
            <h3>Mini-ispit</h3>
            <p>
              Izvuci 6 zadataka kao probni prijemni. Možeš da biraš da li želiš samo zadatke sa rešenjima
              ili da uključiš i ranije ispite bez povezanog rešenja.
            </p>
            <button class="button" data-nav="miniExam">Pokreni mini-ispit</button>
          </article>
        </div>
      </section>
    `;
  }

  function renderTests() {
    const selectedTest = data.tests.find((test) => test.id === state.selectedTestId) ?? data.tests[0];
    const items = filterItems(selectedTest.items, state.testSearch, state.topicFilter);

    return `
      <section class="screen">
        <div class="screen-header">
          <div>
            <h2>Zadaci iz zbirke</h2>
            <p>
              Ovde su testovi iz dela “Tekstovi zadataka”, povezani sa delom “Rešenja zadataka”.
            </p>
          </div>
          <div class="actions">
            <button class="ghost-button" data-nav="home">Nazad na početak</button>
          </div>
        </div>

        <div class="layout">
          <aside class="panel">
            <h3>Testovi</h3>
            <div class="library-list">
              ${data.tests
                .map(
                  (test) => `
                    <button class="library-item ${test.id === selectedTest.id ? "active" : ""}" data-test-id="${test.id}">
                      <strong>${escapeHtml(test.title)}</strong>
                      <span>${test.items.length} zadataka</span>
                    </button>
                  `
                )
                .join("")}
            </div>
          </aside>

          <div class="library-content">
            <section class="panel">
              <div class="screen-header">
                <div>
                  <h3>${escapeHtml(selectedTest.title)}</h3>
                  <p>${selectedTest.items.length} zadataka sa dostupnim rešenjima</p>
                </div>
              </div>
              <div class="library-toolbar">
                <input type="search" id="test-search" placeholder="Pretraži zadatke ili formule" value="${escapeAttribute(state.testSearch)}">
                ${renderTopicSelect("test-topic-filter", state.topicFilter)}
              </div>
            </section>

            ${
              items.length
                ? `<div class="task-grid">${items.map((item) => renderTaskCard(item, { showSource: false })).join("")}</div>`
                : `<div class="empty-state">Nema zadataka za uneti filter. Probaj drugačiju oblast ili kraću pretragu.</div>`
            }
          </div>
        </div>
      </section>
    `;
  }

  function renderPastExams() {
    const selectedExam = data.pastExams.find((exam) => exam.id === state.selectedExamId) ?? data.pastExams[0];
    const items = filterItems(selectedExam.items, state.examSearch, state.examTopicFilter);

    return `
      <section class="screen">
        <div class="screen-header">
          <div>
            <h2>Raniji prijemni ispiti</h2>
            <p>
              Zadaci su izvučeni iz odeljka sa ranijim rokovima. Ako je zadatak dovoljno sličan nekom iz zbirke,
              aplikacija će prikazati i povezano rešenje.
            </p>
          </div>
          <div class="actions">
            <button class="ghost-button" data-nav="home">Nazad na početak</button>
          </div>
        </div>

        <div class="layout">
          <aside class="panel">
            <h3>Rokovi</h3>
            <div class="library-list">
              ${data.pastExams
                .map(
                  (exam) => `
                    <button class="library-item ${exam.id === selectedExam.id ? "active" : ""}" data-exam-id="${exam.id}">
                      <strong>${escapeHtml(exam.title)}</strong>
                      <span>${exam.items.length} zadataka</span>
                    </button>
                  `
                )
                .join("")}
            </div>
          </aside>

          <div class="library-content">
            <section class="panel">
              <div class="screen-header">
                <div>
                  <h3>${escapeHtml(selectedExam.title)}</h3>
                  <p>
                    ${selectedExam.items.length} zadataka · ${selectedExam.items.filter((item) => item.solution).length} sa povezanim rešenjem
                  </p>
                </div>
              </div>
              <div class="library-toolbar">
                <input type="search" id="exam-search" placeholder="Pretraži zadatke ili oblasti" value="${escapeAttribute(state.examSearch)}">
                ${renderTopicSelect("exam-topic-filter", state.examTopicFilter)}
              </div>
            </section>

            ${
              items.length
                ? `<div class="task-grid">${items.map((item) => renderTaskCard(item, { showSource: false })).join("")}</div>`
                : `<div class="empty-state">Nema zadataka za uneti filter. Probaj drugačiji rok ili temu.</div>`
            }
          </div>
        </div>
      </section>
    `;
  }

  function renderMiniExam() {
    const examCards = state.miniExam.length
      ? state.miniExam.map((item, index) => renderTaskCard(item, { showSource: true, labelOverride: `Zadatak ${index + 1}` })).join("")
      : `<div class="empty-state">Klikni na “Izvuci novi mini-ispit” i aplikacija će ti sastaviti set od 6 zadataka.</div>`;

    return `
      <section class="screen">
        <div class="screen-header">
          <div>
            <h2>Mini-ispit</h2>
            <p>
              Simulacija od 6 zadataka. Podrazumevano bira samo zadatke sa dostupnim rešenjem, da posle možeš odmah da proveriš gde si pogrešio.
            </p>
          </div>
          <div class="actions">
            <button class="ghost-button" data-nav="home">Nazad na početak</button>
          </div>
        </div>

        <section class="panel">
          <div class="mini-toolbar">
            <select id="mini-mode">
              <option value="solutions-only" ${state.miniMode === "solutions-only" ? "selected" : ""}>Samo zadaci sa rešenjem</option>
              <option value="all-pools" ${state.miniMode === "all-pools" ? "selected" : ""}>Mešaj sve dostupne zadatke</option>
              <option value="tests-only" ${state.miniMode === "tests-only" ? "selected" : ""}>Samo testovi iz zbirke</option>
              <option value="past-exams-only" ${state.miniMode === "past-exams-only" ? "selected" : ""}>Samo raniji ispiti</option>
            </select>
            <button class="button" data-generate-mini>Izvuci novi mini-ispit</button>
          </div>
          <p class="footer-note">
            U režimu “Samo zadaci sa rešenjem” generator daje prednost raznim oblastima da set više liči na pravi prijemni.
          </p>
        </section>

        <div class="task-grid">${examCards}</div>
      </section>
    `;
  }

  function renderTaskCard(item, options = {}) {
    const note = state.notes[item.id] ?? "";
    const done = Boolean(state.done[item.id]);
    const label = options.labelOverride ?? item.label;
    const solutionButtonLabel = item.matchSource
      ? `Povezano rešenje iz zbirke · strana ${item.solutionPage}`
      : `Originalno rešenje · strana ${item.solutionPage}`;

    return `
      <article class="task-card">
        <div class="task-title">
          <div>
            <h3>${escapeHtml(label)}</h3>
            <div class="task-meta">
              <span class="chip topic">${escapeHtml(item.topic)}</span>
              ${item.solution ? '<span class="chip solution">ima rešenje</span>' : '<span class="chip source">bez pridruženog rešenja</span>'}
              ${options.showSource ? `<span class="chip source">${escapeHtml(item.groupTitle)}</span>` : ""}
            </div>
          </div>
          <div class="task-actions">
            <button class="chip-button ${done ? "active" : ""}" data-toggle-done="${item.id}">
              ${done ? "Urađeno" : "Označi kao urađeno"}
            </button>
          </div>
        </div>

        <div class="task-actions">
          ${
            item.statementPage
              ? `<button class="ghost-button" data-open-pdf="${item.statementPage}" data-pdf-anchor="${escapeAttribute(getTaskAnchor(item, "statement"))}" data-pdf-title="${escapeAttribute(`${label} · originalni zadatak`)}">Originalni zadatak · strana ${item.statementPage}</button>`
              : ""
          }
          ${
            item.solutionPage
              ? `<button class="ghost-button" data-open-pdf="${item.solutionPage}" data-pdf-anchor="${escapeAttribute(getTaskAnchor(item, "solution"))}" data-pdf-title="${escapeAttribute(`${label} · originalno rešenje`)}">${escapeHtml(solutionButtonLabel)}</button>`
              : ""
          }
        </div>

        ${
          !item.solutionPage
            ? `
              <div class="solution-missing">
                Za ovaj zadatak trenutno nema povezane strane sa rešenjem u PDF prikazu.
              </div>
            `
            : ""
        }

        <div class="notes-card">
          <label for="note-${item.id}">Moje beleške</label>
          <textarea id="note-${item.id}" data-note-id="${item.id}" placeholder="Ovde možeš da upišeš svoju ideju, formulu ili račun...">${escapeHtml(note)}</textarea>
        </div>
      </article>
    `;
  }

  function getTaskAnchor(item, mode) {
    if (mode === "solution") {
      const linkedLabel = item.matchSource?.match(/(\d+\.\d+)/)?.[1];
      if (linkedLabel) {
        return `${linkedLabel}.`;
      }
      if (item.label && /^\d+\.\d+$/.test(item.label)) {
        return `${item.label}.`;
      }
      return firstAnchorSnippet(item.statement);
    }

    if (item.label && /^\d+\.\d+$/.test(item.label)) {
      return `${item.label}.`;
    }

    const numberedTask = item.label?.match(/·\s*(\d+)\.\s*zadatak/i)?.[1];
    if (numberedTask) {
      return `${numberedTask}. ${firstAnchorSnippet(item.statement)}`;
    }

    return firstAnchorSnippet(item.statement);
  }

  function firstAnchorSnippet(statement) {
    const line = String(statement ?? "")
      .split("\n")
      .map((entry) => entry.trim())
      .find((entry) => entry.length > 8);
    return line ? line.split(/\s+/).slice(0, 6).join(" ") : "";
  }

  function renderPdfModal() {
    if (!state.pdfModal) {
      return "";
    }

    const page = state.pdfModal.page;
    const title = state.pdfModal.title;
    const src = `${data.meta.pdfPath}#page=${page}&zoom=page-fit`;
    return `
      <div class="pdf-modal" data-close-pdf>
        <div class="pdf-modal-card" role="dialog" aria-modal="true" aria-label="${escapeAttribute(title)}" onclick="event.stopPropagation()">
          <div class="pdf-modal-header">
            <div>
              <h3>${escapeHtml(title)}</h3>
              <p data-pdf-page-indicator>Strana ${page}</p>
            </div>
            <div class="task-actions pdf-toolbar">
              <button class="ghost-button" data-pdf-prev>Prethodna</button>
              <button class="ghost-button" data-pdf-next>Sledeća</button>
              <button class="ghost-button" data-pdf-zoom-out>Umanji</button>
              <button class="ghost-button" data-pdf-zoom-in>Uvećaj</button>
              <a class="ghost-button" href="${escapeAttribute(src)}" target="_blank" rel="noreferrer">Otvori PDF</a>
              <button class="button" data-close-pdf-button>Zatvori</button>
            </div>
          </div>
          <div class="pdf-modal-stage" data-pdf-stage>
            <div class="pdf-loading" data-pdf-loading>Učitavam stranu...</div>
            <div class="pdf-error" data-pdf-error hidden>Nisam uspeo da učitam stranu PDF-a.</div>
            <canvas class="pdf-canvas" data-pdf-canvas></canvas>
          </div>
        </div>
      </div>
    `;
  }

  function syncPdfModalUi() {
    if (!state.pdfModal) {
      return;
    }

    const pageIndicator = document.querySelector("[data-pdf-page-indicator]");
    const total = state.pdfModal.totalPages ? ` / ${state.pdfModal.totalPages}` : "";
    const zoomPercent = `${Math.round((state.pdfModal.zoom ?? 1) * 100)}%`;
    if (pageIndicator) {
      pageIndicator.textContent = `Strana ${state.pdfModal.page}${total} · Zoom ${zoomPercent}`;
    }

    const prevButton = document.querySelector("[data-pdf-prev]");
    const nextButton = document.querySelector("[data-pdf-next]");
    if (prevButton) {
      prevButton.disabled = state.pdfModal.page <= 1;
    }
    if (nextButton) {
      nextButton.disabled = Boolean(state.pdfModal.totalPages) && state.pdfModal.page >= state.pdfModal.totalPages;
    }
  }

  async function ensurePdfModule() {
    if (!pdfRuntime.modulePromise) {
      pdfRuntime.modulePromise = import("./vendor/pdfjs/pdf.min.mjs").then((pdfjsLib) => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = "./vendor/pdfjs/pdf.worker.min.mjs";
        return pdfjsLib;
      });
    }
    return pdfRuntime.modulePromise;
  }

  async function ensurePdfDocument() {
    if (pdfRuntime.document) {
      return pdfRuntime.document;
    }
    if (!pdfRuntime.documentPromise) {
      pdfRuntime.documentPromise = ensurePdfModule()
        .then((pdfjsLib) => pdfjsLib.getDocument(data.meta.pdfPath).promise)
        .then((pdfDocument) => {
          pdfRuntime.document = pdfDocument;
          return pdfDocument;
        })
        .catch((error) => {
          pdfRuntime.documentPromise = null;
          throw error;
        });
    }
    return pdfRuntime.documentPromise;
  }

  async function renderPdfPage() {
    if (!state.pdfModal) {
      return;
    }

    const stage = document.querySelector("[data-pdf-stage]");
    const canvas = document.querySelector("[data-pdf-canvas]");
    const loading = document.querySelector("[data-pdf-loading]");
    const errorBox = document.querySelector("[data-pdf-error]");

    if (!stage || !canvas || !loading || !errorBox) {
      return;
    }

    const token = ++pdfRuntime.renderToken;
    loading.hidden = false;
    errorBox.hidden = true;

    try {
      if (pdfRuntime.renderTask) {
        try {
          pdfRuntime.renderTask.cancel();
        } catch {
          // Ignore cancellation issues.
        }
      }

      const pdfDocument = await ensurePdfDocument();
      if (!state.pdfModal) {
        return;
      }

      state.pdfModal.totalPages = pdfDocument.numPages;
      state.pdfModal.page = clamp(state.pdfModal.page, 1, pdfDocument.numPages);
      syncPdfModalUi();

      const pdfPage = await pdfDocument.getPage(state.pdfModal.page);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const stageWidth = Math.max(280, stage.clientWidth - 24);
      const fitScale = stageWidth / baseViewport.width;
      const zoom = state.pdfModal.zoom ?? 1;
      const viewport = pdfPage.getViewport({ scale: fitScale * zoom });
      const pixelRatio = window.devicePixelRatio || 1;
      const context = canvas.getContext("2d");

      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      const renderTask = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0],
      });
      pdfRuntime.renderTask = renderTask;
      await renderTask.promise;
      if (pdfRuntime.renderTask === renderTask) {
        pdfRuntime.renderTask = null;
      }

      if (token !== pdfRuntime.renderToken) {
        return;
      }

      loading.hidden = true;
      const anchorOffset = await findPdfAnchorOffset(pdfPage, viewport, state.pdfModal.anchor);
      stage.scrollTop = anchorOffset ?? 0;
      syncPdfModalUi();
    } catch (error) {
      if (token !== pdfRuntime.renderToken) {
        return;
      }
      if (error?.name === "RenderingCancelledException") {
        return;
      }
      loading.hidden = true;
      errorBox.hidden = false;
      console.error(error);
    }
  }

  async function findPdfAnchorOffset(pdfPage, viewport, anchor) {
    const normalizedAnchor = normalizePdfSearch(anchor);
    if (!normalizedAnchor) {
      return 0;
    }

    const textContent = await pdfPage.getTextContent();
    const items = textContent.items
      .filter((item) => typeof item.str === "string" && item.str.trim())
      .map((item) => ({
        raw: item.str,
        norm: normalizePdfSearch(item.str),
        transform: item.transform,
      }));

    const exactItem = items.find((item) => item.norm.includes(normalizedAnchor));
    if (exactItem) {
      return Math.max(0, toViewportY(exactItem.transform, viewport) - 72);
    }

    const anchorPrefix = normalizedAnchor.slice(0, Math.min(normalizedAnchor.length, 36));
    for (let index = 0; index < items.length; index += 1) {
      const chunk = items.slice(index, index + 8);
      const joined = chunk.map((item) => item.norm).join(" ");
      if (joined.includes(normalizedAnchor) || (anchorPrefix && joined.includes(anchorPrefix))) {
        return Math.max(0, toViewportY(chunk[0].transform, viewport) - 72);
      }
    }

    const tokens = normalizedAnchor.split(" ").filter((token) => token.length >= 2);
    let bestMatch = null;
    let bestScore = 0;

    for (let index = 0; index < items.length; index += 1) {
      const chunk = items.slice(index, index + 10);
      const joined = chunk.map((item) => item.norm).join(" ");
      const score = tokens.reduce((sum, token) => sum + (joined.includes(token) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = chunk[0];
      }
    }

    if (bestMatch && bestScore >= Math.min(2, tokens.length || 0)) {
      return Math.max(0, toViewportY(bestMatch.transform, viewport) - 72);
    }

    return 0;
  }

  function normalizePdfSearch(value) {
    return String(value ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function toViewportY(transform, viewport) {
    const [, y] = viewport.convertToViewportPoint(transform[4], transform[5]);
    return y;
  }

  function renderTopicSelect(id, selectedValue) {
    const options = ["sve", ...data.meta.topics];
    return `
      <select id="${id}">
        ${options
          .map((topic) => `<option value="${escapeAttribute(topic)}" ${selectedValue === topic ? "selected" : ""}>${topic === "sve" ? "Sve oblasti" : escapeHtml(topic)}</option>`)
          .join("")}
      </select>
    `;
  }

  function filterItems(items, search, topic) {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const topicMatch = topic === "sve" || item.topic === topic;
      if (!topicMatch) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [item.statement, item.solution, item.topic, item.label].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  function generateMiniExam() {
    const pools = {
      "solutions-only": [...allTestItems, ...allPastExamItems.filter((item) => item.solution)],
      "all-pools": [...allTestItems, ...allPastExamItems],
      "tests-only": [...allTestItems],
      "past-exams-only": [...allPastExamItems],
    };

    const pool = pools[state.miniMode] ?? pools["solutions-only"];
    const candidates = dedupeById(pool);
    if (!candidates.length) {
      state.miniExam = [];
      return;
    }

    const grouped = groupBy(candidates, (item) => item.topic);
    const picks = [];
    const usedIds = new Set();

    Object.values(grouped).forEach((group) => {
      const candidate = randomPick(group.filter((item) => !usedIds.has(item.id)));
      if (candidate && picks.length < 6) {
        picks.push(candidate);
        usedIds.add(candidate.id);
      }
    });

    const shuffled = shuffleArray(candidates.filter((item) => !usedIds.has(item.id)));
    for (const item of shuffled) {
      if (picks.length >= 6) {
        break;
      }
      picks.push(item);
      usedIds.add(item.id);
    }

    state.miniExam = shuffleArray(picks).slice(0, 6);
  }

  function bindGlobalEvents() {
    document.querySelectorAll("[data-nav]").forEach((button) => {
      button.addEventListener("click", () => {
        state.view = button.getAttribute("data-nav");
        if (state.view === "miniExam" && !state.miniExam.length) {
          generateMiniExam();
        }
        render();
      });
    });

    document.querySelectorAll("[data-test-id]").forEach((button) => {
      button.addEventListener("click", () => {
        state.selectedTestId = button.getAttribute("data-test-id");
        render();
      });
    });

    document.querySelectorAll("[data-exam-id]").forEach((button) => {
      button.addEventListener("click", () => {
        state.selectedExamId = button.getAttribute("data-exam-id");
        render();
      });
    });

    const testSearch = document.getElementById("test-search");
    if (testSearch) {
      testSearch.addEventListener("input", (event) => {
        state.testSearch = event.target.value;
        render();
      });
    }

    const examSearch = document.getElementById("exam-search");
    if (examSearch) {
      examSearch.addEventListener("input", (event) => {
        state.examSearch = event.target.value;
        render();
      });
    }

    const testTopicFilter = document.getElementById("test-topic-filter");
    if (testTopicFilter) {
      testTopicFilter.addEventListener("change", (event) => {
        state.topicFilter = event.target.value;
        render();
      });
    }

    const examTopicFilter = document.getElementById("exam-topic-filter");
    if (examTopicFilter) {
      examTopicFilter.addEventListener("change", (event) => {
        state.examTopicFilter = event.target.value;
        render();
      });
    }

    const miniMode = document.getElementById("mini-mode");
    if (miniMode) {
      miniMode.addEventListener("change", (event) => {
        state.miniMode = event.target.value;
      });
    }

    const miniButton = document.querySelector("[data-generate-mini]");
    if (miniButton) {
      miniButton.addEventListener("click", () => {
        generateMiniExam();
        render();
      });
    }

    document.querySelectorAll("[data-open-pdf]").forEach((button) => {
      button.addEventListener("click", () => {
        state.pdfModal = {
          page: Number(button.getAttribute("data-open-pdf")),
          title: button.getAttribute("data-pdf-title") || "Originalni PDF",
          anchor: button.getAttribute("data-pdf-anchor") || "",
          zoom: 1,
          totalPages: null,
        };
        render();
      });
    });

    const prevButton = document.querySelector("[data-pdf-prev]");
    if (prevButton) {
      prevButton.addEventListener("click", () => {
        if (!state.pdfModal) {
          return;
        }
        state.pdfModal.page = Math.max(1, state.pdfModal.page - 1);
        state.pdfModal.anchor = "";
        syncPdfModalUi();
        renderPdfPage();
      });
    }

    const nextButton = document.querySelector("[data-pdf-next]");
    if (nextButton) {
      nextButton.addEventListener("click", () => {
        if (!state.pdfModal) {
          return;
        }
        const maxPage = state.pdfModal.totalPages ?? state.pdfModal.page + 1;
        state.pdfModal.page = Math.min(maxPage, state.pdfModal.page + 1);
        state.pdfModal.anchor = "";
        syncPdfModalUi();
        renderPdfPage();
      });
    }

    const zoomOutButton = document.querySelector("[data-pdf-zoom-out]");
    if (zoomOutButton) {
      zoomOutButton.addEventListener("click", () => {
        if (!state.pdfModal) {
          return;
        }
        state.pdfModal.zoom = clamp((state.pdfModal.zoom ?? 1) / 1.15, 0.75, 3);
        syncPdfModalUi();
        renderPdfPage();
      });
    }

    const zoomInButton = document.querySelector("[data-pdf-zoom-in]");
    if (zoomInButton) {
      zoomInButton.addEventListener("click", () => {
        if (!state.pdfModal) {
          return;
        }
        state.pdfModal.zoom = clamp((state.pdfModal.zoom ?? 1) * 1.15, 0.75, 3);
        syncPdfModalUi();
        renderPdfPage();
      });
    }

    document.querySelectorAll("[data-close-pdf], [data-close-pdf-button]").forEach((element) => {
      element.addEventListener("click", () => {
        state.pdfModal = null;
        render();
      });
    });

    document.querySelectorAll("[data-toggle-done]").forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.getAttribute("data-toggle-done");
        if (state.done[id]) {
          delete state.done[id];
        } else {
          state.done[id] = true;
        }
        writeStorage(STORAGE_KEYS.done, state.done);
        renderHeroStats();
        render();
      });
    });

    document.querySelectorAll("[data-note-id]").forEach((textarea) => {
      textarea.addEventListener("input", (event) => {
        const id = event.target.getAttribute("data-note-id");
        state.notes[id] = event.target.value;
        writeStorage(STORAGE_KEYS.notes, state.notes);
      });
    });
  }

  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage errors.
    }
  }

  function dedupeById(items) {
    const seen = new Set();
    return items.filter((item) => {
      if (seen.has(item.id)) {
        return false;
      }
      seen.add(item.id);
      return true;
    });
  }

  function groupBy(items, keyFn) {
    return items.reduce((accumulator, item) => {
      const key = keyFn(item);
      if (!accumulator[key]) {
        accumulator[key] = [];
      }
      accumulator[key].push(item);
      return accumulator;
    }, {});
  }

  function randomPick(items) {
    if (!items.length) {
      return null;
    }
    return items[Math.floor(Math.random() * items.length)];
  }

  function shuffleArray(items) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
    }
    return copy;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replaceAll("\n", " ");
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function debounce(fn, delay) {
    let timeoutId = null;
    return (...args) => {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => fn(...args), delay);
    };
  }
})();
