'use strict';

// アプリの状態管理
const state = {
  currentExam: null,
  currentMode: null,
  currentTopic: null,
  questions: [],
  currentIndex: 0,
  score: 0,
  answered: false,
  selectedChoices: [],
  topicScores: {},
  timerSeconds: 0,
  timerInterval: null
};

// 画面の切り替え
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(function(s) {
    s.classList.add('hidden');
  });
  document.getElementById(screenId).classList.remove('hidden');
}

// 進捗をlocalStorageに保存
function saveProgress() {
  const saveData = {
    currentExam: state.currentExam,
    currentMode: state.currentMode,
    currentTopic: state.currentTopic,
    questions: state.questions,
    currentIndex: state.currentIndex,
    score: state.score
  };
  localStorage.setItem('sfExamProgress', JSON.stringify(saveData));
}

// localStorageから進捗を削除
function clearProgress() {
  localStorage.removeItem('sfExamProgress');
}

// 保存データから再開
function resumeProgress(saveData) {
  state.currentExam = saveData.currentExam;
  state.currentMode = saveData.currentMode;
  state.currentTopic = saveData.currentTopic;
  state.questions = saveData.questions;
  state.currentIndex = saveData.currentIndex;
  state.score = saveData.score;
  state.answered = false;
  state.selectedChoices = [];
  state.topicScores = {};
  stopTimer();
  clearProgress();
  renderQuestion();
  showScreen('quizScreen');
}

// ━━━ 苦手問題管理 ━━━

// 苦手問題をlocalStorageから取得
function getWrongQuestions(examId) {
  const data = JSON.parse(localStorage.getItem('sfExamWrong') || '{}');
  return examId ? (data[examId] || []) : data;
}

// 苦手問題に追加
function addWrongQuestion(examId, questionId) {
  const data = JSON.parse(localStorage.getItem('sfExamWrong') || '{}');
  if (!data[examId]) data[examId] = [];
  if (data[examId].indexOf(questionId) === -1) {
    data[examId].push(questionId);
  }
  localStorage.setItem('sfExamWrong', JSON.stringify(data));
}

// 正解したら苦手リストから削除
function removeWrongQuestion(examId, questionId) {
  const data = JSON.parse(localStorage.getItem('sfExamWrong') || '{}');
  if (!data[examId]) return;
  data[examId] = data[examId].filter(function(id) { return id !== questionId; });
  localStorage.setItem('sfExamWrong', JSON.stringify(data));
}

// ━━━ タイマー ━━━

// タイマーを開始（secondsは秒数）
function startTimer(seconds) {
  state.timerSeconds = seconds;
  const timerEl = document.getElementById('timer');
  timerEl.className = 'timer';

  function updateDisplay() {
    const m = Math.floor(state.timerSeconds / 60);
    const s = state.timerSeconds % 60;
    timerEl.textContent = m + ':' + (s < 10 ? '0' : '') + s;
    if (state.timerSeconds <= 60) {
      timerEl.className = 'timer timer--danger';
    } else if (state.timerSeconds <= 600) {
      timerEl.className = 'timer timer--warning';
    }
  }

  updateDisplay();
  state.timerInterval = setInterval(function() {
    state.timerSeconds--;
    updateDisplay();
    if (state.timerSeconds <= 0) {
      stopTimer();
      renderResults();
    }
  }, 1000);
}

// タイマーを停止
function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  const timerEl = document.getElementById('timer');
  if (timerEl) timerEl.classList.add('hidden');
}

// ━━━ 画面描画 ━━━

// 試験選択画面を描画
function renderExamSelect() {
  stopTimer();
  const container = document.getElementById('examCards');
  container.innerHTML = '';

  // 保存された進捗があれば再開バナーを表示
  const saved = localStorage.getItem('sfExamProgress');
  const resumeBanner = document.getElementById('resumeBanner');
  if (saved) {
    const saveData = JSON.parse(saved);
    const exam = examData[saveData.currentExam];
    const remaining = saveData.questions.length - saveData.currentIndex;
    const modeName = saveData.currentMode === 'full' ? '本番形式'
      : saveData.currentMode === 'wrong' ? '苦手問題' : '分野別';
    document.getElementById('resumeLabel').textContent =
      exam.name + '（' + modeName + '）- 残り' + remaining + '問';
    resumeBanner.classList.remove('hidden');
  } else {
    resumeBanner.classList.add('hidden');
  }

  Object.keys(examData).forEach(function(examId) {
    const exam = examData[examId];
    const totalQuestions = exam.topics.reduce(function(sum, t) {
      return sum + t.questions.length;
    }, 0);

    const card = document.createElement('div');
    card.className = 'exam-card';
    card.innerHTML =
      '<span class="exam-icon">' + exam.icon + '</span>' +
      '<h2>' + exam.name + '</h2>' +
      '<div class="exam-card-meta">' +
        '<div class="meta-item">' +
          '<span class="meta-label">合格ライン</span>' +
          '<span class="meta-value">' + exam.passScore + '%</span>' +
        '</div>' +
        '<div class="meta-item">' +
          '<span class="meta-label">問題数</span>' +
          '<span class="meta-value accent">' + totalQuestions + '問</span>' +
        '</div>' +
      '</div>';
    card.addEventListener('click', function() {
      selectExam(examId);
    });
    container.appendChild(card);
  });

  renderHistory();
  showScreen('examSelect');
}

// 試験を選択
function selectExam(examId) {
  state.currentExam = examId;
  renderModeSelect();
}

// モード選択画面を描画
function renderModeSelect() {
  document.getElementById('modeExamTitle').textContent = examData[state.currentExam].name;

  // 苦手問題数を確認してカードを表示/非表示
  const wrongIds = getWrongQuestions(state.currentExam);
  const wrongCard = document.getElementById('modeWrongBtn');
  if (wrongIds.length > 0) {
    wrongCard.classList.remove('hidden');
    document.getElementById('wrongCountText').textContent = wrongIds.length + '問の苦手問題に挑戦';
  } else {
    wrongCard.classList.add('hidden');
  }

  showScreen('modeSelect');
}

// 分野選択画面を描画
function renderTopicSelect() {
  const exam = examData[state.currentExam];
  const container = document.getElementById('topicList');
  container.innerHTML = '';

  // 保存された進捗があれば分野選択画面にも再開バナーを表示
  const savedTopic = localStorage.getItem('sfExamProgress');
  const resumeBannerTopic = document.getElementById('resumeBannerTopic');
  if (savedTopic) {
    const saveDataTopic = JSON.parse(savedTopic);
    if (saveDataTopic.currentMode === 'topic' && saveDataTopic.currentExam === state.currentExam) {
      const topicObj = exam.topics.find(function(t) { return t.id === saveDataTopic.currentTopic; });
      const remaining = saveDataTopic.questions.length - saveDataTopic.currentIndex;
      document.getElementById('resumeLabelTopic').textContent =
        (topicObj ? topicObj.name : '') + ' - 残り' + remaining + '問';
      resumeBannerTopic.classList.remove('hidden');
    } else {
      resumeBannerTopic.classList.add('hidden');
    }
  } else {
    resumeBannerTopic.classList.add('hidden');
  }

  exam.topics.forEach(function(topic) {
    const btn = document.createElement('button');
    btn.className = 'topic-btn';
    btn.innerHTML =
      '<span class="topic-name">' + topic.name + '</span>' +
      '<span class="topic-meta">' +
        '<span class="topic-badge">' + topic.percentage + '%</span>' +
        topic.questions.length + '問' +
      '</span>';
    btn.addEventListener('click', function() {
      startTopicExam(topic.id);
    });
    container.appendChild(btn);
  });

  showScreen('topicSelect');
}

// ━━━ クイズ開始 ━━━

// 問題に安定したIDと分野IDを付与
function tagQuestions(examId, topicId, questions) {
  return questions.map(function(q, i) {
    return Object.assign({}, q, {
      _id: examId + '_' + topicId + '_' + i,
      _topicId: topicId
    });
  });
}

// 分野別試験を開始
function startTopicExam(topicId) {
  const exam = examData[state.currentExam];
  const topic = exam.topics.find(function(t) { return t.id === topicId; });
  state.currentTopic = topicId;
  state.questions = shuffleArray(tagQuestions(state.currentExam, topicId, topic.questions));
  startQuiz();
}

// 本番形式試験を開始（実際の配分で60問選出）
function startFullExam() {
  const exam = examData[state.currentExam];
  let selectedQuestions = [];

  exam.topics.forEach(function(topic) {
    const count = Math.round(60 * topic.percentage / 100);
    const tagged = tagQuestions(state.currentExam, topic.id, topic.questions);
    const shuffled = shuffleArray(tagged);
    selectedQuestions = selectedQuestions.concat(shuffled.slice(0, count));
  });

  state.questions = shuffleArray(selectedQuestions);
  startQuiz();
}

// 苦手問題モードで開始
function startWrongExam() {
  const exam = examData[state.currentExam];
  const wrongIds = getWrongQuestions(state.currentExam);
  let questions = [];

  exam.topics.forEach(function(topic) {
    topic.questions.forEach(function(q, i) {
      const id = state.currentExam + '_' + topic.id + '_' + i;
      if (wrongIds.indexOf(id) !== -1) {
        questions.push(Object.assign({}, q, { _id: id, _topicId: topic.id }));
      }
    });
  });

  state.questions = shuffleArray(questions);
  state.currentMode = 'wrong';
  startQuiz();
}

// クイズを開始
function startQuiz() {
  state.currentIndex = 0;
  state.score = 0;
  state.answered = false;
  state.selectedChoices = [];
  state.topicScores = {};
  stopTimer();

  // 本番形式のみ105分タイマーを開始
  if (state.currentMode === 'full') {
    startTimer(105 * 60);
  }

  renderQuestion();
  showScreen('quizScreen');
}

// 問題を描画
function renderQuestion() {
  const q = state.questions[state.currentIndex];
  const total = state.questions.length;
  const current = state.currentIndex + 1;

  // プログレスバーを更新
  const progress = (current - 1) / total * 100;
  document.getElementById('progressFill').style.width = progress + '%';
  document.getElementById('currentNum').textContent = current;
  document.getElementById('totalNum').textContent = total;

  // 問題タイプを表示
  const typeLabel = q.type === 'multiple'
    ? '複数選択（' + q.correct.length + 'つ選択）'
    : '単一選択';
  document.getElementById('questionType').textContent = typeLabel;

  // 問題文を表示
  document.getElementById('questionText').textContent = q.question;

  // 選択肢を描画
  const choicesContainer = document.getElementById('choices');
  choicesContainer.innerHTML = '';
  state.selectedChoices = [];

  q.choices.forEach(function(choice, index) {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = choice;
    btn.dataset.index = index;
    btn.addEventListener('click', function() {
      handleAnswer(index);
    });
    choicesContainer.appendChild(btn);
  });

  // 解説と次へボタンを隠す
  document.getElementById('explanation').classList.add('hidden');
  document.getElementById('nextBtn').classList.add('hidden');
  state.answered = false;
}

// 回答の処理
function handleAnswer(index) {
  if (state.answered) return;

  const q = state.questions[state.currentIndex];

  if (q.type === 'single') {
    // 単一選択：クリックで即判定
    state.answered = true;
    showResult([index]);
  } else {
    // 複数選択：指定数を選んだら自動判定
    const btn = document.querySelector('.choice-btn[data-index="' + index + '"]');
    if (btn.classList.contains('selected')) {
      btn.classList.remove('selected');
      state.selectedChoices = state.selectedChoices.filter(function(i) { return i !== index; });
    } else {
      btn.classList.add('selected');
      state.selectedChoices.push(index);
    }

    if (state.selectedChoices.length === q.correct.length) {
      state.answered = true;
      showResult(state.selectedChoices.slice());
    }
  }
}

// 正誤と解説を表示
function showResult(selectedIndices) {
  const q = state.questions[state.currentIndex];
  const sortedSelected = selectedIndices.slice().sort();
  const sortedCorrect = q.correct.slice().sort();
  const isCorrect = JSON.stringify(sortedSelected) === JSON.stringify(sortedCorrect);

  // 分野スコアを更新
  if (q._topicId) {
    if (!state.topicScores[q._topicId]) {
      state.topicScores[q._topicId] = { correct: 0, total: 0 };
    }
    state.topicScores[q._topicId].total++;
    if (isCorrect) state.topicScores[q._topicId].correct++;
  }

  if (isCorrect) {
    state.score++;
    // 正解したら苦手リストから削除
    if (q._id) removeWrongQuestion(state.currentExam, q._id);
  } else {
    // 不正解なら苦手リストに追加
    if (q._id) addWrongQuestion(state.currentExam, q._id);
  }

  // 選択肢に色をつける
  document.querySelectorAll('.choice-btn').forEach(function(btn, i) {
    if (q.correct.indexOf(i) !== -1) {
      btn.classList.add('correct');
    } else if (selectedIndices.indexOf(i) !== -1) {
      btn.classList.add('incorrect');
    }
    btn.disabled = true;
  });

  // 解説を表示
  const explanationEl = document.getElementById('explanation');
  const resultText = isCorrect ? '✅ 正解！' : '❌ 不正解';
  const labelClass = isCorrect ? 'correct-label' : 'incorrect-label';
  explanationEl.innerHTML =
    '<div class="result-label ' + labelClass + '">' + resultText + '</div>' +
    '<p>' + q.explanation + '</p>';
  explanationEl.classList.remove('hidden');

  // 次へボタンを表示
  document.getElementById('nextBtn').classList.remove('hidden');
}

// 次の問題へ
function nextQuestion() {
  state.currentIndex++;
  if (state.currentIndex >= state.questions.length) {
    renderResults();
  } else {
    renderQuestion();
  }
}

// ━━━ 結果画面 ━━━

// 分野別スコア内訳を描画
function renderTopicBreakdown() {
  const breakdown = document.getElementById('topicBreakdown');
  const exam = examData[state.currentExam];

  if (Object.keys(state.topicScores).length === 0) {
    breakdown.classList.add('hidden');
    return;
  }

  breakdown.classList.remove('hidden');
  breakdown.innerHTML = '<h3 class="breakdown-title">分野別スコア</h3>';

  exam.topics.forEach(function(topic) {
    const s = state.topicScores[topic.id];
    if (!s) return;
    const pct = Math.round(s.correct / s.total * 100);
    const barColor = pct >= 70 ? 'var(--success)' : pct >= 50 ? 'var(--accent)' : 'var(--error)';
    const row = document.createElement('div');
    row.className = 'breakdown-row';
    row.innerHTML =
      '<div class="breakdown-info">' +
        '<span class="breakdown-name">' + topic.name + '</span>' +
        '<span class="breakdown-score">' + s.correct + '/' + s.total + '問（' + pct + '%）</span>' +
      '</div>' +
      '<div class="breakdown-bar-wrap">' +
        '<div class="breakdown-bar" style="width:' + pct + '%; background:' + barColor + '"></div>' +
      '</div>';
    breakdown.appendChild(row);
  });
}

// スコア履歴を保存（最大10件）
function saveHistory(entry) {
  const data = JSON.parse(localStorage.getItem('sfExamHistory') || '[]');
  data.unshift(entry);
  if (data.length > 10) data.length = 10;
  localStorage.setItem('sfExamHistory', JSON.stringify(data));
}

// スコア履歴を描画
function renderHistory() {
  const data = JSON.parse(localStorage.getItem('sfExamHistory') || '[]');
  const section = document.getElementById('historySection');
  const list = document.getElementById('historyList');

  if (data.length === 0) {
    section.classList.add('hidden');
    return;
  }

  section.classList.remove('hidden');
  list.innerHTML = '';

  data.forEach(function(entry) {
    const exam = examData[entry.examId];
    const modeName = entry.mode === 'full' ? '本番形式'
      : entry.mode === 'wrong' ? '苦手問題' : '分野別';
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML =
      '<div class="history-main">' +
        '<span class="history-name">' + (exam ? exam.name : entry.examId) + '</span>' +
        '<span class="history-mode">' + modeName + '</span>' +
      '</div>' +
      '<div class="history-result">' +
        '<span class="history-pct ' + (entry.isPassed ? 'passed' : 'failed') + '">' + entry.percentage + '%</span>' +
        '<span class="history-detail">' + entry.score + '/' + entry.total + '問</span>' +
        '<span class="history-date">' + entry.date + '</span>' +
      '</div>';
    list.appendChild(item);
  });
}

// 結果画面を描画（完了時は保存データを削除）
function renderResults() {
  clearProgress();
  stopTimer();
  const total = state.questions.length;
  const percentage = Math.round(state.score / total * 100);
  const exam = examData[state.currentExam];
  const isPassed = percentage >= exam.passScore;

  document.getElementById('scorePercentage').textContent = percentage + '%';
  document.getElementById('scoreDetail').textContent = state.score + ' / ' + total + ' 問正解';
  document.getElementById('passLineInfo').textContent = '合格ライン: ' + exam.passScore + '%';

  const passFailEl = document.getElementById('passFailLabel');
  passFailEl.textContent = isPassed ? '合格' : '不合格';
  passFailEl.className = 'pass-fail-label ' + (isPassed ? 'passed' : 'failed');

  const circleEl = document.getElementById('scoreCircle');
  circleEl.className = 'score-circle ' + (isPassed ? 'passed' : 'failed');

  renderTopicBreakdown();

  saveHistory({
    examId: state.currentExam,
    mode: state.currentMode,
    score: state.score,
    total: total,
    percentage: percentage,
    isPassed: isPassed,
    date: new Date().toLocaleDateString('ja-JP')
  });

  showScreen('resultsScreen');
}

// 配列をシャッフル（Fisher-Yates）
function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
  return array;
}

// ━━━ イベントリスナー ━━━

document.addEventListener('DOMContentLoaded', function() {
  // 戻るボタン
  document.getElementById('backFromMode').addEventListener('click', renderExamSelect);
  document.getElementById('backFromTopic').addEventListener('click', renderModeSelect);

  // モード選択
  document.getElementById('modeTopicBtn').addEventListener('click', function() {
    state.currentMode = 'topic';
    renderTopicSelect();
  });
  document.getElementById('modeFullBtn').addEventListener('click', function() {
    state.currentMode = 'full';
    startFullExam();
  });
  document.getElementById('modeWrongBtn').addEventListener('click', function() {
    startWrongExam();
  });

  // 中断ボタン
  document.getElementById('pauseBtn').addEventListener('click', function() {
    document.getElementById('pauseModal').classList.remove('hidden');
  });

  // モーダル：続ける
  document.getElementById('modalContinue').addEventListener('click', function() {
    document.getElementById('pauseModal').classList.add('hidden');
  });

  // モーダル：中断（進捗を保存して分野選択へ）
  document.getElementById('modalPause').addEventListener('click', function() {
    document.getElementById('pauseModal').classList.add('hidden');
    stopTimer();
    saveProgress();
    if (state.currentMode === 'topic') {
      renderTopicSelect();
    } else {
      renderModeSelect();
    }
  });

  // モーダル：やめる（進捗を保存してトップへ）
  document.getElementById('modalQuit').addEventListener('click', function() {
    document.getElementById('pauseModal').classList.add('hidden');
    stopTimer();
    saveProgress();
    renderExamSelect();
  });

  // 再開バナー：続きから再開
  document.getElementById('resumeBtn').addEventListener('click', function() {
    const saved = localStorage.getItem('sfExamProgress');
    if (saved) resumeProgress(JSON.parse(saved));
  });

  // 再開バナー：削除
  document.getElementById('discardBtn').addEventListener('click', function() {
    clearProgress();
    document.getElementById('resumeBanner').classList.add('hidden');
  });

  // 分野選択画面の再開バナー：続きから再開
  document.getElementById('resumeBtnTopic').addEventListener('click', function() {
    const saved = localStorage.getItem('sfExamProgress');
    if (saved) resumeProgress(JSON.parse(saved));
  });

  // 分野選択画面の再開バナー：削除
  document.getElementById('discardBtnTopic').addEventListener('click', function() {
    clearProgress();
    document.getElementById('resumeBannerTopic').classList.add('hidden');
  });

  // 次の問題へ
  document.getElementById('nextBtn').addEventListener('click', nextQuestion);

  // 結果画面のボタン
  document.getElementById('backToTopBtn').addEventListener('click', renderExamSelect);
  document.getElementById('retryBtn').addEventListener('click', function() {
    if (state.currentMode === 'topic') {
      startTopicExam(state.currentTopic);
    } else if (state.currentMode === 'wrong') {
      startWrongExam();
    } else {
      startFullExam();
    }
  });

  // キーボードショートカット（1〜4で選択、Enter/Spaceで次へ）
  document.addEventListener('keydown', function(e) {
    if (document.getElementById('quizScreen').classList.contains('hidden')) return;
    if (!document.getElementById('pauseModal').classList.contains('hidden')) return;

    if (e.key >= '1' && e.key <= '4') {
      const index = parseInt(e.key) - 1;
      const btns = document.querySelectorAll('.choice-btn');
      if (btns[index] && !btns[index].disabled) {
        handleAnswer(index);
      }
    }

    if (e.key === 'Enter' || e.key === ' ') {
      if (state.answered) {
        e.preventDefault();
        const nextBtn = document.getElementById('nextBtn');
        if (!nextBtn.classList.contains('hidden')) {
          nextQuestion();
        }
      }
    }
  });

  // 初期画面を表示
  renderExamSelect();
});
