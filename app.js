// ===== State =====
let state = {
  mode: 'home',
  currentSection: null,
  currentQuestions: [],
  currentIndex: 0,
  userAnswers: {},
  flashIndex: 0,
  flashCards: [],
  cardFlipped: false,
  browseFilter: 'all',
  stats: loadStats(),
};

// ===== Stats Persistence =====
function loadStats() {
  try {
    const s = localStorage.getItem('df_stats');
    return s ? JSON.parse(s) : { answered: 0, correct: 0, byQuestion: {} };
  } catch { return { answered: 0, correct: 0, byQuestion: {} }; }
}
function saveStats() {
  localStorage.setItem('df_stats', JSON.stringify(state.stats));
  updateHeaderStats();
}
function resetStats() {
  if (!confirm('هل أنت متأكد من تصفير الإحصائيات؟')) return;
  state.stats = { answered: 0, correct: 0, byQuestion: {} };
  saveStats();
  showToast('تم تصفير الإحصائيات ✨');
}
function updateHeaderStats() {
  const total = SECTIONS.reduce((sum, s) => sum + s.questions.length, 0);
  document.getElementById('totalQs').textContent = total;
  document.getElementById('answeredCount').textContent = state.stats.answered;
  const acc = state.stats.answered > 0
    ? Math.round((state.stats.correct / state.stats.answered) * 100)
    : 0;
  document.getElementById('accuracyPct').textContent = acc + '%';
}

// ===== Mode Switching =====
function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('section-' + mode).classList.add('active');
  // Find the tab that calls this mode
  document.querySelectorAll('.mode-tab').forEach(t => {
    if (t.getAttribute('onclick') && t.getAttribute('onclick').includes(`'${mode}'`)) {
      t.classList.add('active');
    }
  });
  // Initialize content if needed
  if (mode === 'flashcards' && state.flashCards.length === 0) initFlashcards();
  if (mode === 'concepts') initConcepts();
  if (mode === 'browse') initBrowse();
  if (mode === 'quiz' && !state.currentSection) showQuizSelector();
  window.scrollTo({top: 0, behavior: 'smooth'});
}

// ===== Home Section Grid =====
function renderHomeSectionGrid() {
  const grid = document.getElementById('sectionGrid');
  grid.innerHTML = SECTIONS.map((s, i) => `
    <div class="section-card" onclick="startQuizFromHome('${s.id}')">
      <div class="num">${String(i+1).padStart(2,'0')}</div>
      <h4>${s.icon} ${s.title}</h4>
      <div class="count">${s.questions.length} سؤال • ${s.subtitle}</div>
    </div>
  `).join('');
}
function startQuizFromHome(id) {
  switchMode('quiz');
  startQuiz(id);
}

// ===== Quiz =====
function showQuizSelector() {
  document.getElementById('quizSelector').style.display = 'block';
  document.getElementById('quizRunning').style.display = 'none';
  document.getElementById('quizResults').style.display = 'none';
  const grid = document.getElementById('quizSectionGrid');
  grid.innerHTML = `
    <div class="section-card" onclick="startRandomQuiz()" style="background:linear-gradient(135deg, rgba(99,102,241,0.2), rgba(236,72,153,0.2));border-color:var(--primary)">
      <div class="num">🎲</div>
      <h4>اختبار عشوائي</h4>
      <div class="count">20 سؤال عشوائي من كل المواد</div>
    </div>
    <div class="section-card" onclick="startFullExam()" style="background:linear-gradient(135deg, rgba(245,158,11,0.2), rgba(239,68,68,0.2));border-color:var(--warning)">
      <div class="num">🏆</div>
      <h4>الاختبار النهائي</h4>
      <div class="count">جميع الأسئلة (للمحترفين)</div>
    </div>
  ` + SECTIONS.map((s, i) => `
    <div class="section-card" onclick="startQuiz('${s.id}')">
      <div class="num">${s.icon}</div>
      <h4>${s.title}</h4>
      <div class="count">${s.questions.length} سؤال</div>
    </div>
  `).join('');
}

function startQuiz(sectionId) {
  const section = SECTIONS.find(s => s.id === sectionId);
  if (!section) return;
  state.currentSection = section;
  state.currentQuestions = section.questions.map((q, i) => ({...q, _origId: `${sectionId}_${i}`}));
  state.currentIndex = 0;
  state.userAnswers = {};
  document.getElementById('quizSelector').style.display = 'none';
  document.getElementById('quizRunning').style.display = 'block';
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizTitle').textContent = `${section.icon} ${section.title}`;
  renderQuestion();
}

function startRandomQuiz() {
  const all = SECTIONS.flatMap((s, si) => s.questions.map((q, qi) => ({...q, _origId: `${s.id}_${qi}`})));
  const shuffled = [...all].sort(() => Math.random() - 0.5).slice(0, 20);
  state.currentSection = { title: 'اختبار عشوائي', icon: '🎲' };
  state.currentQuestions = shuffled;
  state.currentIndex = 0;
  state.userAnswers = {};
  document.getElementById('quizSelector').style.display = 'none';
  document.getElementById('quizRunning').style.display = 'block';
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizTitle').textContent = '🎲 اختبار عشوائي';
  renderQuestion();
}

function startFullExam() {
  const all = SECTIONS.flatMap(s => s.questions.map((q, qi) => ({...q, _origId: `${s.id}_${qi}`})));
  state.currentSection = { title: 'الاختبار النهائي', icon: '🏆' };
  state.currentQuestions = all;
  state.currentIndex = 0;
  state.userAnswers = {};
  document.getElementById('quizSelector').style.display = 'none';
  document.getElementById('quizRunning').style.display = 'block';
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizTitle').textContent = '🏆 الاختبار النهائي';
  renderQuestion();
}

function renderQuestion() {
  const total = state.currentQuestions.length;
  const idx = state.currentIndex;
  const q = state.currentQuestions[idx];
  const answered = state.userAnswers[idx];
  const isArabic = /[؀-ۿ]/.test(q.q);
  document.getElementById('quizCounter').textContent = `سؤال ${idx + 1} من ${total}`;
  document.getElementById('quizProgress').style.width = `${((idx + 1) / total) * 100}%`;

  const letters = ['A', 'B', 'C', 'D', 'E'];
  document.getElementById('quizQuestion').innerHTML = `
    <div class="question-card">
      <div class="question-meta">
        <span>Q${idx + 1}</span>
        <span>${state.currentSection.title}</span>
      </div>
      <div class="question-text" data-lang="${isArabic ? 'ar' : 'en'}">${q.q}</div>
      <div class="options">
        ${q.opts.map((opt, i) => {
          const isArOpt = /[؀-ۿ]/.test(opt);
          let cls = 'option';
          if (answered !== undefined) {
            cls += ' disabled';
            if (i === q.answer) cls += ' correct';
            else if (i === answered && answered !== q.answer) cls += ' wrong';
          }
          return `<div class="${cls}" onclick="selectAnswer(${i})" style="${isArOpt ? 'direction:rtl;text-align:right;font-family:Cairo,sans-serif' : ''}">
            <div class="letter">${letters[i]}</div>
            <div>${opt}</div>
          </div>`;
        }).join('')}
      </div>
      ${answered !== undefined && q.exp ? `<div class="explanation show"><strong>📌 الشرح:</strong> ${q.exp}</div>` : ''}
    </div>
  `;
  // Update nav buttons
  document.getElementById('prevBtn').disabled = idx === 0;
  document.getElementById('prevBtn').style.opacity = idx === 0 ? '0.4' : '1';
  const nextBtn = document.getElementById('nextBtn');
  if (idx === total - 1) {
    nextBtn.textContent = answered !== undefined ? '🎉 عرض النتائج' : 'النتائج ←';
  } else {
    nextBtn.textContent = 'التالي ←';
  }
}

function selectAnswer(i) {
  const idx = state.currentIndex;
  if (state.userAnswers[idx] !== undefined) return;
  const q = state.currentQuestions[idx];
  state.userAnswers[idx] = i;

  // Track stats (avoid duplicate counting per question across sessions: track by origId)
  if (q._origId && !state.stats.byQuestion[q._origId]) {
    state.stats.byQuestion[q._origId] = i === q.answer ? 'correct' : 'wrong';
    state.stats.answered++;
    if (i === q.answer) state.stats.correct++;
    saveStats();
  } else if (q._origId) {
    // update if different
    const prev = state.stats.byQuestion[q._origId];
    const now = i === q.answer ? 'correct' : 'wrong';
    if (prev !== now) {
      if (prev === 'correct' && now === 'wrong') state.stats.correct--;
      if (prev === 'wrong' && now === 'correct') state.stats.correct++;
      state.stats.byQuestion[q._origId] = now;
      saveStats();
    }
  }
  renderQuestion();
}

function nextQuestion() {
  if (state.currentIndex < state.currentQuestions.length - 1) {
    state.currentIndex++;
    renderQuestion();
  } else {
    showResults();
  }
}
function prevQuestion() {
  if (state.currentIndex > 0) {
    state.currentIndex--;
    renderQuestion();
  }
}

function showResults() {
  const total = state.currentQuestions.length;
  const correct = state.currentQuestions.filter((q, i) => state.userAnswers[i] === q.answer).length;
  const wrong = Object.keys(state.userAnswers).length - correct;
  const unanswered = total - Object.keys(state.userAnswers).length;
  const pct = Math.round((correct / total) * 100);
  let msg = pct >= 90 ? 'ممتاز! 🌟' : pct >= 70 ? 'جيد جداً! 👏' : pct >= 50 ? 'جيد، استمر! 💪' : 'تحتاج مزيد من المراجعة 📚';

  const circumference = 2 * Math.PI * 80;
  const offset = circumference - (pct / 100) * circumference;

  document.getElementById('quizRunning').style.display = 'none';
  document.getElementById('quizResults').style.display = 'block';
  document.getElementById('quizResults').innerHTML = `
    <div class="results">
      <div class="results-circle">
        <svg width="200" height="200">
          <circle cx="100" cy="100" r="80" fill="none" stroke-width="14" class="bg-circle"/>
          <circle cx="100" cy="100" r="80" fill="none" stroke-width="14" class="progress-circle"
                  stroke-linecap="round"
                  stroke-dasharray="${circumference}"
                  stroke-dashoffset="${offset}"/>
        </svg>
        <div class="percent">${pct}%</div>
      </div>
      <h2>${msg}</h2>
      <p style="color:var(--text-dim);margin-top:0.5rem">${state.currentSection.icon} ${state.currentSection.title}</p>
      <div class="results-summary">
        <div class="summary-box correct">
          <span class="num">${correct}</span>
          <span class="label">صحيح ✓</span>
        </div>
        <div class="summary-box wrong">
          <span class="num">${wrong}</span>
          <span class="label">خاطئ ✗</span>
        </div>
        <div class="summary-box">
          <span class="num">${unanswered}</span>
          <span class="label">لم يُجب</span>
        </div>
      </div>
      <div style="display:flex;gap:1rem;justify-content:center;flex-wrap:wrap;margin-top:1rem">
        <button class="btn btn-primary" onclick="reviewMistakes()">🔍 مراجعة الأخطاء</button>
        <button class="btn" onclick="retakeQuiz()">🔄 إعادة الاختبار</button>
        <button class="btn" onclick="exitQuiz()">🏠 قائمة الاختبارات</button>
      </div>
    </div>
  `;
}

function reviewMistakes() {
  const wrongQs = state.currentQuestions
    .map((q, i) => ({...q, _i: i, _user: state.userAnswers[i]}))
    .filter(q => q._user !== undefined && q._user !== q.answer);
  if (wrongQs.length === 0) {
    showToast('🎉 لا توجد أخطاء للمراجعة!');
    return;
  }
  state.currentQuestions = wrongQs;
  state.currentIndex = 0;
  state.userAnswers = {};
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizRunning').style.display = 'block';
  document.getElementById('quizTitle').textContent = '🔍 مراجعة الأخطاء';
  renderQuestion();
}

function retakeQuiz() {
  state.currentIndex = 0;
  state.userAnswers = {};
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizRunning').style.display = 'block';
  renderQuestion();
}

function exitQuiz() {
  state.currentSection = null;
  showQuizSelector();
}

// ===== Flashcards =====
function initFlashcards() {
  state.flashCards = [...FLASHCARDS];
  state.flashIndex = 0;
  renderFlashcard();
}
function renderFlashcard() {
  const card = state.flashCards[state.flashIndex];
  if (!card) return;
  document.getElementById('fcIcon').textContent = card.icon;
  document.getElementById('fcTitle').textContent = card.title;
  document.getElementById('fcBackTitle').textContent = card.title;
  document.getElementById('fcBody').textContent = card.body;
  document.getElementById('fcCounter').textContent = `${state.flashIndex + 1} / ${state.flashCards.length}`;
  const fc = document.getElementById('flashcard');
  fc.classList.remove('flipped');
  state.cardFlipped = false;
}
function flipCard() {
  state.cardFlipped = !state.cardFlipped;
  document.getElementById('flashcard').classList.toggle('flipped');
}
function nextCard() {
  state.flashIndex = (state.flashIndex + 1) % state.flashCards.length;
  renderFlashcard();
}
function prevCard() {
  state.flashIndex = (state.flashIndex - 1 + state.flashCards.length) % state.flashCards.length;
  renderFlashcard();
}
function shuffleCards() {
  state.flashCards = [...state.flashCards].sort(() => Math.random() - 0.5);
  state.flashIndex = 0;
  renderFlashcard();
  showToast('🔀 تم خلط البطاقات');
}

// ===== Concept Map =====
function initConcepts() {
  document.getElementById('conceptMap').innerHTML = CONCEPT_GROUPS.map(group => `
    <div class="concept-cluster">
      <div class="concept-cluster-title">
        <div class="ico">${group.icon}</div>
        <span>${group.title}</span>
      </div>
      <div class="concept-items">
        ${group.items.map(item => `
          <div class="concept-item">
            <strong>${item.term}</strong>
            <div class="arabic">${item.ar}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

// ===== Browse =====
function initBrowse() {
  const filters = document.getElementById('browseFilters');
  filters.innerHTML = `
    <button class="filter-pill ${state.browseFilter==='all'?'active':''}" onclick="setBrowseFilter('all')">جميع الأسئلة</button>
    ${SECTIONS.map(s => `
      <button class="filter-pill ${state.browseFilter===s.id?'active':''}" onclick="setBrowseFilter('${s.id}')">${s.icon} ${s.title}</button>
    `).join('')}
  `;
  renderBrowseList();
}
function setBrowseFilter(id) {
  state.browseFilter = id;
  initBrowse();
}
function renderBrowseList() {
  const list = document.getElementById('browseList');
  let qs;
  if (state.browseFilter === 'all') {
    qs = SECTIONS.flatMap(s => s.questions.map(q => ({...q, _section: s.title, _icon: s.icon})));
  } else {
    const s = SECTIONS.find(x => x.id === state.browseFilter);
    qs = s.questions.map(q => ({...q, _section: s.title, _icon: s.icon}));
  }
  const letters = ['A','B','C','D','E'];
  list.innerHTML = qs.map((q, i) => `
    <div class="browse-item">
      <div style="margin-bottom:0.6rem"><span class="q-num">${q._icon} ${i+1}</span></div>
      <div class="q-text">${q.q}</div>
      <div class="a-text">✓ ${letters[q.answer]}) ${q.opts[q.answer]}</div>
      ${q.exp ? `<div style="margin-top:0.6rem;font-size:0.9rem;color:var(--text-dim);font-family:Cairo,sans-serif;direction:rtl;text-align:right;line-height:1.7">💡 ${q.exp}</div>` : ''}
    </div>
  `).join('');
}

// ===== Toast =====
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ===== Keyboard Shortcuts =====
document.addEventListener('keydown', (e) => {
  if (state.mode === 'quiz' && document.getElementById('quizRunning').style.display !== 'none') {
    if (e.key === 'ArrowLeft') nextQuestion(); // RTL: left is forward
    if (e.key === 'ArrowRight') prevQuestion();
    if (['1','2','3','4'].includes(e.key)) {
      const i = parseInt(e.key) - 1;
      const q = state.currentQuestions[state.currentIndex];
      if (q && i < q.opts.length) selectAnswer(i);
    }
  }
  if (state.mode === 'flashcards') {
    if (e.key === 'ArrowLeft') nextCard();
    if (e.key === 'ArrowRight') prevCard();
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipCard(); }
  }
});

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
  renderHomeSectionGrid();
  updateHeaderStats();
});
