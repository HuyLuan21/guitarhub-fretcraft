(function () {
  'use strict';

  const Data = window.FretCraftData;
  const AudioMod = window.FretCraftAudio;
  const TunerMod = window.FretCraftTuner;
  const SVG = window.FretCraftSVG;

  if (!Data || !AudioMod || !TunerMod || !SVG) {
    return;
  }

  const STORAGE_KEY = 'fretcraft_studio_state_v1';
  const audio = new AudioMod.GuitarAudioEngine();
  const scheduler = new AudioMod.LookaheadScheduler(audio);

  const todayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  function loadPersisted() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) || {};
    } catch (_) {
      return {};
    }
  }

  const saved = loadPersisted();
  const today = todayISO();

  let streakDays = Number(saved.streakDays) || 1;
  let practiceSecondsToday = saved.practiceDate === today ? Number(saved.practiceSecondsToday) || 0 : 0;
  if (saved.practiceDate && saved.practiceDate !== today) {
    const prev = new Date(saved.practiceDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) streakDays += 1;
    else if (diffDays > 1) streakDays = 1;
  }

  const state = {
    activeTab: 'learn',
    activeClockMode: null, // 'jam' | 'metro' | 'switch_loop' | 'scale' | null
    toneMode: saved.toneMode || 'acoustic',
    tuningId: Data.TUNINGS[saved.tuningId] ? saved.tuningId : 'standard',
    leftHanded: Boolean(saved.leftHanded),
    volume: saved.volume !== undefined ? Number(saved.volume) : 0.8,
    muted: false,
    theme: saved.theme === 'light' ? 'light' : 'dark',

    // Learn & Practice
    activeStage: 1,
    completedLessons: new Set(Array.isArray(saved.completedLessons) ? saved.completedLessons : []),
    routineId: Data.PRACTICE_ROUTINES[0].id,
    routineBlockIdx: 0,
    routineSecondsLeft: Data.PRACTICE_ROUTINES[0].blocks[0].minutes * 60,
    routineRunning: false,
    routineIntervalId: null,
    routineCheckedBlocks: new Set(),
    practiceSecondsToday,
    streakDays,

    // Chords
    chordsSubMode: 'library', // 'library' | 'switch'
    chordSearch: '',
    chordCategory: 'all',
    selectedChordId: 'C',
    selectedVoicingIdx: 0,
    chordCapo: 0,

    // Switch Trainer
    switchChordA: 'C',
    switchVoicingA: 0,
    switchChordB: 'Am',
    switchVoicingB: 0,
    switchBpm: 72,
    switchBeatsPerChord: 4,
    switchRamp: false,
    switchBarCount: 0,
    switchActiveSide: 'A', // 'A' | 'B'
    switchBeatInChord: 0,
    drillSecondsLeft: 60,
    drillCount: 0,
    drillRunning: false,
    drillTimerId: null,
    bestSwitches: saved.bestSwitches || {},

    // Jam
    jamProgressionId: Data.PROGRESSIONS[0].id,
    jamChords: Data.PROGRESSIONS[0].chords.slice(),
    jamNotes: Data.PROGRESSIONS[0].notes,
    jamPatternId: Data.PROGRESSIONS[0].patternId,
    jamSlots: Data.getStrumPatternById(Data.PROGRESSIONS[0].patternId).slots.slice(),
    jamBpm: Data.PROGRESSIONS[0].bpm,
    jamLoop: true,
    jamClick: false,
    jamCapo: 0,
    jamActiveBar: 0,
    jamActiveSlot: -1,
    jamActiveBeat: 0,

    // Fretboard
    fbRoot: 9, // A
    fbScaleId: 'minor_pentatonic',
    fbPosition: 1,
    fbLabelMode: 'notes',
    fbOverlayIdx: -1,
    fbCapo: 0,
    fbBpm: 92,
    fbActiveNote: null,
    fbScaleSeq: [],
    fbScaleStep: 0,

    // Tuner & Metronome
    tunerMicActive: false,
    tunerStatusMsg: 'Microphone idle — click Start Microphone or use Reference Strings below.',
    tunerLiveInfo: null,
    tunerRepeatActive: false,
    tunerRepeatStringIdx: 0,
    tunerRepeatTimerId: null,

    metroBpm: 90,
    metroTimeSig: '4/4',
    metroSubdiv: 1,
    metroActiveBeat: -1,
    tapTimes: [],

    // Drills
    drillsSubMode: 'fretboard', // 'fretboard' | 'ear'
    quizScope: 'open_5',
    quizTarget: null, // { stringIdx, fret, pc, noteName, midi }
    quizAnswered: false,
    quizStreak: 0,
    quizBestStreak: Number(saved.quizBestStreak) || 0,
    quizCorrect: 0,
    quizTotal: 0,
    quizStringStats: saved.quizStringStats || [
      { c: 0, t: 0 },
      { c: 0, t: 0 },
      { c: 0, t: 0 },
      { c: 0, t: 0 },
      { c: 0, t: 0 },
      { c: 0, t: 0 }
    ],

    earMode: 'chords', // 'chords' | 'intervals'
    earDifficulty: 'beginner',
    earTarget: null,
    earAnswered: false,
    earStreak: 0,
    earCorrect: 0,
    earTotal: 0
  };

  function persistState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          toneMode: state.toneMode,
          tuningId: state.tuningId,
          leftHanded: state.leftHanded,
          volume: state.volume,
          theme: state.theme,
          completedLessons: Array.from(state.completedLessons),
          bestSwitches: state.bestSwitches,
          quizBestStreak: state.quizBestStreak,
          quizStringStats: state.quizStringStats,
          practiceDate: todayISO(),
          practiceSecondsToday: state.practiceSecondsToday,
          streakDays: state.streakDays
        })
      );
    } catch (_) {}
  }

  function $(id) {
    return document.getElementById(id);
  }

  function stopAllClocks() {
    scheduler.stop();
    const prevMode = state.activeClockMode;
    state.activeClockMode = null;

    if (prevMode === 'jam') {
      state.jamActiveSlot = -1;
      renderJamTransportState();
    } else if (prevMode === 'metro') {
      state.metroActiveBeat = -1;
      renderMetronomeState();
    } else if (prevMode === 'switch_loop') {
      state.switchBeatInChord = 0;
      renderSwitchLoopState();
    } else if (prevMode === 'scale') {
      state.fbActiveNote = null;
      renderFretboardSVGHost();
      updateScalePlayBtn();
    }
  }

  function recordPracticeActivity(sec) {
    state.practiceSecondsToday += sec || 5;
    persistState();
    const minEl = $('learn-stat-minutes');
    if (minEl) {
      minEl.textContent = `${Math.floor(state.practiceSecondsToday / 60)} min`;
    }
  }

  // ==================== HEADER & GLOBAL CONTROLS ====================
  function syncHeaderUI() {
    const toneSel = $('global-tone-select');
    if (toneSel) toneSel.value = state.toneMode;

    const tuningBtn = $('global-tuning-btn');
    if (tuningBtn) {
      const tuning = Data.TUNINGS[state.tuningId];
      tuningBtn.textContent = `Tuning: ${tuning.shortName}`;
    }

    const leftBtn = $('global-lefthanded-btn');
    if (leftBtn) {
      leftBtn.classList.toggle('is-selected', state.leftHanded);
      leftBtn.setAttribute('aria-pressed', state.leftHanded ? 'true' : 'false');
    }

    const muteBtn = $('global-mute-btn');
    if (muteBtn) {
      muteBtn.textContent = state.muted ? 'Muted' : 'Sound On';
      muteBtn.classList.toggle('fc-badge-error', state.muted);
    }

    const volRange = $('global-volume-range');
    if (volRange) volRange.value = String(Math.round(state.volume * 100));

    audio.setToneMode(state.toneMode);
    audio.setVolume(state.volume);
    audio.setMuted(state.muted);
  }

  function switchTab(tabId) {
    const valid = ['learn', 'chords', 'jam', 'fretboard', 'tuner', 'drills'];
    if (!valid.includes(tabId)) return;

    if (state.activeClockMode && tabId !== state.activeTab) {
      stopAllClocks();
    }
    if (state.tunerRepeatActive && tabId !== 'tuner') {
      stopTunerRepeat();
    }

    state.activeTab = tabId;
    valid.forEach((t) => {
      const btn = $(`tab-btn-${t}`);
      const panel = $(`panel-${t}`);
      if (btn) {
        btn.classList.toggle('is-active', t === tabId);
        btn.setAttribute('aria-selected', t === tabId ? 'true' : 'false');
      }
      if (panel) {
        panel.classList.toggle('fc-hidden', t !== tabId);
      }
    });

    renderActiveTab();
  }

  function renderActiveTab() {
    if (state.activeTab === 'learn') renderLearnTab();
    else if (state.activeTab === 'chords') renderChordsTab();
    else if (state.activeTab === 'jam') renderJamTab();
    else if (state.activeTab === 'fretboard') renderFretboardTab();
    else if (state.activeTab === 'tuner') renderTunerTab();
    else if (state.activeTab === 'drills') renderDrillsTab();
  }

  function launchAction(action) {
    if (!action || !action.tab) return;
    const p = action.params || {};
    stopAllClocks();

    if (action.tab === 'tuner') {
      if (p.tuning && Data.TUNINGS[p.tuning]) {
        state.tuningId = p.tuning;
        syncHeaderUI();
      }
      if (p.bpm) state.metroBpm = Number(p.bpm);
      switchTab('tuner');
      return;
    }

    if (action.tab === 'chords') {
      state.chordsSubMode = p.mode === 'switch' ? 'switch' : 'library';
      if (p.chordId) {
        state.selectedChordId = p.chordId;
        state.selectedVoicingIdx = Number(p.voicingIdx) || 0;
        state.chordCategory = 'all';
        state.chordSearch = '';
      }
      if (p.chordA) state.switchChordA = p.chordA;
      if (p.chordB) state.switchChordB = p.chordB;
      state.switchVoicingA = Number(p.voicingA) || 0;
      state.switchVoicingB = Number(p.voicingB) || 0;
      if (p.bpm) state.switchBpm = Number(p.bpm);
      switchTab('chords');
      return;
    }

    if (action.tab === 'jam') {
      if (p.progressionId) loadJamProgression(p.progressionId);
      if (p.patternId) loadJamPattern(p.patternId);
      if (p.bpm) state.jamBpm = Number(p.bpm);
      switchTab('jam');
      return;
    }

    if (action.tab === 'fretboard') {
      if (p.root !== undefined) state.fbRoot = Number(p.root);
      if (p.scaleId) state.fbScaleId = p.scaleId;
      if (p.position !== undefined) state.fbPosition = Number(p.position);
      if (p.overlayIdx !== undefined) state.fbOverlayIdx = Number(p.overlayIdx);
      switchTab('fretboard');
      return;
    }

    if (action.tab === 'drills') {
      state.drillsSubMode = p.subMode === 'ear' ? 'ear' : 'fretboard';
      if (p.scope) state.quizScope = p.scope;
      if (p.earMode) state.earMode = p.earMode;
      if (state.drillsSubMode === 'fretboard') nextFretboardQuizQuestion(false);
      else nextEarQuestion(false);
      switchTab('drills');
    }
  }

  // ==================== TAB 1: LEARN & ROUTINES ====================
  function formatClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function getActiveRoutine() {
    return Data.PRACTICE_ROUTINES.find((r) => r.id === state.routineId) || Data.PRACTICE_ROUTINES[0];
  }

  function selectRoutine(id) {
    stopRoutineTimer();
    state.routineId = id;
    state.routineBlockIdx = 0;
    state.routineCheckedBlocks = new Set();
    const routine = getActiveRoutine();
    state.routineSecondsLeft = routine.blocks[0].minutes * 60;
    renderLearnTab();
  }

  function startRoutineTimer() {
    if (state.routineRunning) {
      stopRoutineTimer();
      renderRoutineSection();
      return;
    }
    state.routineRunning = true;
    state.routineIntervalId = setInterval(() => {
      if (!state.routineRunning) return;
      state.routineSecondsLeft -= 1;
      if (state.routineSecondsLeft % 5 === 0) {
        recordPracticeActivity(5);
      }
      if (state.routineSecondsLeft <= 0) {
        const routine = getActiveRoutine();
        state.routineCheckedBlocks.add(state.routineBlockIdx);
        audio.playMetronomeClick(2);
        if (state.routineBlockIdx + 1 < routine.blocks.length) {
          state.routineBlockIdx += 1;
          state.routineSecondsLeft = routine.blocks[state.routineBlockIdx].minutes * 60;
        } else {
          stopRoutineTimer();
        }
      }
      renderRoutineSection();
    }, 1000);
    renderRoutineSection();
  }

  function stopRoutineTimer() {
    state.routineRunning = false;
    if (state.routineIntervalId !== null) {
      clearInterval(state.routineIntervalId);
      state.routineIntervalId = null;
    }
  }

  function renderRoutineSection() {
    const routine = getActiveRoutine();
    const sel = $('routine-select');
    if (sel && sel.options.length === 0) {
      Data.PRACTICE_ROUTINES.forEach((r) => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `${r.name} (${r.totalMinutes}m)`;
        sel.appendChild(opt);
      });
    }
    if (sel) sel.value = routine.id;

    const timerEl = $('routine-timer-display');
    if (timerEl) timerEl.textContent = formatClock(state.routineSecondsLeft);

    const startBtn = $('routine-start-btn');
    if (startBtn) {
      startBtn.textContent = state.routineRunning ? 'Pause Timer' : 'Start Block';
      startBtn.classList.toggle('fc-btn-primary', !state.routineRunning);
    }

    const descEl = $('routine-desc');
    if (descEl) descEl.textContent = routine.description;

    const listEl = $('routine-blocks-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    routine.blocks.forEach((blk, idx) => {
      const row = document.createElement('div');
      row.className = 'fc-surface-inset fc-flex-between';
      if (idx === state.routineBlockIdx) {
        row.style.borderColor = 'var(--primary)';
      }

      const left = document.createElement('label');
      left.className = 'fc-flex-row';
      left.style.cursor = 'pointer';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = state.routineCheckedBlocks.has(idx);
      chk.style.accentColor = 'var(--success)';
      chk.addEventListener('change', () => {
        if (chk.checked) state.routineCheckedBlocks.add(idx);
        else state.routineCheckedBlocks.delete(idx);
      });

      const title = document.createElement('span');
      title.textContent = `${idx + 1}. ${blk.title}`;
      title.style.fontWeight = idx === state.routineBlockIdx ? '700' : '500';

      const dur = document.createElement('span');
      dur.className = 'fc-badge';
      dur.textContent = `${blk.minutes}m`;

      left.appendChild(chk);
      left.appendChild(title);
      left.appendChild(dur);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'fc-btn fc-btn-sm';
      openBtn.textContent = 'Open Studio';
      openBtn.addEventListener('click', () => {
        state.routineBlockIdx = idx;
        state.routineSecondsLeft = blk.minutes * 60;
        launchAction(blk.action);
      });

      row.appendChild(left);
      row.appendChild(openBtn);
      listEl.appendChild(row);
    });
  }

  function renderLearnTab() {
    const totalLessons = Data.CURRICULUM.reduce((acc, st) => acc + st.lessons.length, 0);
    const doneCount = state.completedLessons.size;

    const minEl = $('learn-stat-minutes');
    if (minEl) minEl.textContent = `${Math.floor(state.practiceSecondsToday / 60)} min`;
    const streakEl = $('learn-stat-streak');
    if (streakEl) streakEl.textContent = `${state.streakDays} day${state.streakDays === 1 ? '' : 's'}`;
    const compEl = $('learn-stat-completed');
    if (compEl) compEl.textContent = `${doneCount} / ${totalLessons} lessons`;

    const barEl = $('learn-progress-fill');
    if (barEl) {
      const pct = totalLessons > 0 ? Math.round((doneCount / totalLessons) * 100) : 0;
      barEl.style.width = `${pct}%`;
    }

    renderRoutineSection();

    // Stage pills
    const pillsEl = $('curriculum-stage-pills');
    if (pillsEl) {
      pillsEl.innerHTML = '';
      Data.CURRICULUM.forEach((st) => {
        const doneInStage = st.lessons.filter((l) => state.completedLessons.has(l.id)).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `stage-pill-${st.stage}`;
        btn.className = `fc-btn fc-btn-sm fc-btn-pill${state.activeStage === st.stage ? ' is-selected' : ''}`;
        btn.textContent = `Stage ${st.stage} (${doneInStage}/${st.lessons.length})`;
        btn.addEventListener('click', () => {
          state.activeStage = st.stage;
          renderLearnTab();
        });
        pillsEl.appendChild(btn);
      });
    }

    const stageObj = Data.CURRICULUM.find((s) => s.stage === state.activeStage) || Data.CURRICULUM[0];
    const titleEl = $('curriculum-stage-title');
    if (titleEl) titleEl.textContent = `Stage ${stageObj.stage}: ${stageObj.title}`;
    const goalEl = $('curriculum-stage-goal');
    if (goalEl) goalEl.textContent = stageObj.goal;

    const gridEl = $('curriculum-lessons-grid');
    if (!gridEl) return;
    gridEl.innerHTML = '';

    stageObj.lessons.forEach((lesson) => {
      const isDone = state.completedLessons.has(lesson.id);
      const card = document.createElement('article');
      card.className = 'fc-card';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.justifyContent = 'space-between';
      card.style.gap = '12px';

      const top = document.createElement('div');
      top.style.display = 'flex';
      top.style.flexDirection = 'column';
      top.style.gap = '8px';

      const hdr = document.createElement('div');
      hdr.className = 'fc-flex-between';
      const h3 = document.createElement('h3');
      h3.className = 'fc-section-title';
      h3.style.margin = '0';
      h3.textContent = lesson.title;
      const badge = document.createElement('span');
      badge.className = `fc-badge${isDone ? ' fc-badge-success' : ''}`;
      badge.textContent = isDone ? 'Completed' : lesson.duration;
      hdr.appendChild(h3);
      hdr.appendChild(badge);

      const objP = document.createElement('p');
      objP.className = 'fc-muted';
      objP.style.margin = '0';
      objP.textContent = lesson.objective;

      const ul = document.createElement('ol');
      ul.style.margin = '4px 0';
      ul.style.paddingLeft = '18px';
      ul.style.fontSize = '13px';
      lesson.steps.forEach((step) => {
        const li = document.createElement('li');
        li.style.marginBottom = '4px';
        li.textContent = step;
        ul.appendChild(li);
      });

      const fixBox = document.createElement('div');
      fixBox.className = 'fc-surface-inset';
      fixBox.style.fontSize = '12px';
      fixBox.style.color = 'var(--muted-foreground)';
      fixBox.textContent = lesson.mistakeFix;

      top.appendChild(hdr);
      top.appendChild(objP);
      top.appendChild(ul);
      top.appendChild(fixBox);

      const actions = document.createElement('div');
      actions.className = 'fc-flex-between';

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.id = `lesson-complete-${lesson.id}`;
      doneBtn.className = `fc-btn fc-btn-sm${isDone ? ' fc-btn-success' : ''}`;
      doneBtn.textContent = isDone ? 'Completed ✓' : 'Mark Complete';
      doneBtn.addEventListener('click', () => {
        if (state.completedLessons.has(lesson.id)) {
          state.completedLessons.delete(lesson.id);
        } else {
          state.completedLessons.add(lesson.id);
          recordPracticeActivity(60);
        }
        persistState();
        renderLearnTab();
      });

      const launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.id = `lesson-launch-${lesson.id}`;
      launchBtn.className = 'fc-btn fc-btn-sm fc-btn-primary';
      launchBtn.textContent = `${lesson.launchLabel} →`;
      launchBtn.addEventListener('click', () => launchAction(lesson.launchAction));

      actions.appendChild(doneBtn);
      actions.appendChild(launchBtn);

      card.appendChild(top);
      card.appendChild(actions);
      gridEl.appendChild(card);
    });
  }

  // ==================== TAB 2: CHORDS & SWITCH TRAINER ====================
  function getFilteredChords() {
    const q = state.chordSearch.trim().toLowerCase();
    return Data.CHORDS.filter((c) => {
      if (state.chordCategory !== 'all' && c.category !== state.chordCategory) return false;
      if (!q) return true;
      return (
        c.symbol.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.quality.toLowerCase().includes(q)
      );
    });
  }

  function renderChordsTab() {
    const isSwitch = state.chordsSubMode === 'switch';
    const libBtn = $('chords-sub-library');
    const swBtn = $('chords-sub-switch');
    const libView = $('chords-library-view');
    const swView = $('chords-switch-view');

    if (libBtn) libBtn.classList.toggle('is-selected', !isSwitch);
    if (swBtn) swBtn.classList.toggle('is-selected', isSwitch);
    if (libView) libView.classList.toggle('fc-hidden', isSwitch);
    if (swView) swView.classList.toggle('fc-hidden', !isSwitch);

    if (isSwitch) {
      renderSwitchTrainer();
    } else {
      renderChordLibrary();
    }
  }

  function renderChordLibrary() {
    const catHost = $('chord-category-pills');
    const cats = [
      { id: 'all', label: 'All' },
      { id: 'open', label: 'Open' },
      { id: 'barre', label: 'Barre' },
      { id: 'seventh', label: '7th' },
      { id: 'sus_add', label: 'Sus/Add' },
      { id: 'power', label: 'Power' }
    ];
    if (catHost) {
      catHost.innerHTML = '';
      cats.forEach((cat) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = `chord-cat-${cat.id}`;
        b.className = `fc-btn fc-btn-sm fc-btn-pill${state.chordCategory === cat.id ? ' is-selected' : ''}`;
        b.textContent = cat.label;
        b.addEventListener('click', () => {
          state.chordCategory = cat.id;
          renderChordLibrary();
        });
        catHost.appendChild(b);
      });
    }

    const listHost = $('chord-selector-grid');
    const filtered = getFilteredChords();
    if (listHost) {
      listHost.innerHTML = '';
      if (filtered.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'fc-muted';
        empty.textContent = 'No matching chords found.';
        listHost.appendChild(empty);
      } else {
        filtered.forEach((ch) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = `chord-pick-${ch.id}`;
          btn.className = `fc-chord-chip${state.selectedChordId === ch.id ? ' is-selected' : ''}`;
          btn.textContent = ch.symbol;
          btn.addEventListener('click', () => {
            state.selectedChordId = ch.id;
            state.selectedVoicingIdx = 0;
            renderChordInspector();
            listHost.querySelectorAll('.fc-chord-chip').forEach((el) => {
              el.classList.toggle('is-selected', el.id === `chord-pick-${ch.id}`);
            });
            const tuning = Data.TUNINGS[state.tuningId];
            const v = ch.voicings[0];
            audio.strumChord(v.frets, tuning.midi, { direction: 'down', capo: state.chordCapo });
            recordPracticeActivity(3);
          });
          listHost.appendChild(btn);
        });
      }
    }

    renderChordInspector();
  }

  function renderChordInspector() {
    const chord = Data.getChordById(state.selectedChordId);
    const vIdx = Math.min(state.selectedVoicingIdx, chord.voicings.length - 1);
    const voicing = chord.voicings[vIdx];
    const tuning = Data.TUNINGS[state.tuningId];

    const symEl = $('chord-detail-symbol');
    if (symEl) symEl.textContent = chord.symbol;
    const nameEl = $('chord-detail-name');
    if (nameEl) nameEl.textContent = `${chord.name} · ${chord.quality}`;

    const capoBadge = $('chord-capo-badge');
    if (capoBadge) {
      if (state.chordCapo > 0) {
        const sounding = Data.transposeChordSymbol(chord.symbol, state.chordCapo);
        capoBadge.textContent = `Capo ${state.chordCapo} → Sounds as ${sounding}`;
        capoBadge.classList.remove('fc-hidden');
      } else {
        capoBadge.classList.add('fc-hidden');
      }
    }

    const capoSel = $('chord-capo-select');
    if (capoSel) capoSel.value = String(state.chordCapo);

    const vTabs = $('chord-voicing-tabs');
    if (vTabs) {
      vTabs.innerHTML = '';
      chord.voicings.forEach((v, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = `chord-voicing-btn-${idx}`;
        b.className = `fc-btn fc-btn-sm${idx === vIdx ? ' is-selected' : ''}`;
        b.textContent = v.label;
        b.addEventListener('click', () => {
          state.selectedVoicingIdx = idx;
          renderChordInspector();
          audio.strumChord(v.frets, tuning.midi, { direction: 'down', capo: state.chordCapo });
        });
        vTabs.appendChild(b);
      });
    }

    const diagHost = $('chord-diagram-host');
    if (diagHost) {
      diagHost.innerHTML = SVG.renderChordDiagramSVG(voicing, {
        leftHanded: state.leftHanded,
        capo: state.chordCapo,
        interactive: true,
        stringLabels: tuning.labels
      });

      diagHost.querySelectorAll('[data-pluck-string]').forEach((el) => {
        const trigger = () => {
          const s = Number(el.getAttribute('data-pluck-string'));
          if (voicing.frets[s] >= 0) {
            const midi = tuning.midi[s] + voicing.frets[s] + state.chordCapo;
            audio.pluckNote(midi, { gain: 0.78 });
            recordPracticeActivity(2);
          }
        };
        el.addEventListener('click', trigger);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            trigger();
          }
        });
      });
    }

    const tonesEl = $('chord-tones-readout');
    if (tonesEl) {
      const notes = [];
      for (let s = 0; s < 6; s += 1) {
        if (voicing.frets[s] >= 0) {
          const midi = tuning.midi[s] + voicing.frets[s] + state.chordCapo;
          notes.push(Data.midiToNoteName(midi).full);
        }
      }
      const formula = chord.intervals.map((i) => Data.INTERVAL_LABELS[i]).join(' - ');
      tonesEl.textContent = `Formula: ${formula}   |   Strings sounding: ${notes.join(' · ')}`;
    }

    const tipEl = $('chord-tip-readout');
    if (tipEl) tipEl.textContent = voicing.tip;
  }

  // ---- Chord Switch Trainer ----
  const SWITCH_PRESETS = [
    { label: 'Em ↔ A', a: 'Em', va: 0, b: 'A', vb: 0 },
    { label: 'D ↔ G (4-Finger)', a: 'D', va: 0, b: 'G', vb: 1 },
    { label: 'C ↔ Am', a: 'C', va: 0, b: 'Am', vb: 0 },
    { label: 'G ↔ C', a: 'G', va: 0, b: 'C', vb: 0 },
    { label: 'C ↔ F (Mini)', a: 'C', va: 0, b: 'F', vb: 0 },
    { label: 'E7 ↔ A7', a: 'E7', va: 0, b: 'A7', vb: 0 }
  ];

  function populateChordSelect(selectEl, selectedId) {
    if (!selectEl) return;
    if (selectEl.options.length === 0) {
      Data.CHORDS.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.symbol} — ${c.name}`;
        selectEl.appendChild(opt);
      });
    }
    selectEl.value = selectedId;
  }

  function getSwitchPairKey() {
    return `${state.switchChordA}_${state.switchChordB}`;
  }

  function renderSwitchTrainer() {
    const presetsEl = $('switch-preset-pills');
    if (presetsEl) {
      presetsEl.innerHTML = '';
      SWITCH_PRESETS.forEach((p, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = `switch-preset-${idx}`;
        const active = state.switchChordA === p.a && state.switchChordB === p.b;
        b.className = `fc-btn fc-btn-sm fc-btn-pill${active ? ' is-selected' : ''}`;
        b.textContent = p.label;
        b.addEventListener('click', () => {
          state.switchChordA = p.a;
          state.switchVoicingA = p.va;
          state.switchChordB = p.b;
          state.switchVoicingB = p.vb;
          resetSwitchDrill();
          renderSwitchTrainer();
        });
        presetsEl.appendChild(b);
      });
    }

    const selA = $('switch-chord-a');
    const selB = $('switch-chord-b');
    populateChordSelect(selA, state.switchChordA);
    populateChordSelect(selB, state.switchChordB);

    const chA = Data.getChordById(state.switchChordA);
    const chB = Data.getChordById(state.switchChordB);
    const vA = chA.voicings[Math.min(state.switchVoicingA, chA.voicings.length - 1)];
    const vB = chB.voicings[Math.min(state.switchVoicingB, chB.voicings.length - 1)];
    const analysis = Data.analyzeChordTransition(vA, vB);
    const anchorSet = new Set(analysis.anchors.map((a) => a.stringIdx));
    const tuning = Data.TUNINGS[state.tuningId];

    const titleA = $('switch-title-a');
    const titleB = $('switch-title-b');
    if (titleA) titleA.textContent = `${chA.symbol} (${vA.label})`;
    if (titleB) titleB.textContent = `${chB.symbol} (${vB.label})`;

    const diagA = $('switch-diagram-a');
    const diagB = $('switch-diagram-b');
    if (diagA) {
      diagA.innerHTML = SVG.renderChordDiagramSVG(vA, {
        leftHanded: state.leftHanded,
        anchorStrings: anchorSet,
        compact: true,
        stringLabels: tuning.labels
      });
    }
    if (diagB) {
      diagB.innerHTML = SVG.renderChordDiagramSVG(vB, {
        leftHanded: state.leftHanded,
        anchorStrings: anchorSet,
        compact: true,
        stringLabels: tuning.labels
      });
    }

    const anchorEl = $('switch-anchor-summary');
    if (anchorEl) anchorEl.textContent = analysis.summary;

    renderSwitchDrillState();
    renderSwitchLoopState();
  }

  function renderSwitchDrillState() {
    const timerEl = $('switch-drill-timer');
    if (timerEl) timerEl.textContent = `${state.drillSecondsLeft}s`;
    const countEl = $('switch-drill-count');
    if (countEl) countEl.textContent = String(state.drillCount);
    const bestEl = $('switch-drill-best');
    const best = state.bestSwitches[getSwitchPairKey()] || 0;
    if (bestEl) {
      let tier = 'Building';
      if (best >= 60) tier = 'Fluent (60+)';
      else if (best >= 30) tier = 'Solid (30+)';
      bestEl.textContent = `${best} (${tier})`;
    }
    const startBtn = $('switch-drill-start-btn');
    if (startBtn) startBtn.textContent = state.drillRunning ? 'Pause 60s' : 'Start 60s Drill';
  }

  function toggleSwitchDrill() {
    if (state.drillRunning) {
      state.drillRunning = false;
      if (state.drillTimerId !== null) {
        clearInterval(state.drillTimerId);
        state.drillTimerId = null;
      }
      renderSwitchDrillState();
      return;
    }
    if (state.drillSecondsLeft <= 0) {
      state.drillSecondsLeft = 60;
      state.drillCount = 0;
    }
    state.drillRunning = true;
    state.drillTimerId = setInterval(() => {
      state.drillSecondsLeft -= 1;
      if (state.drillSecondsLeft <= 0) {
        state.drillSecondsLeft = 0;
        state.drillRunning = false;
        clearInterval(state.drillTimerId);
        state.drillTimerId = null;
        audio.playMetronomeClick(2);
        const key = getSwitchPairKey();
        if (state.drillCount > (state.bestSwitches[key] || 0)) {
          state.bestSwitches[key] = state.drillCount;
          persistState();
        }
      }
      renderSwitchDrillState();
    }, 1000);
    renderSwitchDrillState();
  }

  function incrementSwitchDrill() {
    if (!state.drillRunning && state.drillSecondsLeft === 60) {
      toggleSwitchDrill();
    }
    if (state.drillSecondsLeft <= 0) return;
    state.drillCount += 1;
    const key = getSwitchPairKey();
    if (state.drillCount > (state.bestSwitches[key] || 0)) {
      state.bestSwitches[key] = state.drillCount;
      persistState();
    }
    const useA = state.drillCount % 2 === 1;
    const ch = Data.getChordById(useA ? state.switchChordA : state.switchChordB);
    const vIdx = useA ? state.switchVoicingA : state.switchVoicingB;
    const v = ch.voicings[Math.min(vIdx, ch.voicings.length - 1)];
    audio.strumChord(v.frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down' });
    recordPracticeActivity(2);
    renderSwitchDrillState();
  }

  function resetSwitchDrill() {
    state.drillRunning = false;
    if (state.drillTimerId !== null) {
      clearInterval(state.drillTimerId);
      state.drillTimerId = null;
    }
    state.drillSecondsLeft = 60;
    state.drillCount = 0;
    renderSwitchDrillState();
  }

  function renderSwitchLoopState() {
    const bpmRange = $('switch-bpm-range');
    const bpmVal = $('switch-bpm-val');
    const beatsSel = $('switch-beats-select');
    const rampChk = $('switch-ramp-chk');
    const loopBtn = $('switch-loop-toggle-btn');
    const statusEl = $('switch-loop-status');
    const cardA = $('switch-card-a');
    const cardB = $('switch-card-b');

    if (bpmRange) bpmRange.value = String(state.switchBpm);
    if (bpmVal) bpmVal.textContent = `${state.switchBpm} BPM`;
    if (beatsSel) beatsSel.value = String(state.switchBeatsPerChord);
    if (rampChk) rampChk.checked = state.switchRamp;

    const isRunning = state.activeClockMode === 'switch_loop';
    if (loopBtn) {
      loopBtn.textContent = isRunning ? 'Stop Auto-Switch' : 'Start Auto-Switch';
      loopBtn.classList.toggle('fc-btn-primary', !isRunning);
    }
    if (statusEl) {
      statusEl.textContent = isRunning
        ? `Playing ${state.switchActiveSide === 'A' ? state.switchChordA : state.switchChordB} (Beat ${state.switchBeatInChord + 1}/${state.switchBeatsPerChord})`
        : 'Ready for timed chord switching';
    }
    if (cardA) cardA.style.borderColor = isRunning && state.switchActiveSide === 'A' ? 'var(--primary)' : '';
    if (cardB) cardB.style.borderColor = isRunning && state.switchActiveSide === 'B' ? 'var(--primary)' : '';
  }

  function toggleSwitchLoop() {
    if (state.activeClockMode === 'switch_loop') {
      stopAllClocks();
      return;
    }
    stopAllClocks();
    state.activeClockMode = 'switch_loop';
    state.switchBarCount = 0;

    scheduler.start(
      state.switchBpm,
      1,
      (stepIdx, stepTime) => {
        const beats = state.switchBeatsPerChord;
        const beatInPair = stepIdx % (beats * 2);
        const side = beatInPair < beats ? 'A' : 'B';
        const beatInChord = beatInPair % beats;

        if (beatInChord === 0) {
          const ch = Data.getChordById(side === 'A' ? state.switchChordA : state.switchChordB);
          const vIdx = side === 'A' ? state.switchVoicingA : state.switchVoicingB;
          const v = ch.voicings[Math.min(vIdx, ch.voicings.length - 1)];
          audio.strumChord(v.frets, Data.TUNINGS[state.tuningId].midi, {
            time: stepTime,
            direction: 'down',
            gain: 0.72
          });
          audio.playMetronomeClick(2, stepTime);

          if (state.switchRamp && stepIdx > 0 && stepIdx % (beats * 4) === 0) {
            state.switchBpm = Math.min(180, state.switchBpm + 5);
            scheduler.setBpm(state.switchBpm);
          }
        } else {
          audio.playMetronomeClick(1, stepTime);
        }
      },
      (stepIdx) => {
        const beats = state.switchBeatsPerChord;
        const beatInPair = stepIdx % (beats * 2);
        state.switchActiveSide = beatInPair < beats ? 'A' : 'B';
        state.switchBeatInChord = beatInPair % beats;
        if (stepIdx % 4 === 0) recordPracticeActivity(3);
        renderSwitchLoopState();
      }
    );

    renderSwitchLoopState();
  }

  // ==================== TAB 3: JAM (PROGRESSIONS & STRUMMING) ====================
  function loadJamProgression(id) {
    const prog = Data.PROGRESSIONS.find((p) => p.id === id) || Data.PROGRESSIONS[0];
    state.jamProgressionId = prog.id;
    state.jamChords = prog.chords.slice();
    state.jamNotes = prog.notes;
    state.jamBpm = prog.bpm;
    loadJamPattern(prog.patternId);
    state.jamActiveBar = 0;
  }

  function loadJamPattern(patternId) {
    const pat = Data.getStrumPatternById(patternId);
    state.jamPatternId = pat.id;
    state.jamSlots = pat.slots.slice();
  }

  function renderJamTab() {
    const progSel = $('jam-progression-select');
    if (progSel) {
      if (progSel.options.length === 0) {
        Data.PROGRESSIONS.forEach((p) => {
          const opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = `${p.name} (${p.genre})`;
          progSel.appendChild(opt);
        });
      }
      progSel.value = state.jamProgressionId;
    }

    const patSel = $('jam-pattern-select');
    if (patSel) {
      if (patSel.options.length === 0) {
        Data.STRUM_PATTERNS.forEach((pat) => {
          const opt = document.createElement('option');
          opt.value = pat.id;
          opt.textContent = `${pat.name} (${pat.timeSig})`;
          patSel.appendChild(opt);
        });
      }
      patSel.value = state.jamPatternId;
    }

    const addSel = $('jam-add-chord-select');
    populateChordSelect(addSel, addSel ? addSel.value || 'G' : 'G');

    const capoSel = $('jam-capo-select');
    if (capoSel) capoSel.value = String(state.jamCapo);

    const bpmRange = $('jam-bpm-range');
    if (bpmRange) bpmRange.value = String(state.jamBpm);
    const bpmVal = $('jam-bpm-val');
    if (bpmVal) bpmVal.textContent = `${state.jamBpm} BPM`;

    const loopBtn = $('jam-loop-btn');
    if (loopBtn) loopBtn.classList.toggle('is-selected', state.jamLoop);
    const clickBtn = $('jam-click-btn');
    if (clickBtn) clickBtn.classList.toggle('is-selected', state.jamClick);

    const notesEl = $('jam-progression-notes');
    if (notesEl) notesEl.textContent = state.jamNotes || 'Custom chord progression — click any bar to preview or jump.';

    const pat = Data.getStrumPatternById(state.jamPatternId);
    const feelEl = $('jam-pattern-feel');
    if (feelEl) feelEl.textContent = `${pat.feel} Click any slot above to customize (↓ / ↑ / × / B / ·).`;

    renderJamStage();
    renderJamTransportState();
  }

  function renderJamStage() {
    const chords = state.jamChords.length ? state.jamChords : ['G'];
    const currIdx = Math.min(state.jamActiveBar, chords.length - 1);
    const nextIdx = (currIdx + 1) % chords.length;
    const currChord = Data.getChordById(chords[currIdx]);
    const nextChord = Data.getChordById(chords[nextIdx]);
    const tuning = Data.TUNINGS[state.tuningId];

    const currSym = $('jam-current-symbol');
    if (currSym) {
      const disp = state.jamCapo > 0 ? Data.transposeChordSymbol(currChord.symbol, state.jamCapo) : currChord.symbol;
      currSym.textContent = state.jamCapo > 0 ? `${currChord.symbol} (${disp})` : currChord.symbol;
    }

    const nextSym = $('jam-next-symbol');
    if (nextSym) {
      const disp = state.jamCapo > 0 ? Data.transposeChordSymbol(nextChord.symbol, state.jamCapo) : nextChord.symbol;
      nextSym.textContent = state.jamCapo > 0 ? `${nextChord.symbol} (${disp})` : nextChord.symbol;
    }

    const currDiag = $('jam-current-diagram');
    if (currDiag) {
      currDiag.innerHTML = SVG.renderChordDiagramSVG(currChord.voicings[0], {
        leftHanded: state.leftHanded,
        capo: state.jamCapo,
        stringLabels: tuning.labels
      });
    }

    const nextDiag = $('jam-next-diagram');
    if (nextDiag) {
      nextDiag.innerHTML = SVG.renderChordDiagramSVG(nextChord.voicings[0], {
        leftHanded: state.leftHanded,
        capo: state.jamCapo,
        compact: true,
        stringLabels: tuning.labels
      });
    }

    // Bar strip
    const strip = $('jam-bar-strip');
    if (strip) {
      strip.innerHTML = '';
      chords.forEach((cid, idx) => {
        const ch = Data.getChordById(cid);
        const tile = document.createElement('div');
        tile.id = `jam-bar-tile-${idx}`;
        tile.className = `fc-bar-tile${idx === currIdx ? ' is-active' : ''}`;
        tile.setAttribute('role', 'button');
        tile.setAttribute('tabindex', '0');

        const barNum = document.createElement('span');
        barNum.style.fontSize = '12px';
        barNum.style.opacity = '0.8';
        barNum.textContent = `Bar ${idx + 1}`;

        const sym = document.createElement('span');
        sym.style.fontSize = '15px';
        sym.style.fontWeight = '700';
        sym.textContent = ch.symbol;

        tile.appendChild(barNum);
        tile.appendChild(sym);

        if (chords.length > 1) {
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'fc-bar-remove';
          rm.textContent = '×';
          rm.setAttribute('aria-label', `Remove bar ${idx + 1}`);
          rm.addEventListener('click', (e) => {
            e.stopPropagation();
            state.jamChords.splice(idx, 1);
            if (state.jamActiveBar >= state.jamChords.length) state.jamActiveBar = 0;
            renderJamStage();
          });
          tile.appendChild(rm);
        }

        const jump = () => {
          state.jamActiveBar = idx;
          renderJamStage();
          if (state.activeClockMode !== 'jam') {
            audio.strumChord(ch.voicings[0].frets, tuning.midi, { direction: 'down', capo: state.jamCapo });
          }
        };
        tile.addEventListener('click', jump);
        tile.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            jump();
          }
        });
        strip.appendChild(tile);
      });
    }

    // Strum rail SVG
    const railHost = $('jam-strum-rail-host');
    if (railHost) {
      railHost.innerHTML = SVG.renderStrumRailSVG({ slots: state.jamSlots }, state.jamActiveSlot, true);
      const cycle = ['D', 'U', 'x', 'B', '-'];
      railHost.querySelectorAll('[data-strum-slot]').forEach((el) => {
        const toggleSlot = () => {
          const idx = Number(el.getAttribute('data-strum-slot'));
          const cur = state.jamSlots[idx];
          const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
          state.jamSlots[idx] = next;
          renderJamStage();
        };
        el.addEventListener('click', toggleSlot);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleSlot();
          }
        });
      });
    }

    // Beat dots
    const beatHost = $('jam-beat-dots');
    if (beatHost) {
      const beatsPerBar = Math.max(1, Math.floor(state.jamSlots.length / 2));
      beatHost.innerHTML = '';
      for (let b = 0; b < beatsPerBar; b += 1) {
        const dot = document.createElement('span');
        const isCurrent = state.activeClockMode === 'jam' && state.jamActiveBeat === b;
        dot.className = `fc-beat-dot${b === 0 ? ' is-downbeat' : ''}${isCurrent ? ' is-active' : ''}`;
        beatHost.appendChild(dot);
      }
    }
  }

  function renderJamTransportState() {
    const playBtn = $('jam-play-btn');
    const isPlaying = state.activeClockMode === 'jam';
    if (playBtn) {
      playBtn.textContent = isPlaying ? 'Pause Jam' : 'Play Jam';
      playBtn.classList.toggle('fc-btn-primary', !isPlaying);
    }
  }

  function toggleJamPlayback() {
    if (state.activeClockMode === 'jam') {
      stopAllClocks();
      return;
    }
    stopAllClocks();
    if (!state.jamChords.length) return;
    state.activeClockMode = 'jam';
    const slotsPerBar = state.jamSlots.length;
    const startBarOffset = state.jamActiveBar;

    scheduler.start(
      state.jamBpm,
      2, // 8th-note grid
      (stepIdx, stepTime) => {
        const totalBars = state.jamChords.length;
        const barNumber = startBarOffset + Math.floor(stepIdx / slotsPerBar);
        if (!state.jamLoop && barNumber >= startBarOffset + totalBars) {
          return;
        }
        const barIdx = barNumber % totalBars;
        const slotIdx = stepIdx % slotsPerBar;
        const sym = state.jamSlots[slotIdx];
        const chord = Data.getChordById(state.jamChords[barIdx]);
        const voicing = chord.voicings[0];
        const tuning = Data.TUNINGS[state.tuningId];
        const isFirstSlotOfBar = slotIdx === 0;

        if (state.jamClick && slotIdx % 2 === 0) {
          audio.playMetronomeClick(slotIdx === 0 ? 2 : 1, stepTime);
        }

        if (sym === 'D') {
          audio.strumChord(voicing.frets, tuning.midi, {
            time: stepTime,
            direction: 'down',
            capo: state.jamCapo,
            gain: isFirstSlotOfBar ? 0.72 : 0.54,
            dampPrevious: isFirstSlotOfBar
          });
        } else if (sym === 'U') {
          audio.strumChord(voicing.frets, tuning.midi, {
            time: stepTime,
            direction: 'up',
            capo: state.jamCapo,
            gain: 0.45,
            dampPrevious: false
          });
        } else if (sym === 'B') {
          audio.strumChord(voicing.frets, tuning.midi, {
            time: stepTime,
            direction: 'bass',
            capo: state.jamCapo,
            gain: 0.75,
            dampPrevious: isFirstSlotOfBar
          });
        } else if (sym === 'x') {
          audio.strumChord(voicing.frets, tuning.midi, {
            time: stepTime,
            direction: 'mute',
            gain: 0.5
          });
        }
      },
      (stepIdx) => {
        const totalBars = state.jamChords.length;
        const barNumber = startBarOffset + Math.floor(stepIdx / slotsPerBar);
        if (!state.jamLoop && barNumber >= startBarOffset + totalBars) {
          stopAllClocks();
          return;
        }
        state.jamActiveBar = barNumber % totalBars;
        state.jamActiveSlot = stepIdx % slotsPerBar;
        state.jamActiveBeat = Math.floor(state.jamActiveSlot / 2);
        if (stepIdx % 8 === 0) recordPracticeActivity(3);
        renderJamStage();
      }
    );

    renderJamTransportState();
  }

  // ==================== TAB 4: FRETBOARD & SCALES ====================
  function renderFretboardTab() {
    const rootSel = $('fb-root-select');
    if (rootSel) {
      if (rootSel.options.length === 0) {
        Data.NOTE_NAMES_SHARP.forEach((n, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = `${n} (${Data.NOTE_NAMES_FLAT[idx] !== n ? `${Data.NOTE_NAMES_FLAT[idx]}` : n})`;
          if (Data.NOTE_NAMES_FLAT[idx] === n) opt.textContent = n;
          rootSel.appendChild(opt);
        });
      }
      rootSel.value = String(state.fbRoot);
    }

    const scaleSel = $('fb-scale-select');
    if (scaleSel) {
      if (scaleSel.options.length === 0) {
        Data.SCALES.forEach((sc) => {
          const opt = document.createElement('option');
          opt.value = sc.id;
          opt.textContent = sc.name;
          scaleSel.appendChild(opt);
        });
      }
      scaleSel.value = state.fbScaleId;
    }

    const posSel = $('fb-position-select');
    if (posSel) posSel.value = String(state.fbPosition);

    const capoSel = $('fb-capo-select');
    if (capoSel) capoSel.value = String(state.fbCapo);

    const bpmRange = $('fb-bpm-range');
    if (bpmRange) bpmRange.value = String(state.fbBpm);
    const bpmVal = $('fb-bpm-val');
    if (bpmVal) bpmVal.textContent = `${state.fbBpm} BPM`;

    // Label mode pills
    ['notes', 'intervals', 'degrees'].forEach((m) => {
      const btn = $(`fb-lbl-${m}`);
      if (btn) btn.classList.toggle('is-selected', state.fbLabelMode === m);
    });

    // Chord tone overlay dropdown
    const overlaySel = $('fb-overlay-select');
    if (overlaySel) {
      const triads = Data.getDiatonicTriads(state.fbRoot, state.fbScaleId);
      overlaySel.innerHTML = '';
      const noneOpt = document.createElement('option');
      noneOpt.value = '-1';
      noneOpt.textContent = 'Overlay: None';
      overlaySel.appendChild(noneOpt);
      triads.forEach((tr, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = tr.label;
        overlaySel.appendChild(opt);
      });
      if (state.fbOverlayIdx >= triads.length) state.fbOverlayIdx = -1;
      overlaySel.value = String(state.fbOverlayIdx);
    }

    const scaleObj = Data.getScaleById(state.fbScaleId);
    const descEl = $('fb-scale-desc');
    if (descEl) descEl.textContent = scaleObj.description;

    renderFretboardSVGHost();
    updateScalePlayBtn();
  }

  function renderFretboardSVGHost() {
    const tuning = Data.TUNINGS[state.tuningId];
    const res = Data.getScaleNotesOnFretboard(state.fbRoot, state.fbScaleId, state.tuningId, state.fbPosition);
    const triads = Data.getDiatonicTriads(state.fbRoot, state.fbScaleId);
    const overlayTriad = state.fbOverlayIdx >= 0 ? triads[state.fbOverlayIdx] : null;
    const chordTonePcs = overlayTriad ? new Set(overlayTriad.pitchClasses) : null;

    const boxTitle = $('fb-window-badge');
    if (boxTitle) boxTitle.textContent = res.windowRange.label;

    const host = $('fb-svg-host');
    if (!host) return;

    host.innerHTML = SVG.renderFretboardSVG({
      leftHanded: state.leftHanded,
      capo: state.fbCapo,
      tuningLabels: tuning.labels,
      notes: res.notes,
      labelMode: state.fbLabelMode,
      chordTonePcs,
      boxRange: state.fbPosition > 0 ? res.windowRange : null,
      activeNote: state.fbActiveNote,
      clickable: true,
      maxFret: 15
    });

    host.querySelectorAll('[data-fret-string]').forEach((el) => {
      const handlePluck = () => {
        const s = Number(el.getAttribute('data-fret-string'));
        const f = Number(el.getAttribute('data-fret-num'));
        const midi = Data.getFretMidi(s, f, state.tuningId, state.fbCapo);
        const info = Data.midiToNoteName(midi);
        const freq = Data.midiToFreq(midi);
        const interval = ((midi % 12) - state.fbRoot + 12) % 12;
        const intLabel = Data.INTERVAL_LABELS[interval];

        audio.pluckNote(midi, { gain: 0.75 });
        recordPracticeActivity(2);

        state.fbActiveNote = { stringIdx: s, fret: f, label: info.note };
        renderFretboardSVGHost();

        const noteEl = $('fb-active-note');
        const freqEl = $('fb-active-freq');
        const posEl = $('fb-active-pos');
        const degEl = $('fb-active-degree');
        if (noteEl) noteEl.textContent = info.full;
        if (freqEl) freqEl.textContent = `${freq.toFixed(1)} Hz`;
        if (posEl) posEl.textContent = `String ${6 - s} · Fret ${f}${state.fbCapo ? ` (+${state.fbCapo} capo)` : ''}`;
        if (degEl) degEl.textContent = `Interval from ${Data.getNoteName(state.fbRoot)}: ${intLabel}`;
      };

      el.addEventListener('click', handlePluck);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handlePluck();
        }
      });
    });
  }

  function updateScalePlayBtn() {
    const btn = $('fb-play-scale-btn');
    if (!btn) return;
    const playing = state.activeClockMode === 'scale';
    btn.textContent = playing ? 'Stop Scale' : 'Play Scale ↑↓';
    btn.classList.toggle('fc-btn-primary', !playing);
  }

  function toggleScalePlayback() {
    if (state.activeClockMode === 'scale') {
      stopAllClocks();
      return;
    }
    stopAllClocks();
    const res = Data.getScaleNotesOnFretboard(state.fbRoot, state.fbScaleId, state.tuningId, state.fbPosition);
    // Build ascending then descending playable sequence sorted by string then fret
    const asc = res.notes
      .slice()
      .sort((a, b) => a.midi - b.midi || a.stringIdx - b.stringIdx);
    // Deduplicate identical MIDI pitches in full neck mode so ascending scale flows cleanly
    const dedup = [];
    const seenMidi = new Set();
    asc.forEach((n) => {
      if (!seenMidi.has(n.midi)) {
        seenMidi.add(n.midi);
        dedup.push(n);
      }
    });
    if (!dedup.length) return;
    const desc = dedup.slice(0, -1).reverse();
    const sequence = dedup.concat(desc);
    state.fbScaleSeq = sequence;
    state.activeClockMode = 'scale';

    scheduler.start(
      state.fbBpm,
      2,
      (stepIdx, stepTime) => {
        const note = sequence[stepIdx % sequence.length];
        audio.pluckNote(note.midi + state.fbCapo, { time: stepTime, gain: 0.72, duration: 1.4 });
      },
      (stepIdx) => {
        const note = sequence[stepIdx % sequence.length];
        state.fbActiveNote = { stringIdx: note.stringIdx, fret: note.fret, label: note.noteName };
        const info = Data.midiToNoteName(note.midi + state.fbCapo);
        const noteEl = $('fb-active-note');
        const freqEl = $('fb-active-freq');
        const posEl = $('fb-active-pos');
        const degEl = $('fb-active-degree');
        if (noteEl) noteEl.textContent = info.full;
        if (freqEl) freqEl.textContent = `${Data.midiToFreq(note.midi + state.fbCapo).toFixed(1)} Hz`;
        if (posEl) posEl.textContent = `String ${6 - note.stringIdx} · Fret ${note.fret}`;
        if (degEl) degEl.textContent = `Scale degree ${note.degree} (${note.intervalLabel})`;
        if (stepIdx % 4 === 0) recordPracticeActivity(2);
        renderFretboardSVGHost();
      }
    );

    updateScalePlayBtn();
  }

  // ==================== TAB 5: TUNER & METRONOME ====================
  const tunerController = new TunerMod.LiveTunerController({
    onStatus(status, message) {
      state.tunerMicActive = status === 'listening';
      state.tunerStatusMsg = message;
      renderTunerLiveBox();
    },
    onPitch(info) {
      state.tunerLiveInfo = info;
      renderTunerLiveBox();
    }
  });

  function renderTunerTab() {
    const sel = $('tuner-tuning-select');
    if (sel) {
      if (sel.options.length === 0) {
        Object.values(Data.TUNINGS).forEach((t) => {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.name;
          sel.appendChild(opt);
        });
      }
      sel.value = state.tuningId;
    }

    const tuning = Data.TUNINGS[state.tuningId];
    const descEl = $('tuner-tuning-desc');
    if (descEl) descEl.textContent = tuning.description;

    renderTunerLiveBox();
    renderTunerPegs();
    renderMetronomeState();
  }

  function renderTunerLiveBox() {
    const info = state.tunerLiveInfo;
    const isActive = Boolean(info);
    const gaugeHost = $('tuner-gauge-host');
    if (gaugeHost) {
      gaugeHost.innerHTML = SVG.renderTunerGaugeSVG(
        isActive ? info.cents : 0,
        isActive ? info.isInTune : false,
        isActive
      );
    }

    const noteEl = $('tuner-note-display');
    const centsEl = $('tuner-cents-display');
    const freqEl = $('tuner-freq-display');
    if (noteEl) {
      noteEl.textContent = isActive ? info.fullName : '--';
      noteEl.style.color = isActive ? 'var(--foreground)' : 'var(--muted-foreground)';
    }
    if (centsEl) {
      if (!isActive) {
        centsEl.textContent = '0¢';
        centsEl.className = 'fc-badge fc-mono';
      } else if (info.isInTune) {
        centsEl.textContent = `In Tune (${info.cents >= 0 ? '+' : ''}${info.cents}¢)`;
        centsEl.className = 'fc-badge fc-badge-success fc-mono';
      } else {
        const dir = info.cents < 0 ? 'Flat · Tune Up' : 'Sharp · Tune Down';
        centsEl.textContent = `${info.cents >= 0 ? '+' : ''}${info.cents}¢ (${dir})`;
        centsEl.className = `fc-badge ${Math.abs(info.cents) <= 18 ? 'fc-badge-warning' : 'fc-badge-error'} fc-mono`;
      }
    }
    if (freqEl) {
      freqEl.textContent = isActive ? `${info.frequency.toFixed(1)} Hz` : '0.0 Hz';
    }

    const statusEl = $('tuner-status-banner');
    if (statusEl) statusEl.textContent = state.tunerStatusMsg;

    const micBtn = $('tuner-mic-btn');
    if (micBtn) {
      micBtn.textContent = state.tunerMicActive ? 'Stop Microphone' : 'Start Microphone Tuner';
      micBtn.classList.toggle('fc-btn-primary', !state.tunerMicActive);
    }
  }

  function stopTunerRepeat() {
    state.tunerRepeatActive = false;
    if (state.tunerRepeatTimerId !== null) {
      clearInterval(state.tunerRepeatTimerId);
      state.tunerRepeatTimerId = null;
    }
    const repBtn = $('tuner-repeat-btn');
    if (repBtn) repBtn.classList.remove('is-selected');
  }

  function pluckTuningString(sIdx) {
    const tuning = Data.TUNINGS[state.tuningId];
    state.tunerRepeatStringIdx = sIdx;
    const midi = tuning.midi[sIdx];
    audio.pluckNote(midi, { gain: 0.82, duration: 2.8 });
    recordPracticeActivity(2);
    renderTunerPegs();
  }

  function renderTunerPegs() {
    const tuning = Data.TUNINGS[state.tuningId];
    const pegRow = $('tuner-peg-row');
    if (!pegRow) return;
    pegRow.innerHTML = '';

    for (let s = 0; s < 6; s += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `tuner-peg-${s}`;
      const isSelected = state.tunerRepeatStringIdx === s && state.tunerRepeatActive;
      btn.className = `fc-peg-btn${isSelected ? ' is-active' : ''}`;

      const strNum = document.createElement('span');
      strNum.style.fontSize = '12px';
      strNum.style.opacity = '0.78';
      strNum.textContent = `Str ${6 - s}`;

      const noteLbl = document.createElement('span');
      noteLbl.style.fontSize = '15px';
      noteLbl.style.fontWeight = '800';
      noteLbl.textContent = tuning.labels[s];

      btn.appendChild(strNum);
      btn.appendChild(noteLbl);
      btn.addEventListener('click', () => pluckTuningString(s));
      pegRow.appendChild(btn);
    }
  }

  // ---- Practice Metronome ----
  function getTimeSigInfo() {
    const map = {
      '4/4': { beats: 4 },
      '3/4': { beats: 3 },
      '6/8': { beats: 6 },
      '2/4': { beats: 2 }
    };
    return map[state.metroTimeSig] || map['4/4'];
  }

  function renderMetronomeState() {
    const bpmDisp = $('metro-bpm-display');
    if (bpmDisp) bpmDisp.textContent = String(state.metroBpm);
    const bpmRange = $('metro-bpm-range');
    if (bpmRange) bpmRange.value = String(state.metroBpm);
    const tsSel = $('metro-timesig-select');
    if (tsSel) tsSel.value = state.metroTimeSig;
    const subSel = $('metro-subdiv-select');
    if (subSel) subSel.value = String(state.metroSubdiv);

    const toggleBtn = $('metro-toggle-btn');
    const running = state.activeClockMode === 'metro';
    if (toggleBtn) {
      toggleBtn.textContent = running ? 'Stop Metronome' : 'Start Metronome';
      toggleBtn.classList.toggle('fc-btn-primary', !running);
    }

    const leds = $('metro-beat-leds');
    if (leds) {
      const { beats } = getTimeSigInfo();
      leds.innerHTML = '';
      for (let b = 0; b < beats; b += 1) {
        const dot = document.createElement('span');
        const active = running && state.metroActiveBeat === b;
        dot.className = `fc-beat-dot${b === 0 ? ' is-downbeat' : ''}${active ? ' is-active' : ''}`;
        dot.style.width = '18px';
        dot.style.height = '18px';
        leds.appendChild(dot);
      }
    }
  }

  function setMetroBpm(newBpm) {
    state.metroBpm = Math.max(40, Math.min(220, Math.round(Number(newBpm) || 90)));
    if (state.activeClockMode === 'metro') {
      scheduler.setBpm(state.metroBpm);
    }
    renderMetronomeState();
  }

  function toggleMetronome() {
    if (state.activeClockMode === 'metro') {
      stopAllClocks();
      return;
    }
    stopAllClocks();
    state.activeClockMode = 'metro';

    scheduler.start(
      state.metroBpm,
      state.metroSubdiv,
      (stepIdx, stepTime) => {
        const { beats } = getTimeSigInfo();
        const sub = state.metroSubdiv;
        const isMainBeat = stepIdx % sub === 0;
        const beatIdx = Math.floor(stepIdx / sub) % beats;
        if (isMainBeat) {
          audio.playMetronomeClick(beatIdx === 0 ? 2 : 1, stepTime);
        } else {
          audio.playMetronomeClick(0, stepTime);
        }
      },
      (stepIdx) => {
        const { beats } = getTimeSigInfo();
        const sub = state.metroSubdiv;
        if (stepIdx % sub === 0) {
          state.metroActiveBeat = Math.floor(stepIdx / sub) % beats;
          if (state.metroActiveBeat === 0) recordPracticeActivity(2);
          renderMetronomeState();
        }
      }
    );

    renderMetronomeState();
  }

  // ==================== TAB 6: DRILLS (FRETBOARD QUIZ & EAR TRAINER) ====================
  function nextFretboardQuizQuestion(autoPlay) {
    let stringChoices = [0, 1, 2, 3, 4, 5];
    let minFret = 0;
    let maxFret = 5;
    if (state.quizScope === 'ea_roots') {
      stringChoices = [0, 1];
      minFret = 0;
      maxFret = 12;
    } else if (state.quizScope === 'full_12') {
      minFret = 0;
      maxFret = 12;
    }

    const s = stringChoices[Math.floor(Math.random() * stringChoices.length)];
    const f = minFret + Math.floor(Math.random() * (maxFret - minFret + 1));
    const midi = Data.getFretMidi(s, f, state.tuningId, 0);
    const pc = ((midi % 12) + 12) % 12;

    state.quizTarget = {
      stringIdx: s,
      fret: f,
      midi,
      pc,
      noteName: Data.getNoteName(pc, false)
    };
    state.quizAnswered = false;

    if (autoPlay) {
      audio.pluckNote(midi, { gain: 0.78 });
    }
    renderDrillsTab();
  }

  function submitFretboardAnswer(guessPc) {
    if (!state.quizTarget || state.quizAnswered) return;
    state.quizAnswered = true;
    state.quizTotal += 1;
    const isCorrect = guessPc === state.quizTarget.pc;
    const sIdx = state.quizTarget.stringIdx;
    state.quizStringStats[sIdx].t += 1;

    if (isCorrect) {
      state.quizCorrect += 1;
      state.quizStreak += 1;
      state.quizStringStats[sIdx].c += 1;
      if (state.quizStreak > state.quizBestStreak) {
        state.quizBestStreak = state.quizStreak;
      }
    } else {
      state.quizStreak = 0;
    }

    persistState();
    recordPracticeActivity(4);
    audio.pluckNote(state.quizTarget.midi, { gain: 0.78 });

    const fbEl = $('quiz-feedback');
    if (fbEl) {
      fbEl.textContent = isCorrect
        ? `Correct! String ${6 - sIdx}, Fret ${state.quizTarget.fret} is ${state.quizTarget.noteName}.`
        : `Not quite — String ${6 - sIdx}, Fret ${state.quizTarget.fret} is ${state.quizTarget.noteName}.`;
      fbEl.className = `fc-badge ${isCorrect ? 'fc-badge-success' : 'fc-badge-error'}`;
    }

    renderQuizStatsAndBoard();
  }

  function renderQuizStatsAndBoard() {
    const streakEl = $('quiz-streak');
    const bestEl = $('quiz-best');
    const accEl = $('quiz-accuracy');
    if (streakEl) streakEl.textContent = String(state.quizStreak);
    if (bestEl) bestEl.textContent = String(state.quizBestStreak);
    if (accEl) {
      const pct = state.quizTotal ? Math.round((state.quizCorrect / state.quizTotal) * 100) : 0;
      accEl.textContent = `${pct}% (${state.quizCorrect}/${state.quizTotal})`;
    }

    const tuning = Data.TUNINGS[state.tuningId];
    const host = $('quiz-fretboard-host');
    if (host && state.quizTarget) {
      host.innerHTML = SVG.renderFretboardSVG({
        leftHanded: state.leftHanded,
        tuningLabels: tuning.labels,
        notes: [],
        mysteryNote: {
          stringIdx: state.quizTarget.stringIdx,
          fret: state.quizTarget.fret,
          label: state.quizAnswered ? state.quizTarget.noteName : '?'
        },
        clickable: false,
        maxFret: state.quizScope === 'open_5' ? 7 : 12
      });
    }

    const statsEl = $('quiz-string-stats');
    if (statsEl) {
      statsEl.innerHTML = '';
      for (let s = 0; s < 6; s += 1) {
        const st = state.quizStringStats[s];
        const pct = st.t > 0 ? Math.round((st.c / st.t) * 100) : 0;
        const item = document.createElement('div');
        item.className = 'fc-surface-inset';
        item.style.fontSize = '12px';
        item.textContent = `Str ${6 - s}: ${st.t > 0 ? `${pct}% (${st.c}/${st.t})` : '—'}`;
        statsEl.appendChild(item);
      }
    }
  }

  // ---- Ear Trainer ----
  const EAR_CHORD_POOLS = {
    beginner: [
      { id: 'Major', label: 'Major Triad', intervals: [0, 4, 7], tip: 'Bright, stable, happy triad (1 – 3 – 5).' },
      { id: 'Minor', label: 'Minor Triad', intervals: [0, 3, 7], tip: 'Darker, wistful sound due to the lowered b3 (1 – b3 – 5).' },
      { id: 'Dom7', label: 'Dominant 7th', intervals: [0, 4, 7, 10], tip: 'Bluesy major triad with a gritty b7 tension wanting to resolve.' }
    ],
    all: [
      { id: 'Major', label: 'Major Triad', intervals: [0, 4, 7], tip: 'Bright, stable triad (1 – 3 – 5).' },
      { id: 'Minor', label: 'Minor Triad', intervals: [0, 3, 7], tip: 'Melancholic minor third color (1 – b3 – 5).' },
      { id: 'Dom7', label: 'Dominant 7th', intervals: [0, 4, 7, 10], tip: 'Bluesy major 3rd + b7 tritone tension.' },
      { id: 'Maj7', label: 'Major 7th', intervals: [0, 4, 7, 11], tip: 'Lush, dreamy jazz shimmer from the natural 7th.' },
      { id: 'Min7', label: 'Minor 7th', intervals: [0, 3, 7, 10], tip: 'Smooth, mellow R&B/neo-soul minor chord (1 – b3 – 5 – b7).' },
      { id: 'Sus4', label: 'Suspended 4th', intervals: [0, 5, 7], tip: 'Open, unresolved 4th hovering above the 5th.' }
    ]
  };

  const EAR_INTERVAL_POOLS = {
    beginner: [
      { id: '3', label: 'Minor 3rd (3 st)', semitones: 3, tip: 'Dark step; opening of Smoke on the Water or minor chords.' },
      { id: '4', label: 'Major 3rd (4 st)', semitones: 4, tip: 'Bright doorbell chime; opening of major chords.' },
      { id: '7', label: 'Perfect 5th (7 st)', semitones: 7, tip: 'Hollow, heroic power-chord interval (Star Wars theme).' },
      { id: '12', label: 'Octave (12 st)', semitones: 12, tip: 'Same note name doubled higher (Somewhere Over the Rainbow).' }
    ],
    all: [
      { id: '2', label: 'Major 2nd (2 st)', semitones: 2, tip: 'Whole-step scale movement (Happy Birthday start).' },
      { id: '3', label: 'Minor 3rd (3 st)', semitones: 3, tip: 'Sad/dark minor chord foundation.' },
      { id: '4', label: 'Major 3rd (4 st)', semitones: 4, tip: 'Happy/bright major chord foundation.' },
      { id: '5', label: 'Perfect 4th (5 st)', semitones: 5, tip: 'Here Comes the Bride / Amazing Grace leap.' },
      { id: '7', label: 'Perfect 5th (7 st)', semitones: 7, tip: 'Power chord & Star Wars main theme leap.' },
      { id: '10', label: 'Minor 7th (10 st)', semitones: 10, tip: 'Bluesy wide leap below the octave.' },
      { id: '12', label: 'Octave (12 st)', semitones: 12, tip: 'Identical pitch class one register higher.' }
    ]
  };

  function nextEarQuestion(autoPlay) {
    const pool =
      state.earMode === 'intervals'
        ? EAR_INTERVAL_POOLS[state.earDifficulty]
        : EAR_CHORD_POOLS[state.earDifficulty];
    const item = pool[Math.floor(Math.random() * pool.length)];
    const rootMidi = 48 + Math.floor(Math.random() * 10); // C3..A3 guitar mid-register
    state.earTarget = {
      item,
      rootMidi,
      rootName: Data.midiToNoteName(rootMidi).note
    };
    state.earAnswered = false;
    if (autoPlay) playEarPrompt('primary');
    renderDrillsTab();
  }

  function playEarPrompt(style) {
    if (!state.earTarget) return;
    const ctx = audio.ensureContext();
    const now = ctx ? ctx.currentTime : 0;
    const { item, rootMidi } = state.earTarget;

    if (state.earMode === 'intervals') {
      const topMidi = rootMidi + item.semitones;
      if (style === 'secondary') {
        // Harmonic together
        audio.pluckNote(rootMidi, { time: now, gain: 0.65 });
        audio.pluckNote(topMidi, { time: now + 0.015, gain: 0.65 });
      } else {
        // Melodic one after another
        audio.pluckNote(rootMidi, { time: now, gain: 0.72 });
        audio.pluckNote(topMidi, { time: now + 0.48, gain: 0.72 });
      }
    } else {
      const notes = item.intervals.map((i) => rootMidi + i);
      const step = style === 'secondary' ? 0.16 : 0.028;
      audio.dampAll(now);
      notes.forEach((m, idx) => {
        audio.pluckNote(m, { time: now + idx * step, gain: 0.62 });
      });
    }
  }

  function submitEarAnswer(choiceId) {
    if (!state.earTarget || state.earAnswered) return;
    state.earAnswered = true;
    state.earTotal += 1;
    const isCorrect = choiceId === state.earTarget.item.id;
    if (isCorrect) {
      state.earCorrect += 1;
      state.earStreak += 1;
    } else {
      state.earStreak = 0;
    }
    recordPracticeActivity(4);

    const fb = $('ear-feedback');
    if (fb) {
      fb.textContent = isCorrect
        ? `Correct! ${state.earTarget.rootName} ${state.earTarget.item.label} — ${state.earTarget.item.tip}`
        : `It was ${state.earTarget.rootName} ${state.earTarget.item.label} — ${state.earTarget.item.tip}`;
      fb.className = `fc-badge ${isCorrect ? 'fc-badge-success' : 'fc-badge-error'}`;
    }

    const stEl = $('ear-streak');
    const accEl = $('ear-accuracy');
    if (stEl) stEl.textContent = String(state.earStreak);
    if (accEl) {
      const pct = state.earTotal ? Math.round((state.earCorrect / state.earTotal) * 100) : 0;
      accEl.textContent = `${pct}% (${state.earCorrect}/${state.earTotal})`;
    }
  }

  function renderDrillsTab() {
    const isEar = state.drillsSubMode === 'ear';
    const fbBtn = $('drills-sub-fretboard');
    const earBtn = $('drills-sub-ear');
    const fbView = $('drills-fretboard-view');
    const earView = $('drills-ear-view');

    if (fbBtn) fbBtn.classList.toggle('is-selected', !isEar);
    if (earBtn) earBtn.classList.toggle('is-selected', isEar);
    if (fbView) fbView.classList.toggle('fc-hidden', isEar);
    if (earView) earView.classList.toggle('fc-hidden', !isEar);

    if (!isEar) {
      if (!state.quizTarget) nextFretboardQuizQuestion(false);
      const scopeSel = $('quiz-scope-select');
      if (scopeSel) scopeSel.value = state.quizScope;
      const fbEl = $('quiz-feedback');
      if (fbEl && !state.quizAnswered) {
        fbEl.textContent = 'Identify the highlighted note on the fretboard.';
        fbEl.className = 'fc-badge';
      }
      renderQuizStatsAndBoard();

      const pad = $('quiz-note-pad');
      if (pad && pad.children.length === 0) {
        Data.NOTE_NAMES_SHARP.forEach((n, pc) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = `quiz-note-btn-${pc}`;
          btn.className = 'fc-btn';
          btn.textContent = n;
          btn.addEventListener('click', () => submitFretboardAnswer(pc));
          pad.appendChild(btn);
        });
      }
    } else {
      if (!state.earTarget) nextEarQuestion(false);
      const modeSel = $('ear-mode-select');
      const diffSel = $('ear-diff-select');
      if (modeSel) modeSel.value = state.earMode;
      if (diffSel) diffSel.value = state.earDifficulty;

      const pBtn = $('ear-play-primary-btn');
      const sBtn = $('ear-play-secondary-btn');
      if (pBtn) pBtn.textContent = state.earMode === 'intervals' ? 'Play Melodic (1 → 2)' : 'Play Strum';
      if (sBtn) sBtn.textContent = state.earMode === 'intervals' ? 'Play Harmonic (Together)' : 'Play Arpeggio';

      const stEl = $('ear-streak');
      const accEl = $('ear-accuracy');
      if (stEl) stEl.textContent = String(state.earStreak);
      if (accEl) {
        const pct = state.earTotal ? Math.round((state.earCorrect / state.earTotal) * 100) : 0;
        accEl.textContent = `${pct}% (${state.earCorrect}/${state.earTotal})`;
      }

      const fb = $('ear-feedback');
      if (fb && !state.earAnswered) {
        fb.textContent = 'Press Play to hear the target, then choose the matching sound.';
        fb.className = 'fc-badge';
      }

      const pool =
        state.earMode === 'intervals'
          ? EAR_INTERVAL_POOLS[state.earDifficulty]
          : EAR_CHORD_POOLS[state.earDifficulty];
      const pad = $('ear-options-pad');
      if (pad) {
        pad.innerHTML = '';
        pool.forEach((item) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.id = `ear-opt-${item.id}`;
          b.className = 'fc-btn';
          b.textContent = item.label;
          b.addEventListener('click', () => submitEarAnswer(item.id));
          pad.appendChild(b);
        });
      }
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Global header
    const toneSel = $('global-tone-select');
    if (toneSel) {
      toneSel.addEventListener('change', () => {
        state.toneMode = toneSel.value;
        syncHeaderUI();
        persistState();
      });
    }

    const tuningBtn = $('global-tuning-btn');
    if (tuningBtn) tuningBtn.addEventListener('click', () => switchTab('tuner'));

    const leftBtn = $('global-lefthanded-btn');
    if (leftBtn) {
      leftBtn.addEventListener('click', () => {
        state.leftHanded = !state.leftHanded;
        syncHeaderUI();
        persistState();
        renderActiveTab();
      });
    }

    const muteBtn = $('global-mute-btn');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        state.muted = !state.muted;
        syncHeaderUI();
      });
    }

    const volRange = $('global-volume-range');
    if (volRange) {
      volRange.addEventListener('input', () => {
        state.volume = Number(volRange.value) / 100;
        if (state.volume > 0 && state.muted) state.muted = false;
        syncHeaderUI();
        persistState();
      });
    }

    const themeBtn = $('standalone-theme-btn');
    if (themeBtn) {
      const applyStandaloneTheme = () => {
        document.documentElement.classList.toggle('light', state.theme === 'light');
        document.documentElement.classList.toggle('dark', state.theme !== 'light');
        themeBtn.textContent = state.theme === 'light' ? 'Dark Mode' : 'Light Mode';
      };
      applyStandaloneTheme();
      themeBtn.addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        applyStandaloneTheme();
        persistState();
        window.dispatchEvent(new Event('themechange'));
      });
    }

    // Tab switching
    ['learn', 'chords', 'jam', 'fretboard', 'tuner', 'drills'].forEach((t) => {
      const btn = $(`tab-btn-${t}`);
      if (btn) btn.addEventListener('click', () => switchTab(t));
    });

    // Learn routine controls
    const rSel = $('routine-select');
    if (rSel) rSel.addEventListener('change', () => selectRoutine(rSel.value));
    const rStart = $('routine-start-btn');
    if (rStart) rStart.addEventListener('click', startRoutineTimer);
    const rReset = $('routine-reset-btn');
    if (rReset) {
      rReset.addEventListener('click', () => {
        stopRoutineTimer();
        const r = getActiveRoutine();
        state.routineSecondsLeft = r.blocks[state.routineBlockIdx].minutes * 60;
        renderRoutineSection();
      });
    }
    const rNext = $('routine-next-btn');
    if (rNext) {
      rNext.addEventListener('click', () => {
        stopRoutineTimer();
        const r = getActiveRoutine();
        state.routineBlockIdx = (state.routineBlockIdx + 1) % r.blocks.length;
        state.routineSecondsLeft = r.blocks[state.routineBlockIdx].minutes * 60;
        renderRoutineSection();
      });
    }

    // Chords sub-modes & controls
    const libBtn = $('chords-sub-library');
    const swBtn = $('chords-sub-switch');
    if (libBtn) libBtn.addEventListener('click', () => { state.chordsSubMode = 'library'; renderChordsTab(); });
    if (swBtn) swBtn.addEventListener('click', () => { state.chordsSubMode = 'switch'; renderChordsTab(); });

    const chSearch = $('chord-search-input');
    if (chSearch) {
      chSearch.addEventListener('input', () => {
        state.chordSearch = chSearch.value;
        renderChordLibrary();
      });
    }

    const chCapo = $('chord-capo-select');
    if (chCapo) {
      chCapo.addEventListener('change', () => {
        state.chordCapo = Number(chCapo.value) || 0;
        renderChordInspector();
      });
    }

    const playChordDir = (direction) => {
      const ch = Data.getChordById(state.selectedChordId);
      const v = ch.voicings[Math.min(state.selectedVoicingIdx, ch.voicings.length - 1)];
      audio.strumChord(v.frets, Data.TUNINGS[state.tuningId].midi, { direction, capo: state.chordCapo });
      recordPracticeActivity(2);
    };
    if ($('chord-strum-down-btn')) $('chord-strum-down-btn').addEventListener('click', () => playChordDir('down'));
    if ($('chord-strum-up-btn')) $('chord-strum-up-btn').addEventListener('click', () => playChordDir('up'));
    if ($('chord-arpeggio-btn')) $('chord-arpeggio-btn').addEventListener('click', () => playChordDir('arpeggio'));

    // Switch trainer controls
    if ($('switch-chord-a')) {
      $('switch-chord-a').addEventListener('change', (e) => {
        state.switchChordA = e.target.value;
        state.switchVoicingA = 0;
        resetSwitchDrill();
        renderSwitchTrainer();
      });
    }
    if ($('switch-chord-b')) {
      $('switch-chord-b').addEventListener('change', (e) => {
        state.switchChordB = e.target.value;
        state.switchVoicingB = 0;
        resetSwitchDrill();
        renderSwitchTrainer();
      });
    }
    if ($('switch-play-a-btn')) {
      $('switch-play-a-btn').addEventListener('click', () => {
        const ch = Data.getChordById(state.switchChordA);
        const v = ch.voicings[Math.min(state.switchVoicingA, ch.voicings.length - 1)];
        audio.strumChord(v.frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down' });
      });
    }
    if ($('switch-play-b-btn')) {
      $('switch-play-b-btn').addEventListener('click', () => {
        const ch = Data.getChordById(state.switchChordB);
        const v = ch.voicings[Math.min(state.switchVoicingB, ch.voicings.length - 1)];
        audio.strumChord(v.frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down' });
      });
    }
    if ($('switch-drill-start-btn')) $('switch-drill-start-btn').addEventListener('click', toggleSwitchDrill);
    if ($('switch-drill-tap-btn')) $('switch-drill-tap-btn').addEventListener('click', incrementSwitchDrill);
    if ($('switch-drill-reset-btn')) $('switch-drill-reset-btn').addEventListener('click', resetSwitchDrill);
    if ($('switch-bpm-range')) {
      $('switch-bpm-range').addEventListener('input', (e) => {
        state.switchBpm = Number(e.target.value);
        if (state.activeClockMode === 'switch_loop') scheduler.setBpm(state.switchBpm);
        renderSwitchLoopState();
      });
    }
    if ($('switch-beats-select')) {
      $('switch-beats-select').addEventListener('change', (e) => {
        state.switchBeatsPerChord = Number(e.target.value) || 4;
        renderSwitchLoopState();
      });
    }
    if ($('switch-ramp-chk')) {
      $('switch-ramp-chk').addEventListener('change', (e) => {
        state.switchRamp = e.target.checked;
      });
    }
    if ($('switch-loop-toggle-btn')) $('switch-loop-toggle-btn').addEventListener('click', toggleSwitchLoop);

    // Jam controls
    if ($('jam-progression-select')) {
      $('jam-progression-select').addEventListener('change', (e) => {
        const wasPlaying = state.activeClockMode === 'jam';
        if (wasPlaying) stopAllClocks();
        loadJamProgression(e.target.value);
        renderJamTab();
      });
    }
    if ($('jam-pattern-select')) {
      $('jam-pattern-select').addEventListener('change', (e) => {
        loadJamPattern(e.target.value);
        renderJamTab();
      });
    }
    if ($('jam-play-btn')) $('jam-play-btn').addEventListener('click', toggleJamPlayback);
    if ($('jam-bpm-range')) {
      $('jam-bpm-range').addEventListener('input', (e) => {
        state.jamBpm = Number(e.target.value);
        if (state.activeClockMode === 'jam') scheduler.setBpm(state.jamBpm);
        const bv = $('jam-bpm-val');
        if (bv) bv.textContent = `${state.jamBpm} BPM`;
      });
    }
    if ($('jam-loop-btn')) {
      $('jam-loop-btn').addEventListener('click', () => {
        state.jamLoop = !state.jamLoop;
        $('jam-loop-btn').classList.toggle('is-selected', state.jamLoop);
      });
    }
    if ($('jam-click-btn')) {
      $('jam-click-btn').addEventListener('click', () => {
        state.jamClick = !state.jamClick;
        $('jam-click-btn').classList.toggle('is-selected', state.jamClick);
      });
    }
    if ($('jam-capo-select')) {
      $('jam-capo-select').addEventListener('change', (e) => {
        state.jamCapo = Number(e.target.value) || 0;
        renderJamStage();
      });
    }
    if ($('jam-add-chord-btn')) {
      $('jam-add-chord-btn').addEventListener('click', () => {
        const sel = $('jam-add-chord-select');
        if (!sel) return;
        state.jamChords.push(sel.value);
        state.jamNotes = 'Custom chord progression — click any bar to preview or jump.';
        renderJamTab();
      });
    }
    if ($('jam-clear-custom-btn')) {
      $('jam-clear-custom-btn').addEventListener('click', () => {
        state.jamChords = ['G'];
        state.jamActiveBar = 0;
        state.jamNotes = 'Custom chord progression — add chords to build your loop.';
        renderJamTab();
      });
    }
    if ($('jam-mobile-opts-btn')) {
      $('jam-mobile-opts-btn').addEventListener('click', () => {
        const sec = $('jam-secondary-controls');
        if (sec) sec.classList.toggle('is-collapsed-mobile');
      });
    }

    // Fretboard controls
    if ($('fb-root-select')) {
      $('fb-root-select').addEventListener('change', (e) => {
        state.fbRoot = Number(e.target.value);
        state.fbActiveNote = null;
        renderFretboardTab();
      });
    }
    if ($('fb-scale-select')) {
      $('fb-scale-select').addEventListener('change', (e) => {
        state.fbScaleId = e.target.value;
        state.fbActiveNote = null;
        renderFretboardTab();
      });
    }
    if ($('fb-position-select')) {
      $('fb-position-select').addEventListener('change', (e) => {
        state.fbPosition = Number(e.target.value);
        renderFretboardTab();
      });
    }
    if ($('fb-overlay-select')) {
      $('fb-overlay-select').addEventListener('change', (e) => {
        state.fbOverlayIdx = Number(e.target.value);
        renderFretboardSVGHost();
      });
    }
    if ($('fb-capo-select')) {
      $('fb-capo-select').addEventListener('change', (e) => {
        state.fbCapo = Number(e.target.value) || 0;
        renderFretboardSVGHost();
      });
    }
    if ($('fb-bpm-range')) {
      $('fb-bpm-range').addEventListener('input', (e) => {
        state.fbBpm = Number(e.target.value);
        if (state.activeClockMode === 'scale') scheduler.setBpm(state.fbBpm);
        const bv = $('fb-bpm-val');
        if (bv) bv.textContent = `${state.fbBpm} BPM`;
      });
    }
    ['notes', 'intervals', 'degrees'].forEach((m) => {
      const btn = $(`fb-lbl-${m}`);
      if (btn) {
        btn.addEventListener('click', () => {
          state.fbLabelMode = m;
          renderFretboardTab();
        });
      }
    });
    if ($('fb-play-scale-btn')) $('fb-play-scale-btn').addEventListener('click', toggleScalePlayback);
    if ($('fb-mobile-opts-btn')) {
      $('fb-mobile-opts-btn').addEventListener('click', () => {
        const sec = $('fb-secondary-controls');
        if (sec) sec.classList.toggle('is-collapsed-mobile');
      });
    }

    // Tuner & Metronome controls
    if ($('tuner-tuning-select')) {
      $('tuner-tuning-select').addEventListener('change', (e) => {
        state.tuningId = e.target.value;
        syncHeaderUI();
        persistState();
        renderTunerTab();
      });
    }
    if ($('tuner-mic-btn')) {
      $('tuner-mic-btn').addEventListener('click', async () => {
        if (state.tunerMicActive) {
          tunerController.stop();
          state.tunerLiveInfo = null;
          renderTunerLiveBox();
        } else {
          await tunerController.start();
        }
      });
    }
    if ($('tuner-repeat-btn')) {
      $('tuner-repeat-btn').addEventListener('click', () => {
        if (state.tunerRepeatActive) {
          stopTunerRepeat();
          renderTunerPegs();
        } else {
          state.tunerRepeatActive = true;
          $('tuner-repeat-btn').classList.add('is-selected');
          pluckTuningString(state.tunerRepeatStringIdx);
          state.tunerRepeatTimerId = setInterval(() => {
            if (!state.tunerRepeatActive) return;
            pluckTuningString(state.tunerRepeatStringIdx);
          }, 2200);
        }
      });
    }

    if ($('metro-bpm-range')) {
      $('metro-bpm-range').addEventListener('input', (e) => setMetroBpm(e.target.value));
    }
    if ($('metro-minus5-btn')) $('metro-minus5-btn').addEventListener('click', () => setMetroBpm(state.metroBpm - 5));
    if ($('metro-minus1-btn')) $('metro-minus1-btn').addEventListener('click', () => setMetroBpm(state.metroBpm - 1));
    if ($('metro-plus1-btn')) $('metro-plus1-btn').addEventListener('click', () => setMetroBpm(state.metroBpm + 1));
    if ($('metro-plus5-btn')) $('metro-plus5-btn').addEventListener('click', () => setMetroBpm(state.metroBpm + 5));
    if ($('metro-tap-btn')) {
      $('metro-tap-btn').addEventListener('click', () => {
        const now = performance.now();
        if (state.tapTimes.length && now - state.tapTimes[state.tapTimes.length - 1] > 2200) {
          state.tapTimes = [];
        }
        state.tapTimes.push(now);
        if (state.tapTimes.length > 5) state.tapTimes.shift();
        if (state.tapTimes.length >= 2) {
          const diffs = [];
          for (let i = 1; i < state.tapTimes.length; i += 1) {
            diffs.push(state.tapTimes[i] - state.tapTimes[i - 1]);
          }
          const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
          if (avgMs > 200) setMetroBpm(60000 / avgMs);
        }
      });
    }
    if ($('metro-timesig-select')) {
      $('metro-timesig-select').addEventListener('change', (e) => {
        state.metroTimeSig = e.target.value;
        state.metroActiveBeat = 0;
        renderMetronomeState();
      });
    }
    if ($('metro-subdiv-select')) {
      $('metro-subdiv-select').addEventListener('change', (e) => {
        const wasRunning = state.activeClockMode === 'metro';
        state.metroSubdiv = Number(e.target.value) || 1;
        if (wasRunning) toggleMetronome();
      });
    }
    if ($('metro-toggle-btn')) $('metro-toggle-btn').addEventListener('click', toggleMetronome);

    // Drills controls
    if ($('drills-sub-fretboard')) {
      $('drills-sub-fretboard').addEventListener('click', () => {
        state.drillsSubMode = 'fretboard';
        renderDrillsTab();
      });
    }
    if ($('drills-sub-ear')) {
      $('drills-sub-ear').addEventListener('click', () => {
        state.drillsSubMode = 'ear';
        renderDrillsTab();
      });
    }
    if ($('quiz-scope-select')) {
      $('quiz-scope-select').addEventListener('change', (e) => {
        state.quizScope = e.target.value;
        nextFretboardQuizQuestion(false);
      });
    }
    if ($('quiz-replay-btn')) {
      $('quiz-replay-btn').addEventListener('click', () => {
        if (state.quizTarget) audio.pluckNote(state.quizTarget.midi, { gain: 0.78 });
      });
    }
    if ($('quiz-next-btn')) $('quiz-next-btn').addEventListener('click', () => nextFretboardQuizQuestion(true));

    if ($('ear-mode-select')) {
      $('ear-mode-select').addEventListener('change', (e) => {
        state.earMode = e.target.value;
        nextEarQuestion(false);
      });
    }
    if ($('ear-diff-select')) {
      $('ear-diff-select').addEventListener('change', (e) => {
        state.earDifficulty = e.target.value;
        nextEarQuestion(false);
      });
    }
    if ($('ear-play-primary-btn')) $('ear-play-primary-btn').addEventListener('click', () => playEarPrompt('primary'));
    if ($('ear-play-secondary-btn')) $('ear-play-secondary-btn').addEventListener('click', () => playEarPrompt('secondary'));
    if ($('ear-next-btn')) $('ear-next-btn').addEventListener('click', () => nextEarQuestion(true));

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        if (state.activeTab === 'jam') {
          e.preventDefault();
          toggleJamPlayback();
        } else if (state.activeTab === 'tuner') {
          e.preventDefault();
          toggleMetronome();
        } else if (state.activeTab === 'fretboard') {
          e.preventDefault();
          toggleScalePlayback();
        } else if (state.activeTab === 'chords' && state.chordsSubMode === 'switch') {
          e.preventDefault();
          if (state.drillRunning) incrementSwitchDrill();
          else toggleSwitchLoop();
        }
      } else if (state.activeTab === 'tuner' && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const sIdx = 6 - Number(e.key);
        pluckTuningString(sIdx);
      } else if (state.activeTab === 'drills' && state.drillsSubMode === 'fretboard') {
        const keyMap = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
        const lower = e.key.toLowerCase();
        if (lower in keyMap && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          submitFretboardAnswer(keyMap[lower]);
        }
      }
    });

    // Live theme sync without losing state
    window.addEventListener('themechange', () => {
      renderActiveTab();
    });
  }

  function init() {
    syncHeaderUI();
    bindEvents();
    switchTab('learn');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
