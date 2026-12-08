(function () {
  'use strict';

  const Data = window.FretCraftData;
  const AudioMod = window.FretCraftAudio;
  const TunerMod = window.FretCraftTuner;
  const SVG = window.FretCraftSVG;
  const I18n = window.FretCraftI18n;
  const Analyzer = window.FretCraftAnalyzer;

  if (!Data || !AudioMod || !TunerMod || !SVG) {
    return;
  }

  function t(key, vars) {
    if (I18n && typeof I18n.t === 'function') {
      return I18n.t(state.lang, key, vars);
    }
    return key;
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
    lang: saved.lang === 'en' ? 'en' : 'vi',
    activeTab: 'learn',
    activeClockMode: null, // 'jam' | 'metro' | 'switch_loop' | 'scale' | null
    toneMode: ['acoustic', 'electric', 'nylon', 'warm_lofi'].includes(saved.toneMode) ? saved.toneMode : 'acoustic',
    reverbMode: ['room', 'hall', 'off'].includes(saved.reverbMode) ? saved.reverbMode : 'room',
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

    // Song Analyzer (Dò Tone & Hợp Âm)
    analyzerSubMode: 'audio', // 'audio' | 'youtube' | 'mic' | 'text'
    analyzerAudioRes: null,
    analyzerAudioBuffer: null,
    analyzerFileName: '',
    analyzerStatusText: '',
    analyzerIsPlaying: false,
    analyzerOffsetSec: 0,
    analyzerPlayStartCtxSec: 0,
    analyzerPlaybackRate: 1,
    analyzerLoopA: null,
    analyzerLoopB: null,
    analyzerSensitivity: 'standard', // 'standard' | 'fast'
    analyzerVocalReduce: true,
    analyzerVocabulary: 'standard', // 'standard' | 'extended'
    analyzerBeatSync: true,
    analyzerUseOnnx: false,
    analyzerOnnxUrl: './models/btc_chord_int8.onnx',
    analyzerOnnxLoaded: false,
    analyzerOnnxProvider: '',
    analyzerOnnxLabel: '',
    analyzerOnnxStatus: 'Engine: CQT-DSP (Default)',
    analyzerTimelineView: 'grid', // 'grid' | 'strip'
    analyzerBeatCells: [],
    analyzerLastAutoScrollKey: '',
    analyzerRawChannels: null,
    analyzerRawSampleRate: 22050,
    analyzerSourceNode: null,
    analyzerRafId: null,
    analyzerCapo: 0,
    analyzerActiveDemoId: '',
    ytUrlInput: '',
    ytVideoId: '',
    ytEmbedUrl: '',
    ytTitle: '',
    ytAuthor: '',
    ytStatusText: '',
    ytCaptureActive: false,
    ytCaptureSource: '',
    ytLiveData: null,
    companionServerUrl: saved.companionServerUrl || 'http://127.0.0.1:8787',
    companionServerStatus: '',
    analyzerMicActive: false,
    analyzerMicStatus: 'Microphone idle.',
    analyzerMicData: null,
    hacQuery: '',
    hacStatus: '',
    songTitleInput: '',
    savedSongs: Array.isArray(saved.savedSongs) ? saved.savedSongs : [],
    activeSavedSongId: '',
    autoScrollActive: false,
    autoScrollSpeed: 1,
    autoScrollTimerId: null,
    txtSelectedChord: '',
    analyzerTextInput: '[Am]Ngày hôm qua [F]em bước đi\n[C]Để lại đây [G]những nỗi sầu\n[Dm]Giờ còn đâu [E7]giấc mơ [Am]đầu',
    analyzerTextTranspose: 0,
    analyzerTextRes: null,

    // Music Theory (Nhạc Lý)
    theorySubMode: 'cof', // 'cof' | 'builder' | 'capo' | 'guides'
    theoryRoot: 0,
    theoryMode: 'major',
    theorySelectedChordIdx: 0,
    theoryBuilderRoot: 0,
    theoryBuilderQuality: '',
    theorySelectedInterval: -1,
    theoryCapoRoot: 3, // Eb example
    theoryCapoMode: 'major',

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
    jamCountIn: false,
    jamCountInBeat: 0,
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
    drillsSubMode: 'fretboard', // 'fretboard' | 'ear' | 'theory'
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

    earMode: 'degrees', // 'degrees' | 'progressions' | 'chords' | 'intervals'
    earDifficulty: 'beginner',
    earKeyPref: '0:major',
    earSequenceTimers: [],
    earTarget: null,
    earAnswered: false,
    earStreak: 0,
    earCorrect: 0,
    earTotal: 0,

    theoryDegKey: '0:major',
    degreeLabTimers: [],

    tqMode: 'key', // 'key' | 'roman'
    tqTarget: null,
    tqAnswered: false,
    tqStreak: 0,
    tqCorrect: 0,
    tqTotal: 0
  };

  function persistState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          lang: state.lang,
          toneMode: state.toneMode,
          reverbMode: state.reverbMode,
          tuningId: state.tuningId,
          leftHanded: state.leftHanded,
          volume: state.volume,
          theme: state.theme,
          completedLessons: Array.from(state.completedLessons),
          bestSwitches: state.bestSwitches,
          quizBestStreak: state.quizBestStreak,
          quizStringStats: state.quizStringStats,
          savedSongs: state.savedSongs.slice(0, 30),
          companionServerUrl: state.companionServerUrl,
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

  function clearSequenceTimers(timerList) {
    if (!Array.isArray(timerList)) return;
    while (timerList.length > 0) {
      clearTimeout(timerList.pop());
    }
  }

  function stopAllClocks() {
    scheduler.stop();
    clearSequenceTimers(state.earSequenceTimers);
    clearSequenceTimers(state.degreeLabTimers);
    const prevMode = state.activeClockMode;
    state.activeClockMode = null;

    if (prevMode === 'jam') {
      state.jamActiveSlot = -1;
      state.jamCountInBeat = 0;
      renderJamTransportState();
      if (state.activeTab === 'jam') renderJamStage();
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

    if (state.analyzerIsPlaying && typeof pauseAnalyzerPlayback === 'function') {
      pauseAnalyzerPlayback();
    }
  }

  function recordPracticeActivity(sec) {
    state.practiceSecondsToday += sec || 5;
    persistState();
    const minEl = $('learn-stat-minutes');
    if (minEl) {
      minEl.textContent = `${Math.floor(state.practiceSecondsToday / 60)} ${state.lang === 'vi' ? 'phút' : 'min'}`;
    }
  }

  // ==================== HEADER & GLOBAL CONTROLS ====================
  function syncHeaderUI() {
    if (I18n && typeof I18n.applyDataI18n === 'function') {
      I18n.applyDataI18n(state.lang);
    }

    const langBtn = $('global-lang-btn');
    if (langBtn) {
      langBtn.textContent = state.lang === 'vi' ? 'VI / EN' : 'EN / VI';
      langBtn.classList.toggle('is-selected', state.lang === 'vi');
    }

    const toneSel = $('global-tone-select');
    if (toneSel) toneSel.value = state.toneMode;

    const revSel = $('global-reverb-select');
    if (revSel) revSel.value = state.reverbMode;

    const tuningBtn = $('global-tuning-btn');
    if (tuningBtn) {
      const tuning = Data.TUNINGS[state.tuningId];
      tuningBtn.textContent = `${t('btnTuningPrefix')}: ${tuning.shortName}`;
    }

    const leftBtn = $('global-lefthanded-btn');
    if (leftBtn) {
      leftBtn.classList.toggle('is-selected', state.leftHanded);
      leftBtn.setAttribute('aria-pressed', state.leftHanded ? 'true' : 'false');
    }

    const muteBtn = $('global-mute-btn');
    if (muteBtn) {
      muteBtn.textContent = state.muted ? t('btnMuted') : t('btnSoundOn');
      muteBtn.classList.toggle('fc-badge-error', state.muted);
    }

    const volRange = $('global-volume-range');
    if (volRange) volRange.value = String(Math.round(state.volume * 100));

    const themeBtn = $('standalone-theme-btn');
    if (themeBtn) {
      themeBtn.textContent = state.theme === 'light' ? t('btnDarkMode') : t('btnLightMode');
    }

    audio.setToneMode(state.toneMode);
    audio.setReverbMode(state.reverbMode);
    audio.setVolume(state.volume);
    audio.setMuted(state.muted);
  }

  function switchTab(tabId) {
    const valid = ['learn', 'analyzer', 'theory', 'chords', 'jam', 'fretboard', 'tuner', 'drills'];
    if (!valid.includes(tabId)) return;

    if ((state.activeClockMode || state.analyzerIsPlaying) && tabId !== state.activeTab) {
      stopAllClocks();
    }
    if (state.tunerRepeatActive && tabId !== 'tuner') {
      stopTunerRepeat();
    }
    if (tabId !== 'analyzer') {
      if (state.analyzerMicActive && typeof songListener !== 'undefined' && songListener) {
        songListener.stop();
      }
      if (state.ytCaptureActive && typeof ytListener !== 'undefined' && ytListener) {
        ytListener.stop();
      }
      if (typeof stopAutoScroll === 'function') {
        stopAutoScroll();
      }
    }

    state.activeTab = tabId;
    valid.forEach((id) => {
      const btn = $(`tab-btn-${id}`);
      const panel = $(`panel-${id}`);
      if (btn) {
        btn.classList.toggle('is-active', id === tabId);
        btn.setAttribute('aria-selected', id === tabId ? 'true' : 'false');
      }
      if (panel) {
        panel.classList.toggle('fc-hidden', id !== tabId);
      }
    });

    renderActiveTab();
  }

  function renderActiveTab() {
    if (state.activeTab === 'learn') renderLearnTab();
    else if (state.activeTab === 'analyzer') renderAnalyzerTab();
    else if (state.activeTab === 'theory') renderTheoryTab();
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

    if (action.tab === 'analyzer') {
      state.analyzerSubMode = p.subMode || 'audio';
      switchTab('analyzer');
      return;
    }

    if (action.tab === 'theory') {
      state.theorySubMode = p.subMode || 'cof';
      if (p.root !== undefined) state.theoryRoot = Number(p.root);
      if (p.mode) state.theoryMode = p.mode;
      switchTab('theory');
      return;
    }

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
      state.drillsSubMode = p.subMode === 'ear' ? 'ear' : p.subMode === 'theory' ? 'theory' : 'fretboard';
      if (p.scope) state.quizScope = p.scope;
      if (p.earMode) state.earMode = p.earMode;
      if (p.earKeyPref) state.earKeyPref = p.earKeyPref;
      if (state.drillsSubMode === 'fretboard') nextFretboardQuizQuestion(false);
      else if (state.drillsSubMode === 'ear') nextEarQuestion(false);
      else nextTheoryQuizQuestion(false);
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
    const isVi = state.lang === 'vi';
    const sel = $('routine-select');
    if (sel && (sel.options.length === 0 || sel.dataset.lang !== state.lang)) {
      sel.innerHTML = '';
      Data.PRACTICE_ROUTINES.forEach((r) => {
        const opt = document.createElement('option');
        opt.value = r.id;
        const rName = isVi ? r.nameVi || r.name : r.name;
        opt.textContent = `${rName} (${r.totalMinutes}${isVi ? 'p' : 'm'})`;
        sel.appendChild(opt);
      });
      sel.dataset.lang = state.lang;
    }
    if (sel) sel.value = routine.id;

    const timerEl = $('routine-timer-display');
    if (timerEl) timerEl.textContent = formatClock(state.routineSecondsLeft);

    const startBtn = $('routine-start-btn');
    if (startBtn) {
      startBtn.textContent = state.routineRunning ? t('routinePause') : t('routineStart');
      startBtn.classList.toggle('fc-btn-primary', !state.routineRunning);
    }

    const descEl = $('routine-desc');
    if (descEl) descEl.textContent = isVi ? routine.descriptionVi || routine.description : routine.description;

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
      const blkTitle = isVi ? blk.titleVi || blk.title : blk.title;
      title.textContent = `${idx + 1}. ${blkTitle}`;
      title.style.fontWeight = idx === state.routineBlockIdx ? '700' : '500';

      const dur = document.createElement('span');
      dur.className = 'fc-badge';
      dur.textContent = `${blk.minutes}${isVi ? 'p' : 'm'}`;

      left.appendChild(chk);
      left.appendChild(title);
      left.appendChild(dur);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'fc-btn fc-btn-sm';
      openBtn.textContent = t('routineOpenStudio');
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
    const isVi = state.lang === 'vi';
    const totalLessons = Data.CURRICULUM.reduce((acc, st) => acc + st.lessons.length, 0);
    const doneCount = state.completedLessons.size;

    const minEl = $('learn-stat-minutes');
    if (minEl) minEl.textContent = `${Math.floor(state.practiceSecondsToday / 60)} ${isVi ? 'phút' : 'min'}`;
    const streakEl = $('learn-stat-streak');
    if (streakEl) {
      streakEl.textContent = isVi
        ? `${state.streakDays} ngày`
        : `${state.streakDays} day${state.streakDays === 1 ? '' : 's'}`;
    }
    const compEl = $('learn-stat-completed');
    if (compEl) compEl.textContent = `${doneCount} / ${totalLessons} ${t('lessonsDoneSuffix')}`;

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
        btn.textContent = `${isVi ? 'Chặng' : 'Stage'} ${st.stage} (${doneInStage}/${st.lessons.length})`;
        btn.addEventListener('click', () => {
          state.activeStage = st.stage;
          renderLearnTab();
        });
        pillsEl.appendChild(btn);
      });
    }

    const stageObj = Data.CURRICULUM.find((s) => s.stage === state.activeStage) || Data.CURRICULUM[0];
    const stTitle = isVi ? stageObj.titleVi || stageObj.title : stageObj.titleEn || stageObj.title;
    const stGoal = isVi ? stageObj.goalVi || stageObj.goal : stageObj.goalEn || stageObj.goal;
    const titleEl = $('curriculum-stage-title');
    if (titleEl) titleEl.textContent = `${isVi ? 'Chặng' : 'Stage'} ${stageObj.stage}: ${stTitle}`;
    const goalEl = $('curriculum-stage-goal');
    if (goalEl) goalEl.textContent = stGoal;

    const gridEl = $('curriculum-lessons-grid');
    if (!gridEl) return;
    gridEl.innerHTML = '';

    stageObj.lessons.forEach((lesson) => {
      const isDone = state.completedLessons.has(lesson.id);
      const lTitle = isVi ? lesson.titleVi || lesson.title : lesson.titleEn || lesson.title;
      const lDur = isVi ? lesson.durationVi || lesson.duration : lesson.duration;
      const lObj = isVi ? lesson.objectiveVi || lesson.objective : lesson.objectiveEn || lesson.objective;
      const lSteps = isVi ? lesson.stepsVi || lesson.steps : lesson.stepsEn || lesson.steps;
      const lFix = isVi ? lesson.mistakeFixVi || lesson.mistakeFix : lesson.mistakeFixEn || lesson.mistakeFix;
      const lLaunch = isVi ? lesson.launchLabelVi || lesson.launchLabel : lesson.launchLabelEn || lesson.launchLabel;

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
      h3.textContent = lTitle;
      const badge = document.createElement('span');
      badge.className = `fc-badge${isDone ? ' fc-badge-success' : ''}`;
      badge.textContent = isDone ? t('lessonCompleted') : lDur;
      hdr.appendChild(h3);
      hdr.appendChild(badge);

      const objP = document.createElement('p');
      objP.className = 'fc-muted';
      objP.style.margin = '0';
      objP.textContent = lObj;

      const ul = document.createElement('ol');
      ul.style.margin = '4px 0';
      ul.style.paddingLeft = '18px';
      ul.style.fontSize = '13px';
      lSteps.forEach((step) => {
        const li = document.createElement('li');
        li.style.marginBottom = '4px';
        li.textContent = step;
        ul.appendChild(li);
      });

      const fixBox = document.createElement('div');
      fixBox.className = 'fc-surface-inset';
      fixBox.style.fontSize = '12px';
      fixBox.style.color = 'var(--muted-foreground)';
      fixBox.textContent = lFix;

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
      doneBtn.textContent = isDone ? t('lessonDoneBadge') : t('lessonMarkDone');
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
      launchBtn.textContent = `${lLaunch} →`;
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
      { id: 'all', label: t('catAll') },
      { id: 'open', label: t('catOpen') },
      { id: 'barre', label: t('catBarre') },
      { id: 'seventh', label: t('catSeventh') },
      { id: 'sus_add', label: t('catSusAdd') },
      { id: 'dim', label: t('catDim') },
      { id: 'power', label: t('catPower') }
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
        empty.textContent = state.lang === 'vi' ? 'Không tìm thấy hợp âm phù hợp.' : 'No matching chords found.';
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
        capoBadge.textContent =
          state.lang === 'vi'
            ? `Capo ${state.chordCapo} → Vang thành ${sounding}`
            : `Capo ${state.chordCapo} → Sounds as ${sounding}`;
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
            audio.pluckNote(midi, { gain: 0.78, stringIdx: s });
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
      tonesEl.textContent =
        state.lang === 'vi'
          ? `Công thức: ${formula}   |   Các dây vang: ${notes.join(' · ')}`
          : `Formula: ${formula}   |   Strings sounding: ${notes.join(' · ')}`;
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
    const isVi = state.lang === 'vi';
    const timerEl = $('switch-drill-timer');
    if (timerEl) timerEl.textContent = `${state.drillSecondsLeft}s`;
    const countEl = $('switch-drill-count');
    if (countEl) countEl.textContent = String(state.drillCount);
    const bestEl = $('switch-drill-best');
    const best = state.bestSwitches[getSwitchPairKey()] || 0;
    if (bestEl) {
      let tier = isVi ? 'Đang tập' : 'Building';
      if (best >= 60) tier = isVi ? 'Thành thạo (60+)' : 'Fluent (60+)';
      else if (best >= 30) tier = isVi ? 'Tốt (30+)' : 'Solid (30+)';
      bestEl.textContent = `${best} (${tier})`;
    }
    const startBtn = $('switch-drill-start-btn');
    if (startBtn) startBtn.textContent = state.drillRunning ? t('switchDrillPause') : t('switchDrillStart');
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
    const isVi = state.lang === 'vi';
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
      loopBtn.textContent = isRunning ? t('switchLoopStop') : t('switchLoopStart');
      loopBtn.classList.toggle('fc-btn-primary', !isRunning);
    }
    if (statusEl) {
      const sym = state.switchActiveSide === 'A' ? state.switchChordA : state.switchChordB;
      statusEl.textContent = isRunning
        ? isVi
          ? `Đang chạy ${sym} (Phách ${state.switchBeatInChord + 1}/${state.switchBeatsPerChord})`
          : `Playing ${sym} (Beat ${state.switchBeatInChord + 1}/${state.switchBeatsPerChord})`
        : t('switchReady');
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
    state.jamNotes = state.lang === 'vi' ? prog.notesVi || prog.notes : prog.notes;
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
    const isVi = state.lang === 'vi';
    const progSel = $('jam-progression-select');
    if (progSel) {
      if (progSel.options.length === 0 || progSel.dataset.lang !== state.lang) {
        progSel.innerHTML = '';
        Data.PROGRESSIONS.forEach((p) => {
          const opt = document.createElement('option');
          opt.value = p.id;
          const pName = isVi ? p.nameVi || p.name : p.name;
          opt.textContent = `${pName} (${p.genre})`;
          progSel.appendChild(opt);
        });
        progSel.dataset.lang = state.lang;
      }
      progSel.value = state.jamProgressionId;
    }

    const patSel = $('jam-pattern-select');
    if (patSel) {
      if (patSel.options.length === 0 || patSel.dataset.lang !== state.lang) {
        patSel.innerHTML = '';
        Data.STRUM_PATTERNS.forEach((pat) => {
          const opt = document.createElement('option');
          opt.value = pat.id;
          const patName = isVi ? pat.nameVi || pat.name : pat.name;
          opt.textContent = `${patName} (${pat.timeSig})`;
          patSel.appendChild(opt);
        });
        patSel.dataset.lang = state.lang;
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
    const countInBtn = $('jam-countin-btn');
    if (countInBtn) countInBtn.classList.toggle('is-selected', state.jamCountIn);

    const activeProg = Data.PROGRESSIONS.find((p) => p.id === state.jamProgressionId);
    const notesEl = $('jam-progression-notes');
    if (notesEl) {
      const localizedDefault = activeProg ? (isVi ? activeProg.notesVi || activeProg.notes : activeProg.notes) : '';
      notesEl.textContent =
        state.jamNotes ||
        localizedDefault ||
        (isVi ? 'Chuỗi hợp âm tự chọn — nhấp ô bất kỳ để nghe hoặc nhảy tới.' : 'Custom chord progression — click any bar to preview or jump.');
    }

    const pat = Data.getStrumPatternById(state.jamPatternId);
    const feelEl = $('jam-pattern-feel');
    if (feelEl) {
      const feelTxt = isVi ? pat.feelVi || pat.feel : pat.feel;
      const clickHint = isVi
        ? 'Nhấp vào từng ô phía trên để đổi kiểu (↓ / ↑ / × / B / ♫ / ③ / ② / ① / ·).'
        : 'Click any slot above to customize (↓ / ↑ / × / B / ♫ / ③ / ② / ① / ·).';
      feelEl.textContent = `${feelTxt} ${clickHint}`;
    }

    renderJamStage();
    renderJamTransportState();
  }

  function renderJamStage() {
    const isVi = state.lang === 'vi';
    const chords = state.jamChords.length ? state.jamChords : ['G'];
    const currIdx = Math.min(state.jamActiveBar, chords.length - 1);
    const nextIdx = (currIdx + 1) % chords.length;
    const currChord = Data.getChordById(chords[currIdx]);
    const nextChord = Data.getChordById(chords[nextIdx]);
    const tuning = Data.TUNINGS[state.tuningId];
    const pat = Data.getStrumPatternById(state.jamPatternId);

    const currSym = $('jam-current-symbol');
    if (currSym) {
      if (state.activeClockMode === 'jam' && state.jamCountInBeat > 0) {
        currSym.textContent = isVi ? `Đếm ${state.jamCountInBeat}` : `Count ${state.jamCountInBeat}`;
      } else {
        const disp = state.jamCapo > 0 ? Data.transposeChordSymbol(currChord.symbol, state.jamCapo) : currChord.symbol;
        currSym.textContent = state.jamCapo > 0 ? `${currChord.symbol} (${disp})` : currChord.symbol;
      }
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
        barNum.textContent = `${isVi ? 'Ô' : 'Bar'} ${idx + 1}`;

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

    // Strum / fingerpicking rail SVG
    const railHost = $('jam-strum-rail-host');
    if (railHost) {
      railHost.innerHTML = SVG.renderStrumRailSVG({ slots: state.jamSlots, timeSig: pat.timeSig }, state.jamActiveSlot, true);
      const cycle = ['D', 'U', 'x', 'B', 'P', '3', '2', '1', '-'];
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
      const isSixEight = pat.timeSig === '6/8';
      const beatsPerBar = isSixEight ? state.jamSlots.length : Math.max(1, Math.floor(state.jamSlots.length / 2));
      beatHost.innerHTML = '';
      for (let b = 0; b < beatsPerBar; b += 1) {
        const dot = document.createElement('span');
        const isCurrent = state.activeClockMode === 'jam' && state.jamActiveBeat === b;
        const isAccentBeat = b === 0 || (isSixEight && b === 3);
        dot.className = `fc-beat-dot${isAccentBeat ? ' is-downbeat' : ''}${isCurrent ? ' is-active' : ''}`;
        beatHost.appendChild(dot);
      }
    }
  }

  function renderJamTransportState() {
    const playBtn = $('jam-play-btn');
    const isPlaying = state.activeClockMode === 'jam';
    if (playBtn) {
      playBtn.textContent = isPlaying ? t('jamPause') : t('jamPlay');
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
    const pat = Data.getStrumPatternById(state.jamPatternId);
    const isSixEight = pat.timeSig === '6/8';
    const countInSteps = state.jamCountIn ? slotsPerBar : 0;
    const startBarOffset = state.jamActiveBar;
    state.jamCountInBeat = countInSteps > 0 ? 1 : 0;

    scheduler.start(
      state.jamBpm,
      2, // 8th-note grid
      (stepIdx, stepTime) => {
        if (stepIdx < countInSteps) {
          if (isSixEight ? (stepIdx % 3 === 0 || stepIdx < 6) : stepIdx % 2 === 0) {
            const accent = stepIdx === 0 || (isSixEight && stepIdx === 3) ? 2 : 1;
            audio.playMetronomeClick(accent, stepTime);
          }
          return;
        }

        const effStep = stepIdx - countInSteps;
        const totalBars = state.jamChords.length;
        const barNumber = startBarOffset + Math.floor(effStep / slotsPerBar);
        if (!state.jamLoop && barNumber >= startBarOffset + totalBars) {
          return;
        }
        const barIdx = barNumber % totalBars;
        const slotIdx = effStep % slotsPerBar;
        const sym = state.jamSlots[slotIdx];
        const chord = Data.getChordById(state.jamChords[barIdx]);
        const voicing = chord.voicings[0];
        const tuning = Data.TUNINGS[state.tuningId];
        const isFirstSlotOfBar = slotIdx === 0;

        if (state.jamClick && (isSixEight ? slotIdx % 3 === 0 : slotIdx % 2 === 0)) {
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
            gain: 0.44,
            dampPrevious: false
          });
        } else if (sym === 'B') {
          audio.pluckStringInChord(voicing.frets, tuning.midi, 'bass', {
            time: stepTime,
            capo: state.jamCapo,
            gain: isFirstSlotOfBar ? 0.76 : 0.68,
            dampPrevious: isFirstSlotOfBar
          });
        } else if (sym === '3' || sym === '2' || sym === '1') {
          audio.pluckStringInChord(voicing.frets, tuning.midi, Number(sym), {
            time: stepTime,
            capo: state.jamCapo,
            gain: sym === '1' ? 0.66 : 0.56,
            dampPrevious: false
          });
        } else if (sym === 'P') {
          audio.pluckStringInChord(voicing.frets, tuning.midi, 'pinch', {
            time: stepTime,
            capo: state.jamCapo,
            gain: 0.68,
            dampPrevious: false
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
        if (stepIdx < countInSteps) {
          state.jamCountInBeat = isSixEight ? stepIdx + 1 : Math.floor(stepIdx / 2) + 1;
          state.jamActiveSlot = stepIdx;
          state.jamActiveBeat = isSixEight ? stepIdx : Math.floor(stepIdx / 2);
          renderJamStage();
          return;
        }
        state.jamCountInBeat = 0;
        const effStep = stepIdx - countInSteps;
        const totalBars = state.jamChords.length;
        const barNumber = startBarOffset + Math.floor(effStep / slotsPerBar);
        if (!state.jamLoop && barNumber >= startBarOffset + totalBars) {
          stopAllClocks();
          return;
        }
        state.jamActiveBar = barNumber % totalBars;
        state.jamActiveSlot = effStep % slotsPerBar;
        state.jamActiveBeat = isSixEight ? state.jamActiveSlot : Math.floor(state.jamActiveSlot / 2);
        if (effStep % 8 === 0) recordPracticeActivity(3);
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
      noneOpt.textContent = state.lang === 'vi' ? 'Lớp phủ: Tắt' : 'Overlay: None';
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
        const isVi = state.lang === 'vi';
        const s = Number(el.getAttribute('data-fret-string'));
        const f = Number(el.getAttribute('data-fret-num'));
        const midi = Data.getFretMidi(s, f, state.tuningId, state.fbCapo);
        const info = Data.midiToNoteName(midi);
        const freq = Data.midiToFreq(midi);
        const interval = ((midi % 12) - state.fbRoot + 12) % 12;
        const intLabel = Data.INTERVAL_LABELS[interval];

        audio.pluckNote(midi, { gain: 0.75, stringIdx: s });
        recordPracticeActivity(2);

        state.fbActiveNote = { stringIdx: s, fret: f, label: info.note };
        renderFretboardSVGHost();

        const noteEl = $('fb-active-note');
        const freqEl = $('fb-active-freq');
        const posEl = $('fb-active-pos');
        const degEl = $('fb-active-degree');
        if (noteEl) noteEl.textContent = info.full;
        if (freqEl) freqEl.textContent = `${freq.toFixed(1)} Hz`;
        if (posEl) {
          posEl.textContent = isVi
            ? `Dây ${6 - s} · Ngăn ${f}${state.fbCapo ? ` (Capo +${state.fbCapo})` : ''}`
            : `String ${6 - s} · Fret ${f}${state.fbCapo ? ` (+${state.fbCapo} capo)` : ''}`;
        }
        if (degEl) {
          degEl.textContent = isVi
            ? `Quãng từ ${Data.getNoteName(state.fbRoot)}: ${intLabel}`
            : `Interval from ${Data.getNoteName(state.fbRoot)}: ${intLabel}`;
        }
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
    btn.textContent = playing ? t('fbStopScale') : t('fbPlayScale');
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
        audio.pluckNote(note.midi + state.fbCapo, { time: stepTime, gain: 0.72, duration: 1.4, stringIdx: note.stringIdx });
      },
      (stepIdx) => {
        const isVi = state.lang === 'vi';
        const note = sequence[stepIdx % sequence.length];
        state.fbActiveNote = { stringIdx: note.stringIdx, fret: note.fret, label: note.noteName };
        const info = Data.midiToNoteName(note.midi + state.fbCapo);
        const noteEl = $('fb-active-note');
        const freqEl = $('fb-active-freq');
        const posEl = $('fb-active-pos');
        const degEl = $('fb-active-degree');
        if (noteEl) noteEl.textContent = info.full;
        if (freqEl) freqEl.textContent = `${Data.midiToFreq(note.midi + state.fbCapo).toFixed(1)} Hz`;
        if (posEl) posEl.textContent = `${isVi ? 'Dây' : 'String'} ${6 - note.stringIdx} · ${isVi ? 'Ngăn' : 'Fret'} ${note.fret}`;
        if (degEl) degEl.textContent = `${isVi ? 'Bậc' : 'Scale degree'} ${note.degree} (${note.intervalLabel})`;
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
    const isVi = state.lang === 'vi';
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
        centsEl.textContent = `${isVi ? 'Chuẩn' : 'In Tune'} (${info.cents >= 0 ? '+' : ''}${info.cents}¢)`;
        centsEl.className = 'fc-badge fc-badge-success fc-mono';
      } else {
        const dir =
          info.cents < 0
            ? isVi ? 'Thấp · Vặn tăng lên' : 'Flat · Tune Up'
            : isVi ? 'Cao · Chùng xuống' : 'Sharp · Tune Down';
        centsEl.textContent = `${info.cents >= 0 ? '+' : ''}${info.cents}¢ (${dir})`;
        centsEl.className = `fc-badge ${Math.abs(info.cents) <= 18 ? 'fc-badge-warning' : 'fc-badge-error'} fc-mono`;
      }
    }
    if (freqEl) {
      freqEl.textContent = isActive ? `${info.frequency.toFixed(1)} Hz` : '0.0 Hz';
    }

    const statusEl = $('tuner-status-banner');
    if (statusEl) {
      if (!state.tunerMicActive && state.tunerStatusMsg.startsWith('Microphone idle')) {
        statusEl.textContent = isVi
          ? 'Micro đang nghỉ — bấm Bật Micro Lên Dây hoặc nhấn các dây chuẩn bên dưới.'
          : state.tunerStatusMsg;
      } else {
        statusEl.textContent = state.tunerStatusMsg;
      }
    }

    const micBtn = $('tuner-mic-btn');
    if (micBtn) {
      micBtn.textContent = state.tunerMicActive ? t('tunerMicStop') : t('tunerMicStart');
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
    audio.pluckNote(midi, { gain: 0.82, duration: 2.8, stringIdx: sIdx });
    recordPracticeActivity(2);
    renderTunerPegs();
  }

  function renderTunerPegs() {
    const isVi = state.lang === 'vi';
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
      strNum.textContent = `${isVi ? 'Dây' : 'Str'} ${6 - s}`;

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
      toggleBtn.textContent = running ? t('metroStop') : t('metroStart');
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
      audio.pluckNote(midi, { gain: 0.78, stringIdx: s });
    }
    renderDrillsTab();
  }

  function submitFretboardAnswer(guessPc) {
    if (!state.quizTarget || state.quizAnswered) return;
    const isVi = state.lang === 'vi';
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
    audio.pluckNote(state.quizTarget.midi, { gain: 0.78, stringIdx: sIdx });

    const fbEl = $('quiz-feedback');
    if (fbEl) {
      fbEl.textContent = isCorrect
        ? isVi
          ? `Chính xác! Dây ${6 - sIdx}, Ngăn ${state.quizTarget.fret} là ${state.quizTarget.noteName}.`
          : `Correct! String ${6 - sIdx}, Fret ${state.quizTarget.fret} is ${state.quizTarget.noteName}.`
        : isVi
        ? `Chưa đúng — Dây ${6 - sIdx}, Ngăn ${state.quizTarget.fret} là ${state.quizTarget.noteName}.`
        : `Not quite — String ${6 - sIdx}, Fret ${state.quizTarget.fret} is ${state.quizTarget.noteName}.`;
      fbEl.className = `fc-badge ${isCorrect ? 'fc-badge-success' : 'fc-badge-error'}`;
    }

    renderQuizStatsAndBoard();
  }

  function renderQuizStatsAndBoard() {
    const isVi = state.lang === 'vi';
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
        item.textContent = `${isVi ? 'Dây' : 'Str'} ${6 - s}: ${st.t > 0 ? `${pct}% (${st.c}/${st.t})` : '—'}`;
        statsEl.appendChild(item);
      }
    }
  }

  // ---- Ear Trainer ----
  const EAR_CHORD_POOLS = {
    beginner: [
      { id: 'Major', label: 'Major Triad', intervals: [0, 4, 7], tip: 'Bright, stable, happy triad (1 – 3 – 5).', tipVi: 'Trưởng (1–3–5): Sáng, vui, vững chãi.' },
      { id: 'Minor', label: 'Minor Triad', intervals: [0, 3, 7], tip: 'Darker, wistful sound due to the lowered b3 (1 – b3 – 5).', tipVi: 'Thứ (1–b3–5): Trầm lắng, buồn êm do bậc 3 giảm.' },
      { id: 'Dom7', label: 'Dominant 7th', intervals: [0, 4, 7, 10], tip: 'Bluesy major triad with a gritty b7 tension wanting to resolve.', tipVi: 'Bảy Át (1–3–5–b7): Căng kiểu Blues, hút về chủ âm.' }
    ],
    all: [
      { id: 'Major', label: 'Major Triad', intervals: [0, 4, 7], tip: 'Bright, stable triad (1 – 3 – 5).', tipVi: 'Trưởng (1–3–5): Sáng, vững chãi.' },
      { id: 'Minor', label: 'Minor Triad', intervals: [0, 3, 7], tip: 'Melancholic minor third color (1 – b3 – 5).', tipVi: 'Thứ (1–b3–5): Sâu lắng, tự sự.' },
      { id: 'Dom7', label: 'Dominant 7th', intervals: [0, 4, 7, 10], tip: 'Bluesy major 3rd + b7 tritone tension.', tipVi: 'Bảy Át: Căng réo rắt kiểu Blues/Bolero.' },
      { id: 'Maj7', label: 'Major 7th', intervals: [0, 4, 7, 11], tip: 'Lush, dreamy jazz shimmer from the natural 7th.', tipVi: 'Maj7 (1–3–5–7): Bay bổng, lãng mạn.' },
      { id: 'Min7', label: 'Minor 7th', intervals: [0, 3, 7, 10], tip: 'Smooth, mellow R&B/neo-soul minor chord (1 – b3 – 5 – b7).', tipVi: 'm7 (1–b3–5–b7): Êm mượt kiểu Acoustic/Ballad.' },
      { id: 'Sus4', label: 'Suspended 4th', intervals: [0, 5, 7], tip: 'Open, unresolved 4th hovering above the 5th.', tipVi: 'Sus4 (1–4–5): Lơ lửng muốn giải tỏa về Trưởng.' }
    ]
  };

  const EAR_INTERVAL_POOLS = {
    beginner: [
      { id: '3', label: 'Minor 3rd (3 st)', semitones: 3, tip: 'Dark step; opening of Smoke on the Water or minor chords.', tipVi: 'Quãng 3 thứ (3 ngăn): Màu buồn nền tảng của hợp âm Thứ.' },
      { id: '4', label: 'Major 3rd (4 st)', semitones: 4, tip: 'Bright doorbell chime; opening of major chords.', tipVi: 'Quãng 3 trưởng (4 ngăn): Tiếng chuông sáng của hợp âm Trưởng.' },
      { id: '7', label: 'Perfect 5th (7 st)', semitones: 7, tip: 'Hollow, heroic power-chord interval (Star Wars theme).', tipVi: 'Quãng 5 đúng (7 ngăn): Rỗng, mạnh kiểu Power Chord.' },
      { id: '12', label: 'Octave (12 st)', semitones: 12, tip: 'Same note name doubled higher (Somewhere Over the Rainbow).', tipVi: 'Quãng 8 (12 ngăn): Cùng tên nốt nhân đôi cao độ.' }
    ],
    all: [
      { id: '2', label: 'Major 2nd (2 st)', semitones: 2, tip: 'Whole-step scale movement (Happy Birthday start).', tipVi: 'Quãng 2 trưởng (2 ngăn): Bước nhảy 1 cung.' },
      { id: '3', label: 'Minor 3rd (3 st)', semitones: 3, tip: 'Sad/dark minor chord foundation.', tipVi: 'Quãng 3 thứ (3 ngăn): Nền hợp âm Thứ.' },
      { id: '4', label: 'Major 3rd (4 st)', semitones: 4, tip: 'Happy/bright major chord foundation.', tipVi: 'Quãng 3 trưởng (4 ngăn): Nền hợp âm Trưởng.' },
      { id: '5', label: 'Perfect 4th (5 st)', semitones: 5, tip: 'Here Comes the Bride / Amazing Grace leap.', tipVi: 'Quãng 4 đúng (5 ngăn): Mở sáng, bước từ I lên IV.' },
      { id: '7', label: 'Perfect 5th (7 st)', semitones: 7, tip: 'Power chord & Star Wars main theme leap.', tipVi: 'Quãng 5 đúng (7 ngăn): Bước từ I lên V.' },
      { id: '10', label: 'Minor 7th (10 st)', semitones: 10, tip: 'Bluesy wide leap below the octave.', tipVi: 'Quãng 7 thứ (10 ngăn): Quãng rộng màu Blues/Dom7.' },
      { id: '12', label: 'Octave (12 st)', semitones: 12, tip: 'Identical pitch class one register higher.', tipVi: 'Quãng 8 (12 ngăn): Cùng nốt ở quãng cao hơn.' }
    ]
  };

  const EAR_PROG_POOLS = {
    major: {
      beginner: [
        { id: 'prog_pop', romans: ['I', 'V', 'vi', 'IV'], labelVi: 'I – V – vi – IV (Pop Quốc Dân)', labelEn: 'I – V – vi – IV (Axis Pop)', tipVi: 'Sáng (I) → căng lên V → rớt trầm êm về vi → mở thoáng sang IV.', tipEn: 'Bright I → driving V → emotional drop to vi → warm lift on IV.' },
        { id: 'prog_50s', romans: ['I', 'vi', 'IV', 'V'], labelVi: 'I – vi – IV – V (Ballad Cổ Điển)', labelEn: 'I – vi – IV – V (50s Ballad)', tipVi: 'Từ I lùi ngay 3 ngăn xuống thứ song song vi rồi đi lên IV → V.', tipEn: 'Drops right away from I to relative minor vi (-3 frets), then IV → V.' },
        { id: 'prog_cadence', romans: ['I', 'IV', 'V', 'I'], labelVi: 'I – IV – V – I (3 Trưởng Chốt Chủ)', labelEn: 'I – IV – V – I (Core Cadence)', tipVi: 'Cả 4 ô đều hợp âm Trưởng sáng: I mở ra IV, lên cao trào V rồi về I.', tipEn: 'All bright Major chords: I lifts to IV, peaks on V, resolves home to I.' },
        { id: 'prog_folk', romans: ['I', 'IV', 'vi', 'V'], labelVi: 'I – IV – vi – V (Acoustic Mộc)', labelEn: 'I – IV – vi – V (Acoustic Lift)', tipVi: 'Mở lên IV ở ô 2 trước khi trầm xuống vi rồi hút về V.', tipEn: 'Opens warmly on IV in bar 2 before turning onto vi → V.' }
      ],
      all: [
        { id: 'prog_pop', romans: ['I', 'V', 'vi', 'IV'], labelVi: 'I – V – vi – IV (Pop Quốc Dân)', labelEn: 'I – V – vi – IV (Axis Pop)', tipVi: 'Sáng (I) → căng lên V → rớt trầm êm về vi → mở thoáng sang IV.', tipEn: 'Bright I → driving V → emotional drop to vi → warm lift on IV.' },
        { id: 'prog_50s', romans: ['I', 'vi', 'IV', 'V'], labelVi: 'I – vi – IV – V (Ballad Cổ Điển)', labelEn: 'I – vi – IV – V (50s Ballad)', tipVi: 'Từ I lùi ngay 3 ngăn xuống thứ song song vi rồi đi lên IV → V.', tipEn: 'Drops right away from I to relative minor vi (-3 frets), then IV → V.' },
        { id: 'prog_cadence', romans: ['I', 'IV', 'V', 'I'], labelVi: 'I – IV – V – I (3 Trưởng Chốt Chủ)', labelEn: 'I – IV – V – I (Core Cadence)', tipVi: 'Cả 4 ô đều hợp âm Trưởng sáng: I mở ra IV, lên cao trào V rồi về I.', tipEn: 'All bright Major chords: I lifts to IV, peaks on V, resolves home to I.' },
        { id: 'prog_folk', romans: ['I', 'IV', 'vi', 'V'], labelVi: 'I – IV – vi – V (Acoustic Mộc)', labelEn: 'I – IV – vi – V (Acoustic Lift)', tipVi: 'Mở lên IV ở ô 2 trước khi trầm xuống vi rồi hút về V.', tipEn: 'Opens warmly on IV in bar 2 before turning onto vi → V.' },
        { id: 'prog_turnaround', romans: ['I', 'ii', 'V', 'I'], labelVi: 'I – ii – V – I (Chuyển Tiếp Êm)', labelEn: 'I – ii – V – I (Smooth Turnaround)', tipVi: 'Bậc ii thứ (+2 ngăn) lấy đà rất mượt vào V trước khi về I.', tipEn: 'Pre-dominant ii steps smoothly into V before resolving home to I.' },
        { id: 'prog_climb', romans: ['I', 'iii', 'IV', 'V'], labelVi: 'I – iii – IV – V (Đi Qua Bậc iii)', labelEn: 'I – iii – IV – V (Rising Lift)', tipVi: 'Đi qua bậc iii mơ màng (giữa I và IV) rồi bùng lên IV → V.', tipEn: 'Steps gently through floating iii before rising into IV → V.' },
        { id: 'prog_canon', romans: ['I', 'V', 'vi', 'iii'], labelVi: 'I – V – vi – iii (Nửa Đầu Canon)', labelEn: 'I – V – vi – iii (Canon Walkdown)', tipVi: 'Nửa đầu Canon với bass bước xuống quen thuộc qua V → vi → iii.', tipEn: 'Opening half of Canon descending steadily through V → vi → iii.' },
        { id: 'prog_subdom', romans: ['I', 'IV', 'ii', 'V'], labelVi: 'I – IV – ii – V (Ballad Giàu Màu)', labelEn: 'I – IV – ii – V (Extended Ballad)', tipVi: 'Đổi màu từ IV Trưởng sang ii Thứ cùng nhóm Hạ át trước khi sang V.', tipEn: 'Shifts color from warm IV into minor ii pre-dominant before V.' }
      ]
    },
    minor: {
      beginner: [
        { id: 'prog_m_pop', romans: ['i', 'VI', 'III', 'VII'], labelVi: 'i – VI – III – VII (Ballad Hiện Đại)', labelEn: 'i – VI – III – VII (Modern Minor)', tipVi: 'Sáng bừng lên hai hợp âm Trưởng giữa (VI – III) rồi qua VII.', tipEn: 'Brightens across Major VI – III in the middle before driving through VII.' },
        { id: 'prog_m_bolero', romans: ['i', 'iv', 'V7', 'i'], labelVi: 'i – iv – V7 – i (Bolero Truyền Thống)', labelEn: 'i – iv – V7 – i (Classic Bolero)', tipVi: 'Xuống iv trầm sâu, kéo căng bằng hợp âm Bảy V7 rồi dứt về i.', tipEn: 'Sorrowful subdominant iv into dramatic harmonic V7 resolving to i.' },
        { id: 'prog_m_andalusian', romans: ['i', 'VII', 'VI', 'V7'], labelVi: 'i – VII – VI – V7 (Bass Đi Xuống)', labelEn: 'i – VII – VI – V7 (Descending Bass)', tipVi: 'Nghe nốt bass bước xuống từng nấc (i → VII → VI → V7).', tipEn: 'Distinctive descending bassline stepping down into urgent V7.' },
        { id: 'prog_m_slow', romans: ['i', 'iv', 'VI', 'V7'], labelVi: 'i – iv – VI – V7 (Slow Rock Thứ)', labelEn: 'i – iv – VI – V7 (Slow Rock Minor)', tipVi: 'Từ iv trầm mở sáng nhẹ sang VI trước khi dồn lực ở V7.', tipEn: 'Moves from deep iv to bright VI before building V7 tension.' }
      ],
      all: [
        { id: 'prog_m_pop', romans: ['i', 'VI', 'III', 'VII'], labelVi: 'i – VI – III – VII (Ballad Hiện Đại)', labelEn: 'i – VI – III – VII (Modern Minor)', tipVi: 'Sáng bừng lên hai hợp âm Trưởng giữa (VI – III) rồi qua VII.', tipEn: 'Brightens across Major VI – III in the middle before driving through VII.' },
        { id: 'prog_m_bolero', romans: ['i', 'iv', 'V7', 'i'], labelVi: 'i – iv – V7 – i (Bolero Truyền Thống)', labelEn: 'i – iv – V7 – i (Classic Bolero)', tipVi: 'Xuống iv trầm sâu, kéo căng bằng hợp âm Bảy V7 rồi dứt về i.', tipEn: 'Sorrowful subdominant iv into dramatic harmonic V7 resolving to i.' },
        { id: 'prog_m_andalusian', romans: ['i', 'VII', 'VI', 'V7'], labelVi: 'i – VII – VI – V7 (Bass Đi Xuống)', labelEn: 'i – VII – VI – V7 (Descending Bass)', tipVi: 'Nghe nốt bass bước xuống từng nấc (i → VII → VI → V7).', tipEn: 'Distinctive descending bassline stepping down into urgent V7.' },
        { id: 'prog_m_slow', romans: ['i', 'iv', 'VI', 'V7'], labelVi: 'i – iv – VI – V7 (Slow Rock Thứ)', labelEn: 'i – iv – VI – V7 (Slow Rock Minor)', tipVi: 'Từ iv trầm mở sáng nhẹ sang VI trước khi dồn lực ở V7.', tipEn: 'Moves from deep iv to bright VI before building V7 tension.' },
        { id: 'prog_m_alt', romans: ['i', 'VI', 'iv', 'V7'], labelVi: 'i – VI – iv – V7 (Trữ Tình Sâu Lắng)', labelEn: 'i – VI – iv – V7 (Deep Ballad Turn)', tipVi: 'Mở sáng nhẹ sang VI rồi trở lại iv trầm sâu trước V7.', tipEn: 'Lifts briefly onto VI before dipping back into iv → V7.' },
        { id: 'prog_m_folk', romans: ['i', 'III', 'VII', 'iv'], labelVi: 'i – III – VII – iv (Folk Thứ)', labelEn: 'i – III – VII – iv (Minor Folk Loop)', tipVi: 'Nhảy thẳng lên Trưởng Song Song III, qua VII rồi lùi về iv.', tipEn: 'Jumps early to Relative Major III, steps through VII to iv.' }
      ]
    }
  };

  function parseEarKeyPref(pref) {
    if (!pref || pref === 'random') {
      const roots = [0, 7, 2, 9, 5];
      return {
        rootPc: roots[Math.floor(Math.random() * roots.length)],
        mode: 'major'
      };
    }
    const parts = String(pref).split(':');
    return {
      rootPc: Number(parts[0]) || 0,
      mode: parts[1] === 'minor' ? 'minor' : 'major'
    };
  }

  function romanToSymbolInDia(roman, dia) {
    if (!dia) return 'C';
    if (roman === 'V7' && dia.harmonicV7) return dia.harmonicV7.symbol;
    const found = dia.chords.find((c) => c.roman === roman);
    return found ? found.symbol : dia.chords[0].symbol;
  }

  function playChordSequenceWithTimers(chordSymbols, timerList, opts) {
    const options = opts || {};
    clearSequenceTimers(timerList);
    const ctx = audio.ensureContext();
    const tuning = Data.TUNINGS[state.tuningId];
    const stepMs = options.stepMs || 820;
    const gain = options.gain || 0.68;

    chordSymbols.forEach((sym, idx) => {
      const delay = idx * stepMs + (options.extraGapBeforeLastMs && idx === chordSymbols.length - 1 ? options.extraGapBeforeLastMs : 0);
      const tId = setTimeout(() => {
        if (audio.muted) return;
        const ch = Data.resolveChordForSymbol(sym);
        const v = ch.voicings[0];
        if (options.bassOnly) {
          audio.dampAll(ctx ? ctx.currentTime : undefined, 0.035);
          audio.strumChord(v.frets, tuning.midi, {
            direction: 'bass',
            gain: gain * 1.05,
            duration: 1.5,
            dampPrevious: false
          });
        } else if (options.bassFirst) {
          const nowT = ctx ? ctx.currentTime : 0;
          audio.dampAll(nowT, 0.035);
          audio.strumChord(v.frets, tuning.midi, {
            time: nowT,
            direction: 'bass',
            gain: gain * 0.95,
            duration: 1.2,
            dampPrevious: false
          });
          audio.strumChord(v.frets, tuning.midi, {
            time: nowT + 0.28,
            direction: 'down',
            gain,
            duration: 1.6,
            dampPrevious: false
          });
        } else {
          audio.strumChord(v.frets, tuning.midi, {
            direction: 'down',
            gain,
            duration: 1.8,
            dampPrevious: true
          });
        }
        if (typeof options.onStep === 'function') options.onStep(idx, sym);
      }, delay);
      timerList.push(tId);
    });

    if (typeof options.onDone === 'function') {
      const totalDelay =
        (chordSymbols.length - 1) * stepMs +
        (options.extraGapBeforeLastMs || 0) +
        stepMs;
      const doneId = setTimeout(() => options.onDone(), totalDelay);
      timerList.push(doneId);
    }
  }

  function highlightEarSlot(idx) {
    const slotsEl = $('ear-context-slots');
    if (!slotsEl) return;
    slotsEl.querySelectorAll('[data-ear-slot]').forEach((el) => {
      el.classList.toggle('is-active', Number(el.getAttribute('data-ear-slot')) === idx);
    });
  }

  function nextEarQuestion(autoPlay) {
    clearSequenceTimers(state.earSequenceTimers);
    state.earAnswered = false;

    if (state.earMode === 'degrees') {
      const { rootPc, mode } = parseEarKeyPref(state.earKeyPref);
      const dia = Data.getKeyDiatonicChords(rootPc, mode);
      const profiles = Data.DEGREE_EAR_PROFILES[mode];
      const allowedBeginner = mode === 'minor' ? new Set(['i', 'iv', 'V7', 'VI']) : new Set(['I', 'IV', 'V', 'vi']);
      const pool = state.earDifficulty === 'beginner'
        ? profiles.filter((p) => allowedBeginner.has(p.roman))
        : profiles;

      const prevRoman = state.earTarget && state.earTarget.mode === 'degrees' ? state.earTarget.targetProfile.roman : null;
      const nonRepeat = pool.filter((p) => p.roman !== prevRoman);
      const pickPool = nonRepeat.length > 0 ? nonRepeat : pool;
      const targetProfile = pickPool[Math.floor(Math.random() * pickPool.length)];
      const tonicSym = dia.chords[0].symbol;
      const targetSym = romanToSymbolInDia(targetProfile.roman, dia);

      state.earTarget = {
        mode: 'degrees',
        keyInfo: { rootPc, mode, preferFlats: dia.preferFlats, tonicRoman: mode === 'minor' ? 'i' : 'I' },
        dia,
        tonicSym,
        targetProfile,
        targetSym,
        correctId: targetProfile.roman,
        pool
      };
    } else if (state.earMode === 'progressions') {
      const { rootPc, mode } = parseEarKeyPref(state.earKeyPref);
      const dia = Data.getKeyDiatonicChords(rootPc, mode);
      const bank = EAR_PROG_POOLS[mode][state.earDifficulty] || EAR_PROG_POOLS[mode].beginner;
      const prevId = state.earTarget && state.earTarget.mode === 'progressions' ? state.earTarget.targetProg.id : null;
      const nonRepeat = bank.filter((p) => p.id !== prevId);
      const targetProg = (nonRepeat.length > 0 ? nonRepeat : bank)[Math.floor(Math.random() * (nonRepeat.length > 0 ? nonRepeat.length : bank.length))];
      const distractors = bank
        .filter((p) => p.id !== targetProg.id)
        .map((o) => ({ o, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .slice(0, 3)
        .map((x) => x.o);
      const options = [targetProg, ...distractors]
        .map((o) => ({ o, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .map((x) => x.o);
      const targetChords = targetProg.romans.map((rom) => romanToSymbolInDia(rom, dia));

      state.earTarget = {
        mode: 'progressions',
        keyInfo: { rootPc, mode, preferFlats: dia.preferFlats, tonicRoman: mode === 'minor' ? 'i' : 'I' },
        dia,
        tonicSym: dia.chords[0].symbol,
        targetProg,
        targetChords,
        correctId: targetProg.id,
        options
      };
    } else {
      const pool =
        state.earMode === 'intervals'
          ? EAR_INTERVAL_POOLS[state.earDifficulty]
          : EAR_CHORD_POOLS[state.earDifficulty];
      const item = pool[Math.floor(Math.random() * pool.length)];
      const rootMidi = 48 + Math.floor(Math.random() * 10); // C3..A3 guitar mid-register
      state.earTarget = {
        mode: state.earMode,
        item,
        rootMidi,
        rootName: Data.midiToNoteName(rootMidi).note,
        correctId: item.id
      };
    }

    if (autoPlay) playEarPrompt('primary');
    renderDrillsTab();
  }

  function playEarPrompt(style) {
    if (!state.earTarget) return;
    const isVi = state.lang === 'vi';
    const ctx = audio.ensureContext();
    const now = ctx ? ctx.currentTime : 0;

    if (state.earTarget.mode === 'degrees') {
      const t = state.earTarget;
      if (style === 'hint') {
        playChordSequenceWithTimers([t.tonicSym, t.targetSym], state.earSequenceTimers, {
          stepMs: 760,
          bassOnly: true,
          onStep: (idx) => highlightEarSlot(idx),
          onDone: () => highlightEarSlot(-1)
        });
        const fb = $('ear-feedback');
        if (fb && !state.earAnswered) {
          const hintLabel = isVi ? 'Gợi ý nốt Bass:' : 'Bass hint:';
          const qHint = isVi
            ? (t.targetProfile.quality === 'Minor' ? 'Hợp âm màu Trầm (Thứ)' : t.targetProfile.quality === 'Dom7' ? 'Hợp âm Bảy Át (căng)' : 'Hợp âm màu Sáng (Trưởng)')
            : `${t.targetProfile.quality} color`;
          fb.textContent = `${hintLabel} ${isVi ? t.targetProfile.bassStepVi : t.targetProfile.bassStepEn} · ${qHint}.`;
          fb.className = 'fc-badge fc-badge-warning';
        }
      } else if (style === 'secondary') {
        const anchorDom = t.keyInfo.mode === 'minor' ? romanToSymbolInDia('V7', t.dia) : romanToSymbolInDia('V', t.dia);
        playChordSequenceWithTimers([t.tonicSym, anchorDom, t.tonicSym, t.targetSym], state.earSequenceTimers, {
          stepMs: 620,
          extraGapBeforeLastMs: 260,
          onStep: (idx) => {
            if (idx < 3) highlightEarSlot(0);
            else highlightEarSlot(1);
          },
          onDone: () => highlightEarSlot(-1)
        });
      } else {
        playChordSequenceWithTimers([t.tonicSym, t.targetSym], state.earSequenceTimers, {
          stepMs: 880,
          onStep: (idx) => highlightEarSlot(idx),
          onDone: () => highlightEarSlot(-1)
        });
      }
      return;
    }

    if (state.earTarget.mode === 'progressions') {
      const t = state.earTarget;
      if (style === 'hint') {
        playChordSequenceWithTimers(t.targetChords, state.earSequenceTimers, {
          stepMs: 700,
          bassOnly: true,
          onStep: (idx) => highlightEarSlot(idx),
          onDone: () => highlightEarSlot(-1)
        });
        const fb = $('ear-feedback');
        if (fb && !state.earAnswered) {
          fb.textContent = isVi
            ? 'Đang phát riêng 4 nốt Bass đi theo từng ô nhịp — hãy nghe chiều lên/xuống của nốt trầm!'
            : 'Playing the 4 lowest bass notes only — track whether each step rises or falls!';
          fb.className = 'fc-badge fc-badge-warning';
        }
      } else if (style === 'secondary') {
        playChordSequenceWithTimers(t.targetChords, state.earSequenceTimers, {
          stepMs: 1120,
          bassFirst: true,
          onStep: (idx) => highlightEarSlot(idx),
          onDone: () => highlightEarSlot(-1)
        });
      } else {
        playChordSequenceWithTimers(t.targetChords, state.earSequenceTimers, {
          stepMs: 860,
          onStep: (idx) => highlightEarSlot(idx),
          onDone: () => highlightEarSlot(-1)
        });
      }
      return;
    }

    const { item, rootMidi } = state.earTarget;
    if (state.earMode === 'intervals') {
      const topMidi = rootMidi + item.semitones;
      if (style === 'secondary') {
        audio.pluckNote(rootMidi, { time: now, gain: 0.65 });
        audio.pluckNote(topMidi, { time: now + 0.015, gain: 0.65 });
      } else {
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
    const isVi = state.lang === 'vi';
    state.earAnswered = true;
    state.earTotal += 1;
    const correctId = state.earTarget.correctId;
    const isCorrect = choiceId === correctId;
    if (isCorrect) {
      state.earCorrect += 1;
      state.earStreak += 1;
    } else {
      state.earStreak = 0;
    }
    recordPracticeActivity(4);

    const fb = $('ear-feedback');
    if (fb) {
      if (state.earTarget.mode === 'degrees') {
        const p = state.earTarget.targetProfile;
        const header = `${p.roman} (${state.earTarget.targetSym} · ${isVi ? p.qualityVi : p.qualityEn})`;
        const explain = `${isVi ? p.feelVi : p.feelEn} ${isVi ? p.bassStepVi : p.bassStepEn}`;
        fb.textContent = isCorrect
          ? `${isVi ? 'Chính xác!' : 'Correct!'} ${header} — ${explain}`
          : `${isVi ? 'Đáp án đúng:' : 'It was'} ${header} — ${explain}`;
      } else if (state.earTarget.mode === 'progressions') {
        const prog = state.earTarget.targetProg;
        const chordStr = state.earTarget.targetChords.join(' – ');
        const progName = isVi ? prog.labelVi : prog.labelEn;
        const tip = isVi ? prog.tipVi : prog.tipEn;
        fb.textContent = isCorrect
          ? `${isVi ? 'Chính xác!' : 'Correct!'} ${progName} (${chordStr}) — ${tip}`
          : `${isVi ? 'Đáp án đúng:' : 'It was'} ${progName} (${chordStr}) — ${tip}`;
      } else {
        const tip = isVi && state.earTarget.item.tipVi ? state.earTarget.item.tipVi : state.earTarget.item.tip;
        fb.textContent = isCorrect
          ? `${isVi ? 'Chính xác!' : 'Correct!'} ${state.earTarget.rootName} ${state.earTarget.item.label} — ${tip}`
          : `${isVi ? 'Đáp án đúng:' : 'It was'} ${state.earTarget.rootName} ${state.earTarget.item.label} — ${tip}`;
      }
      fb.className = `fc-badge ${isCorrect ? 'fc-badge-success' : 'fc-badge-error'}`;
    }

    renderEarContextBanner();
    const pad = $('ear-options-pad');
    if (pad) {
      pad.querySelectorAll('button').forEach((b) => {
        if (b.id === `ear-opt-${correctId}`) b.classList.add('fc-btn-success');
        else if (b.id === `ear-opt-${choiceId}` && !isCorrect) b.classList.add('is-selected');
      });
    }

    const stEl = $('ear-streak');
    const accEl = $('ear-accuracy');
    if (stEl) stEl.textContent = String(state.earStreak);
    if (accEl) {
      const pct = state.earTotal ? Math.round((state.earCorrect / state.earTotal) * 100) : 0;
      accEl.textContent = `${pct}% (${state.earCorrect}/${state.earTotal})`;
    }
  }

  // ---- Key & Music Theory Quiz ----
  function nextTheoryQuizQuestion(autoPlay) {
    const mode = state.tqMode || 'key';
    state.tqAnswered = false;

    if (mode === 'key') {
      const bank = [
        { chords: ['G', 'D', 'Em', 'C'], rootPc: 7, keyMode: 'major' },
        { chords: ['C', 'G', 'Am', 'F'], rootPc: 0, keyMode: 'major' },
        { chords: ['D', 'A', 'Bm', 'G'], rootPc: 2, keyMode: 'major' },
        { chords: ['A', 'E', 'F#m', 'D'], rootPc: 9, keyMode: 'major' },
        { chords: ['F', 'C', 'Dm', 'Bb'], rootPc: 5, keyMode: 'major' },
        { chords: ['Am', 'F', 'C', 'G'], rootPc: 9, keyMode: 'minor' },
        { chords: ['Em', 'C', 'G', 'D'], rootPc: 4, keyMode: 'minor' },
        { chords: ['Am', 'Dm', 'E7', 'Am'], rootPc: 9, keyMode: 'minor' },
        { chords: ['Dm', 'Gm', 'A7', 'Dm'], rootPc: 2, keyMode: 'minor' },
        { chords: ['Bm', 'G', 'D', 'A'], rootPc: 11, keyMode: 'minor' }
      ];
      const item = bank[Math.floor(Math.random() * bank.length)];
      const relPc = item.keyMode === 'major' ? (item.rootPc + 9) % 12 : (item.rootPc + 3) % 12;
      const relMode = item.keyMode === 'major' ? 'minor' : 'major';
      const domPc = (item.rootPc + 7) % 12;
      const subPc = (item.rootPc + 5) % 12;

      const makeOptId = (pc, km) => `${pc}_${km}`;
      const correctId = makeOptId(item.rootPc, item.keyMode);
      const rawOpts = [
        { id: correctId, rootPc: item.rootPc, keyMode: item.keyMode },
        { id: makeOptId(relPc, relMode), rootPc: relPc, keyMode: relMode },
        { id: makeOptId(domPc, item.keyMode), rootPc: domPc, keyMode: item.keyMode },
        { id: makeOptId(subPc, item.keyMode), rootPc: subPc, keyMode: item.keyMode }
      ];
      // Shuffle deterministically-safe
      const options = rawOpts
        .map((o) => ({ o, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .map((x) => x.o);

      state.tqTarget = {
        mode: 'key',
        chords: item.chords,
        correctId,
        correctRootPc: item.rootPc,
        correctKeyMode: item.keyMode,
        options
      };
    } else {
      const keys = [
        { rootPc: 0, keyMode: 'major' },
        { rootPc: 7, keyMode: 'major' },
        { rootPc: 2, keyMode: 'major' },
        { rootPc: 5, keyMode: 'major' },
        { rootPc: 9, keyMode: 'minor' },
        { rootPc: 4, keyMode: 'minor' }
      ];
      const k = keys[Math.floor(Math.random() * keys.length)];
      const dia = Data.getKeyDiatonicChords(k.rootPc, k.keyMode);
      const pool = k.keyMode === 'minor' ? [dia.chords[0], dia.chords[3], dia.harmonicV7, dia.chords[5]] : [dia.chords[0], dia.chords[3], dia.chords[4], dia.chords[5]];
      const picked = pool[Math.floor(Math.random() * pool.length)];

      const options = pool.map((c) => ({
        id: c.roman,
        roman: c.roman,
        fn: c.harmonicFunction
      }));

      state.tqTarget = {
        mode: 'roman',
        keyRootPc: k.rootPc,
        keyMode: k.keyMode,
        tonicChord: dia.chords[0].symbol,
        targetChord: picked.symbol,
        chords: [dia.chords[0].symbol, picked.symbol],
        correctId: picked.roman,
        options
      };
    }

    if (autoPlay) playTheoryQuizPrompt();
    renderDrillsTab();
  }

  function playTheoryQuizPrompt() {
    if (!state.tqTarget) return;
    const ctx = audio.ensureContext();
    const now = ctx ? ctx.currentTime : 0;
    const tuning = Data.TUNINGS[state.tuningId];
    state.tqTarget.chords.forEach((sym, idx) => {
      const ch = Data.resolveChordForSymbol(sym);
      const v = ch.voicings[0];
      audio.strumChord(v.frets, tuning.midi, {
        time: now + idx * 0.72,
        direction: 'down',
        gain: 0.65,
        dampPrevious: true
      });
    });
  }

  function submitTheoryQuizAnswer(optId, optLabel) {
    if (!state.tqTarget || state.tqAnswered) return;
    state.tqAnswered = true;
    state.tqTotal += 1;
    const isCorrect = optId === state.tqTarget.correctId;
    if (isCorrect) {
      state.tqCorrect += 1;
      state.tqStreak += 1;
    } else {
      state.tqStreak = 0;
    }
    recordPracticeActivity(4);

    const correctLabel =
      state.tqTarget.mode === 'key'
        ? formatKeyName(state.tqTarget.correctRootPc, state.tqTarget.correctKeyMode)
        : state.tqTarget.correctId;

    const fb = $('tq-feedback');
    if (fb) {
      fb.textContent = isCorrect
        ? `${t('tqCorrect')} ${correctLabel}`
        : `${t('tqWrong')} ${correctLabel}`;
      fb.className = `fc-badge ${isCorrect ? 'fc-badge-success' : 'fc-badge-error'}`;
    }

    const stEl = $('tq-streak');
    const accEl = $('tq-accuracy');
    if (stEl) stEl.textContent = String(state.tqStreak);
    if (accEl) {
      const pct = state.tqTotal ? Math.round((state.tqCorrect / state.tqTotal) * 100) : 0;
      accEl.textContent = `${pct}% (${state.tqCorrect}/${state.tqTotal})`;
    }
  }

  function renderTheoryQuiz() {
    if (!state.tqTarget) nextTheoryQuizQuestion(false);
    const modeSel = $('tq-mode-select');
    if (modeSel) modeSel.value = state.tqMode;

    const stEl = $('tq-streak');
    const accEl = $('tq-accuracy');
    if (stEl) stEl.textContent = String(state.tqStreak);
    if (accEl) {
      const pct = state.tqTotal ? Math.round((state.tqCorrect / state.tqTotal) * 100) : 0;
      accEl.textContent = `${pct}% (${state.tqCorrect}/${state.tqTotal})`;
    }

    const promptEl = $('tq-prompt');
    const stripEl = $('tq-visual-strip');
    const tgt = state.tqTarget;
    if (promptEl && tgt) {
      if (tgt.mode === 'key') {
        promptEl.textContent = t('tqPromptKey');
      } else {
        promptEl.textContent = t('tqPromptRoman', {
          key: formatKeyName(tgt.keyRootPc, tgt.keyMode),
          chord: tgt.targetChord
        });
      }
    }

    if (stripEl && tgt) {
      stripEl.innerHTML = '';
      tgt.chords.forEach((sym) => {
        const b = document.createElement('span');
        b.className = 'fc-badge fc-badge-primary';
        b.textContent = sym;
        stripEl.appendChild(b);
      });
    }

    const fb = $('tq-feedback');
    if (fb && !state.tqAnswered) {
      fb.textContent = state.lang === 'vi' ? 'Chọn đáp án đúng bên dưới.' : 'Select the matching answer below.';
      fb.className = 'fc-badge';
    }

    const pad = $('tq-options-pad');
    if (pad && tgt) {
      pad.innerHTML = '';
      tgt.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `tq-opt-${idx}`;
        btn.className = 'fc-btn';
        const label =
          tgt.mode === 'key'
            ? formatKeyName(opt.rootPc, opt.keyMode)
            : `${opt.roman} (${formatFunctionLabel(opt.fn)})`;
        btn.textContent = label;
        btn.addEventListener('click', () => submitTheoryQuizAnswer(opt.id, label));
        pad.appendChild(btn);
      });
    }
  }

  function renderEarContextBanner() {
    const isVi = state.lang === 'vi';
    const keyWrap = $('ear-key-wrap');
    const keySel = $('ear-key-select');
    const banner = $('ear-context-banner');
    const hintBtn = $('ear-hint-btn');
    const showHarmonic = state.earMode === 'degrees' || state.earMode === 'progressions';

    if (keyWrap) keyWrap.classList.toggle('fc-hidden', !showHarmonic);
    if (keySel) keySel.value = state.earKeyPref;
    if (hintBtn) hintBtn.classList.toggle('fc-hidden', !showHarmonic);
    if (banner) banner.classList.toggle('fc-hidden', !showHarmonic);

    if (!showHarmonic || !state.earTarget || state.earTarget.mode !== state.earMode) return;
    const target = state.earTarget;
    const titleEl = $('ear-context-title');
    const tipEl = $('ear-context-tip');
    const slotsEl = $('ear-context-slots');
    if (titleEl) {
      titleEl.textContent = `${isVi ? 'Tone chủ' : 'Tonic Key'}: ${formatKeyName(
        target.keyInfo.rootPc,
        target.keyInfo.mode,
        target.keyInfo.preferFlats
      )}`;
    }
    if (tipEl) {
      tipEl.textContent =
        state.earMode === 'degrees'
          ? `${isVi ? 'Nghe từ Chủ âm' : 'Starts from Tonic'} ${target.tonicSym} → ${isVi ? 'đoán bậc kế tiếp' : 'identify the next degree'}`
          : isVi
            ? 'Nghe đủ 4 ô nhịp rồi chọn vòng bậc La Mã tương ứng'
            : 'Hear the 4-bar chord loop and match its Roman numerals';
    }
    if (!slotsEl) return;
    slotsEl.innerHTML = '';

    const items =
      state.earMode === 'degrees'
        ? [
            { label: target.keyInfo.tonicRoman, sub: target.tonicSym, revealed: true },
            { label: state.earAnswered ? target.targetProfile.roman : '?', sub: state.earAnswered ? target.targetSym : (isVi ? 'Bậc cần tìm' : 'Mystery'), revealed: state.earAnswered }
          ]
        : target.targetProg.romans.map((rom, idx) => {
            const rev = state.earAnswered || (idx === 0 && (rom === 'I' || rom === 'i'));
            return {
              label: rev ? rom : '?',
              sub: rev ? target.targetChords[idx] : `#${idx + 1}`,
              revealed: rev
            };
          });

    items.forEach((slot, idx) => {
      if (idx > 0) {
        const arr = document.createElement('span');
        arr.className = 'fc-muted';
        arr.style.fontWeight = '700';
        arr.style.alignSelf = 'center';
        arr.textContent = '→';
        slotsEl.appendChild(arr);
      }
      const box = document.createElement('div');
      box.className = 'fc-deg-step-pill';
      box.setAttribute('data-ear-slot', String(idx));
      if (!slot.revealed) {
        box.style.borderStyle = 'dashed';
        box.style.color = 'var(--primary)';
      } else if (state.earAnswered && idx === items.length - 1) {
        box.style.borderColor = 'var(--success)';
      }
      const top = document.createElement('span');
      top.textContent = slot.label;
      const sub = document.createElement('span');
      sub.className = 'fc-muted fc-mono';
      sub.style.fontSize = '12px';
      sub.style.fontWeight = '600';
      sub.textContent = slot.sub;
      box.appendChild(top);
      box.appendChild(sub);
      slotsEl.appendChild(box);
    });
  }

  function renderDrillsTab() {
    const isVi = state.lang === 'vi';
    const mode = state.drillsSubMode;
    const fbBtn = $('drills-sub-fretboard');
    const earBtn = $('drills-sub-ear');
    const thBtn = $('drills-sub-theory');
    const fbView = $('drills-fretboard-view');
    const earView = $('drills-ear-view');
    const thView = $('drills-theory-view');

    if (fbBtn) fbBtn.classList.toggle('is-selected', mode === 'fretboard');
    if (earBtn) earBtn.classList.toggle('is-selected', mode === 'ear');
    if (thBtn) thBtn.classList.toggle('is-selected', mode === 'theory');
    if (fbView) fbView.classList.toggle('fc-hidden', mode !== 'fretboard');
    if (earView) earView.classList.toggle('fc-hidden', mode !== 'ear');
    if (thView) thView.classList.toggle('fc-hidden', mode !== 'theory');

    if (mode === 'fretboard') {
      if (!state.quizTarget) nextFretboardQuizQuestion(false);
      const scopeSel = $('quiz-scope-select');
      if (scopeSel) scopeSel.value = state.quizScope;
      const fbEl = $('quiz-feedback');
      if (fbEl && !state.quizAnswered) {
        fbEl.textContent = isVi
          ? 'Đoán tên nốt đang được đánh dấu trên cần đàn.'
          : 'Identify the highlighted note on the fretboard.';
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
    } else if (mode === 'ear') {
      if (!state.earTarget || state.earTarget.mode !== state.earMode) {
        nextEarQuestion(false);
        return;
      }
      const modeSel = $('ear-mode-select');
      const diffSel = $('ear-diff-select');
      if (modeSel) modeSel.value = state.earMode;
      if (diffSel) diffSel.value = state.earDifficulty;

      const pBtn = $('ear-play-primary-btn');
      const sBtn = $('ear-play-secondary-btn');
      if (state.earMode === 'degrees') {
        if (pBtn) pBtn.textContent = t('earPlayTonicTarget');
        if (sBtn) sBtn.textContent = t('earPlayCadenceTarget');
      } else if (state.earMode === 'progressions') {
        if (pBtn) pBtn.textContent = t('earPlayProg');
        if (sBtn) sBtn.textContent = t('earPlayProgBass');
      } else if (state.earMode === 'intervals') {
        if (pBtn) pBtn.textContent = t('earPlayMelodic');
        if (sBtn) sBtn.textContent = t('earPlayHarmonic');
      } else {
        if (pBtn) pBtn.textContent = t('earPlayStrum');
        if (sBtn) sBtn.textContent = t('earPlayArp');
      }

      renderEarContextBanner();

      const stEl = $('ear-streak');
      const accEl = $('ear-accuracy');
      if (stEl) stEl.textContent = String(state.earStreak);
      if (accEl) {
        const pct = state.earTotal ? Math.round((state.earCorrect / state.earTotal) * 100) : 0;
        accEl.textContent = `${pct}% (${state.earCorrect}/${state.earTotal})`;
      }

      const fb = $('ear-feedback');
      if (fb && !state.earAnswered) {
        if (state.earMode === 'degrees') {
          fb.textContent = isVi
            ? 'Bấm "Nghe Tone Chủ → Hợp Âm Đố", chú ý màu Sáng/Trầm và nốt Bass rồi chọn bậc.'
            : 'Click Play Tonic → Mystery Chord, feel the Bright/Dark shift and bass step, then pick the degree.';
        } else if (state.earMode === 'progressions') {
          fb.textContent = isVi
            ? 'Nghe trọn 4 hợp âm (có thể bấm Gợi Ý Nốt Bass) rồi chọn đúng vòng La Mã.'
            : 'Listen to the 4-bar chord loop (use Bass Hint if needed) and choose the Roman progression.';
        } else {
          fb.textContent = isVi
            ? 'Bấm nút Nghe bên trên rồi chọn đúng tính chất hợp âm / quãng.'
            : 'Press Play to hear the target, then choose the matching sound.';
        }
        fb.className = 'fc-badge';
      }

      const pad = $('ear-options-pad');
      if (pad) {
        pad.innerHTML = '';
        pad.classList.toggle('is-wide', state.earMode === 'progressions');

        let options = [];
        if (state.earMode === 'degrees') {
          options = state.earTarget.pool.map((p) => {
            const sym = romanToSymbolInDia(p.roman, state.earTarget.dia);
            const qTag = p.quality === 'Minor' ? (isVi ? 'Thứ' : 'min') : p.quality === 'Dom7' ? '7' : isVi ? 'Trưởng' : 'Maj';
            return { id: p.roman, label: `${p.roman} · ${sym} (${qTag})` };
          });
        } else if (state.earMode === 'progressions') {
          options = state.earTarget.options.map((prog) => ({
            id: prog.id,
            label: isVi ? prog.labelVi : prog.labelEn
          }));
        } else {
          options =
            state.earMode === 'intervals'
              ? EAR_INTERVAL_POOLS[state.earDifficulty]
              : EAR_CHORD_POOLS[state.earDifficulty];
        }

        options.forEach((item) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.id = `ear-opt-${item.id}`;
          b.className = 'fc-btn';
          if (state.earAnswered && item.id === state.earTarget.correctId) {
            b.classList.add('fc-btn-success');
          }
          b.textContent = item.label;
          b.addEventListener('click', () => submitEarAnswer(item.id));
          pad.appendChild(b);
        });
      }
    } else {
      renderTheoryQuiz();
    }
  }

  // ==================== SHARED MUSIC THEORY FORMATTERS ====================
  function formatKeyName(rootPc, mode, preferFlats) {
    if (I18n && typeof I18n.formatKeyLabel === 'function') {
      return I18n.formatKeyLabel(rootPc, mode, state.lang, preferFlats);
    }
    const n = Data.getNoteName(rootPc, preferFlats);
    return `${n} ${mode === 'minor' ? 'Minor' : 'Major'}`;
  }

  function formatFunctionLabel(fn) {
    const mapVi = {
      tonic: 'Chủ âm',
      subdominant: 'Hạ át',
      dominant: 'Át âm',
      borrowed: 'Vay mượn',
      rest: 'Nghỉ'
    };
    const mapEn = {
      tonic: 'Tonic',
      subdominant: 'Subdominant',
      dominant: 'Dominant',
      borrowed: 'Borrowed',
      rest: 'Rest'
    };
    return state.lang === 'vi' ? mapVi[fn] || fn : mapEn[fn] || fn;
  }

  function getFnBadgeClass(fn) {
    if (fn === 'tonic') return 'fc-fn-tonic';
    if (fn === 'subdominant') return 'fc-fn-subdominant';
    if (fn === 'dominant') return 'fc-fn-dominant';
    if (fn === 'borrowed') return 'fc-fn-borrowed';
    return '';
  }

  function sendSongToJam(chords, keyRootPc, keyMode, bpm) {
    const cleaned = (chords || []).filter((c) => c && c !== 'N').slice(0, 16);
    if (!cleaned.length) return;
    stopAllClocks();
    state.jamChords = cleaned.map((c) => Data.resolveChordForSymbol(c).id);
    state.jamActiveBar = 0;
    state.jamCapo = 0;
    state.jamBpm = Math.max(50, Math.min(180, Number(bpm) || 92));
    state.jamNotes = `${formatKeyName(keyRootPc, keyMode)} (${cleaned.join(' – ')})`;
    switchTab('jam');
  }

  function sendKeyToFretboard(rootPc, mode) {
    stopAllClocks();
    state.fbRoot = Number(rootPc) || 0;
    state.fbScaleId = mode === 'minor' ? 'natural_minor' : 'major';
    state.fbPosition = 1;
    state.fbOverlayIdx = 0;
    switchTab('fretboard');
  }

  // ==================== TAB 2: SONG KEY & CHORD ANALYZER ====================
  let songListener = null;
  let ytListener = null;
  if (Analyzer && typeof Analyzer.LiveSongListener === 'function') {
    songListener = new Analyzer.LiveSongListener({
      onStatus(status, message) {
        state.analyzerMicActive = status === 'listening';
        state.analyzerMicStatus = message;
        renderAnalyzerMic();
      },
      onUpdate(data) {
        state.analyzerMicData = data;
        renderAnalyzerMic();
      }
    });

    ytListener = new Analyzer.LiveSongListener({
      onStatus(status, message) {
        state.ytCaptureActive = status === 'listening';
        if (status === 'no_audio_track') {
          state.ytStatusText = t('anYtNoAudioTrack');
        } else if (status === 'listening') {
          state.ytStatusText = t('anYtCapturing');
        } else if (status === 'unavailable' || (status === 'idle' && message)) {
          if (status === 'unavailable') state.ytStatusText = message;
        }
        renderAnalyzerYoutubeMetrics();
      },
      onUpdate(data) {
        state.ytLiveData = data;
        renderAnalyzerYoutubeMetrics();
      }
    });
  }

  function renderAnalyzerYoutubeMetrics() {
    const statusEl = $('an-yt-status');
    if (statusEl) {
      statusEl.textContent = state.ytStatusText || t('anYtStatusIdle');
    }

    const srvInp = $('an-server-url');
    if (srvInp && document.activeElement !== srvInp && srvInp.value !== state.companionServerUrl) {
      srvInp.value = state.companionServerUrl;
    }
    const srvStatusEl = $('an-server-status');
    if (srvStatusEl && state.companionServerStatus) {
      srvStatusEl.textContent = state.companionServerStatus;
    }

    const capBtn = $('an-yt-capture-btn');
    if (capBtn) {
      const capTab = state.ytCaptureActive && state.ytCaptureSource === 'tab';
      capBtn.textContent = capTab ? t('anYtCaptureStop') : t('anYtCaptureStart');
      capBtn.classList.toggle('fc-btn-primary', !capTab);
      capBtn.classList.toggle('fc-badge-error', capTab);
    }

    const micBtn = $('an-yt-mic-btn');
    if (micBtn) {
      const capMic = state.ytCaptureActive && state.ytCaptureSource === 'mic';
      micBtn.textContent = capMic ? t('anYtMicStopBtn') : t('anYtMicBtn');
      micBtn.classList.toggle('is-selected', capMic);
    }

    const d = state.ytLiveData;
    const recSec = d && d.recordedSec ? d.recordedSec : ytListener ? ytListener.recordedSec : 0;
    const finBtn = $('an-yt-finalize-btn');
    if (finBtn) {
      finBtn.classList.toggle('fc-hidden', recSec < 1);
      finBtn.textContent = t('anYtFinalizeBtn', { sec: Math.floor(recSec) });
    }
    const recBadge = $('an-yt-rec-badge');
    if (recBadge) {
      recBadge.classList.toggle('fc-hidden', recSec < 0.2);
      recBadge.textContent = t('anYtRecordedBadge', { sec: recSec.toFixed(1) });
    }

    const keyEl = $('an-yt-key-val');
    const relEl = $('an-yt-rel-val');
    const capoEl = $('an-yt-capo-val');
    const candHost = $('an-yt-candidates');
    const currSymEl = $('an-yt-curr-sym');
    const currDiagEl = $('an-yt-curr-diag');
    const chromaHost = $('an-yt-chroma-host');
    const histHost = $('an-yt-history');

    const chord = d && d.currentChord ? d.currentChord : null;
    const chObj = chord ? Data.resolveChordForSymbol(chord.symbol) : null;
    const hlPcs = chObj ? new Set(chObj.intervals.map((iv) => (chObj.root + iv) % 12)) : new Set();

    if (chromaHost) {
      chromaHost.innerHTML = SVG.renderChromagramSVG(d ? d.chroma : null, d ? d.bassChroma : null, hlPcs);
    }
    if (currSymEl) currSymEl.textContent = chord ? chord.symbol : '—';
    if (currDiagEl) {
      if (chObj) {
        currDiagEl.innerHTML = SVG.renderChordDiagramSVG(chObj.voicings[0], {
          leftHanded: state.leftHanded,
          compact: true,
          stringLabels: Data.TUNINGS[state.tuningId].labels
        });
      } else {
        currDiagEl.innerHTML = '';
      }
    }

    const keyInfo = d && d.keyInfo && d.keyInfo.key ? d.keyInfo : null;
    if (keyEl) {
      keyEl.textContent = keyInfo
        ? formatKeyName(keyInfo.key.rootPc, keyInfo.key.mode, keyInfo.key.preferFlats)
        : '—';
    }
    if (relEl) {
      relEl.textContent =
        keyInfo && keyInfo.relativeKey
          ? formatKeyName(keyInfo.relativeKey.rootPc, keyInfo.relativeKey.mode, keyInfo.relativeKey.preferFlats)
          : '—';
    }
    if (capoEl) {
      const bestCapo = d && d.capoSuggestions && d.capoSuggestions[0];
      capoEl.textContent = bestCapo
        ? bestCapo.capo === 0
          ? `Capo 0 (${bestCapo.shapeKeySymbol})`
          : `Capo ${bestCapo.capo} → ${bestCapo.shapeKeySymbol}`
        : '—';
    }
    if (candHost) {
      candHost.innerHTML = '';
      if (keyInfo && keyInfo.candidates) {
        keyInfo.candidates.forEach((c, idx) => {
          const sp = document.createElement('span');
          sp.className = `fc-badge${idx === 0 ? ' fc-badge-primary' : ''}`;
          sp.textContent = `${formatKeyName(c.rootPc, c.mode, c.preferFlats)} · ${Math.round(c.confidence * 100)}%`;
          candHost.appendChild(sp);
        });
      }
    }
    if (histHost) {
      histHost.innerHTML = '';
      const hist = (d && d.chordHistory) || [];
      hist.forEach((h) => {
        const b = document.createElement('span');
        b.className = 'fc-badge';
        b.textContent = h.symbol;
        histHost.appendChild(b);
      });
    }
  }

  function renderAnalyzerYoutube() {
    const inp = $('an-yt-url');
    if (inp && document.activeElement !== inp && inp.value !== state.ytUrlInput) {
      inp.value = state.ytUrlInput;
    }

    const ws = $('an-yt-workspace');
    if (ws) ws.classList.toggle('fc-hidden', !state.ytVideoId);

    const titleEl = $('an-yt-title');
    if (titleEl) titleEl.textContent = state.ytTitle || (state.ytVideoId ? `YouTube Video (${state.ytVideoId})` : '');
    const authEl = $('an-yt-author');
    if (authEl) authEl.textContent = state.ytAuthor || '';

    const embedHost = $('an-yt-embed-host');
    if (embedHost) {
      if (!state.ytVideoId) {
        embedHost.innerHTML = '';
        embedHost.dataset.videoId = '';
      } else if (embedHost.dataset.videoId !== state.ytVideoId) {
        embedHost.innerHTML = '';
        const iframe = document.createElement('iframe');
        iframe.src = state.ytEmbedUrl;
        iframe.title = state.ytTitle || 'YouTube player';
        iframe.setAttribute(
          'allow',
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
        );
        iframe.allowFullscreen = true;
        embedHost.appendChild(iframe);
        embedHost.dataset.videoId = state.ytVideoId;
      }
    }

    renderAnalyzerYoutubeMetrics();
  }

  async function loadYouTubeUrl() {
    if (!Analyzer) return;
    const raw = ($('an-yt-url') ? $('an-yt-url').value : state.ytUrlInput) || '';
    state.ytUrlInput = raw.trim();
    const parsed = Analyzer.parseYouTubeUrl(state.ytUrlInput);
    if (!parsed.ok) {
      if (state.ytCaptureActive && ytListener) ytListener.stop();
      state.ytVideoId = '';
      state.ytEmbedUrl = '';
      state.ytTitle = '';
      state.ytAuthor = '';
      state.ytStatusText = t('anYtStatusInvalid');
      renderAnalyzerYoutube();
      return;
    }

    if (state.ytVideoId !== parsed.videoId) {
      if (state.ytCaptureActive && ytListener) ytListener.stop();
      if (ytListener) ytListener.resetHistory();
      state.ytLiveData = null;
    }

    const vid = parsed.videoId;
    state.ytVideoId = vid;
    state.ytEmbedUrl = parsed.embedUrl;
    state.ytTitle = `YouTube Video (${vid})`;
    state.ytAuthor = parsed.watchUrl;
    state.ytStatusText = t('anYtStatusLoaded', { title: state.ytTitle });
    renderAnalyzerYoutube();

    // Best-effort CORS metadata lookup (explicit user action only; never runs on initial load)
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
      const resp = await fetch(
        `https://noembed.com/embed?url=${encodeURIComponent(parsed.watchUrl)}`,
        ctrl ? { signal: ctrl.signal } : undefined
      );
      if (timer) clearTimeout(timer);
      if (resp && resp.ok) {
        const meta = await resp.json();
        if (state.ytVideoId === vid && meta && meta.title) {
          state.ytTitle = meta.title;
          state.ytAuthor = meta.author_name || parsed.watchUrl;
          state.ytStatusText = t('anYtStatusLoaded', { title: meta.title });
          const titleEl = $('an-yt-title');
          if (titleEl) titleEl.textContent = state.ytTitle;
          const authEl = $('an-yt-author');
          if (authEl) authEl.textContent = state.ytAuthor;
          const stEl = $('an-yt-status');
          if (stEl) stEl.textContent = state.ytStatusText;
        }
      }
    } catch (_) {
      // Keep fallback ID title gracefully
    }
  }

  async function toggleYouTubeCapture(sourceKind) {
    if (!ytListener) return;
    if (state.ytCaptureActive && state.ytCaptureSource === sourceKind) {
      ytListener.stop();
      state.ytCaptureActive = false;
      state.ytCaptureSource = '';
      renderAnalyzerYoutubeMetrics();
      return;
    }
    if (state.analyzerMicActive && songListener) songListener.stop();
    if (state.ytCaptureActive) ytListener.stop();
    if (!state.ytLiveData) ytListener.resetHistory();

    state.ytCaptureSource = sourceKind;
    const started =
      sourceKind === 'tab' ? await ytListener.startTabAudio() : await ytListener.start();
    if (!started) {
      state.ytCaptureActive = false;
      state.ytCaptureSource = '';
      renderAnalyzerYoutubeMetrics();
    }
  }

  async function finalizeYouTubeCapture() {
    if (!Analyzer || !ytListener) return;
    const rec = ytListener.getRecordedAudio();
    if (!rec || rec.durationSec < 1.0) {
      state.ytStatusText = t('anYtNeedAudio');
      renderAnalyzerYoutubeMetrics();
      return;
    }
    ytListener.stop();
    state.ytCaptureActive = false;
    state.ytCaptureSource = '';

    pauseAnalyzerPlayback();
    state.analyzerActiveDemoId = '';
    state.analyzerFileName = state.ytTitle || `YouTube (${state.ytVideoId})`;
    state.analyzerAudioBuffer = createAudioBufferFromMono(rec.samples, rec.sampleRate);
    state.analyzerAudioRes = await runAnalyzerOnChannelsAsync([rec.samples], rec.sampleRate);
    state.analyzerOffsetSec = 0;
    state.analyzerCapo = 0;
    state.analyzerLoopA = null;
    state.analyzerLoopB = null;
    state.analyzerStatusText = t('anStatusDone', {
      file: state.analyzerFileName,
      dur: state.analyzerAudioRes.durationSec.toFixed(1),
      count: state.analyzerAudioRes.segments.length
    });
    state.ytStatusText = state.analyzerStatusText;
    state.analyzerSubMode = 'audio';
    recordPracticeActivity(5);
    renderAnalyzerTab();
  }

  function normalizeCompanionBaseUrl() {
    const raw = ($('an-server-url') ? $('an-server-url').value : state.companionServerUrl) || 'http://127.0.0.1:8787';
    const clean = raw.trim().replace(/\/+$/, '');
    state.companionServerUrl = clean || 'http://127.0.0.1:8787';
    persistState();
    return state.companionServerUrl;
  }

  async function pingCompanionServer() {
    const base = normalizeCompanionBaseUrl();
    state.companionServerStatus = state.lang === 'vi' ? 'Đang kiểm tra...' : 'Checking...';
    renderAnalyzerYoutubeMetrics();
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      const resp = await fetch(`${base}/api/health`, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      const data = await resp.json();
      if (resp.ok && data && data.ok) {
        state.companionServerStatus = `OK · yt-dlp: ${data.ytdlp ? 'yes' : 'no'} · ffmpeg: ${data.ffmpeg ? 'yes' : 'no'}`;
      } else {
        state.companionServerStatus = `HTTP ${resp.status}`;
      }
    } catch (_) {
      state.companionServerStatus =
        state.lang === 'vi' ? 'Chưa chạy (khởi động tools/companion_server.py)' : 'Offline (start tools/companion_server.py)';
    }
    renderAnalyzerYoutubeMetrics();
  }

  async function analyzeYouTubeViaCompanion() {
    if (!Analyzer) return;
    const raw = ($('an-yt-url') ? $('an-yt-url').value : state.ytUrlInput) || state.ytVideoId;
    const parsed = Analyzer.parseYouTubeUrl(raw);
    if (!parsed.ok) {
      state.ytStatusText = t('anYtStatusInvalid');
      renderAnalyzerYoutubeMetrics();
      return;
    }

    const base = normalizeCompanionBaseUrl();
    state.ytStatusText =
      state.lang === 'vi'
        ? 'Đang gửi link tới Companion Server để tải & giải mã audio...'
        : 'Extracting audio via Companion Server...';
    renderAnalyzerYoutubeMetrics();

    try {
      const resp = await fetch(`${base}/api/youtube/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.watchUrl })
      });
      if (!resp.ok) {
        let errMsg = `HTTP ${resp.status}`;
        try {
          const errJson = await resp.json();
          if (errJson && errJson.message) errMsg = errJson.message;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const rawTitleHeader = resp.headers.get('X-Video-Title');
      const resolvedTitle = rawTitleHeader
        ? decodeURIComponent(rawTitleHeader)
        : state.ytTitle || `YouTube (${parsed.videoId})`;

      const arrBuf = await resp.arrayBuffer();
      let ctx = audio.ensureContext();
      if (!ctx && typeof window !== 'undefined') {
        const OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OffCtx) ctx = new OffCtx(1, 44100, 44100);
      }
      if (!ctx || typeof ctx.decodeAudioData !== 'function') {
        throw new Error('AudioContext unavailable');
      }
      const decoded = await new Promise((resolve, reject) => {
        const p = ctx.decodeAudioData(arrBuf.slice(0), resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });

      const channels = [];
      for (let c = 0; c < decoded.numberOfChannels; c += 1) {
        channels.push(decoded.getChannelData(c));
      }

      pauseAnalyzerPlayback();
      state.ytVideoId = parsed.videoId;
      state.ytTitle = resolvedTitle;
      state.analyzerActiveDemoId = '';
      state.analyzerFileName = resolvedTitle;
      state.analyzerAudioBuffer = decoded;
      state.analyzerAudioRes = await runAnalyzerOnChannelsAsync(channels, decoded.sampleRate);
      state.analyzerOffsetSec = 0;
      state.analyzerCapo = 0;
      state.analyzerLoopA = null;
      state.analyzerLoopB = null;
      state.analyzerStatusText = t('anStatusDone', {
        file: resolvedTitle,
        dur: state.analyzerAudioRes.durationSec.toFixed(1),
        count: state.analyzerAudioRes.segments.length
      });
      state.ytStatusText = state.analyzerStatusText;
      state.companionServerStatus = `OK (${resolvedTitle})`;
      state.analyzerSubMode = 'audio';
      recordPracticeActivity(5);
      renderAnalyzerTab();
    } catch (err) {
      state.ytStatusText =
        state.lang === 'vi'
          ? `Companion Server lỗi: ${err.message || 'Không kết nối được server.'} Bạn vẫn có thể dùng nút "Bắt Âm Thanh Tab YouTube" trực tiếp trên trình duyệt!`
          : `Companion Server error: ${err.message || 'Unreachable.'} You can still analyze directly in browser with "Capture Tab Audio"!`;
      renderAnalyzerYoutubeMetrics();
    }
  }

  function getAnalyzerPlaybackTime() {
    if (!state.analyzerIsPlaying || !audio.ctx) {
      return state.analyzerOffsetSec;
    }
    const elapsed = audio.ctx.currentTime - state.analyzerPlayStartCtxSec;
    return state.analyzerOffsetSec + Math.max(0, elapsed) * (state.analyzerPlaybackRate || 1);
  }

  function pauseAnalyzerPlayback() {
    if (state.analyzerRafId !== null) {
      cancelAnimationFrame(state.analyzerRafId);
      state.analyzerRafId = null;
    }
    if (state.analyzerIsPlaying) {
      state.analyzerOffsetSec = getAnalyzerPlaybackTime();
    }
    state.analyzerIsPlaying = false;
    if (state.analyzerSourceNode) {
      try {
        state.analyzerSourceNode.onended = null;
        state.analyzerSourceNode.stop();
        state.analyzerSourceNode.disconnect();
      } catch (_) {}
      state.analyzerSourceNode = null;
    }
    updateAnalyzerTransportUI();
  }

  function startAnalyzerPlayback() {
    if (!state.analyzerAudioBuffer) return;
    const ctx = audio.ensureContext();
    if (!ctx) return;
    if (state.activeClockMode) stopAllClocks();
    if (state.analyzerIsPlaying) {
      pauseAnalyzerPlayback();
      return;
    }
    const dur = state.analyzerAudioBuffer.duration;
    if (state.analyzerOffsetSec >= dur - 0.05) {
      state.analyzerOffsetSec = 0;
    }

    const src = ctx.createBufferSource();
    src.buffer = state.analyzerAudioBuffer;
    if (src.playbackRate) {
      src.playbackRate.value = state.analyzerPlaybackRate || 1;
    }
    src.connect(audio.masterGain);
    const offset = Math.max(0, Math.min(dur - 0.02, state.analyzerOffsetSec));
    state.analyzerPlayStartCtxSec = ctx.currentTime;
    state.analyzerSourceNode = src;
    state.analyzerIsPlaying = true;

    src.onended = () => {
      if (state.analyzerSourceNode === src) {
        state.analyzerIsPlaying = false;
        state.analyzerOffsetSec = 0;
        state.analyzerSourceNode = null;
        if (state.analyzerRafId !== null) {
          cancelAnimationFrame(state.analyzerRafId);
          state.analyzerRafId = null;
        }
        renderAnalyzerLiveVisuals();
        updateAnalyzerTransportUI();
      }
    };
    src.start(0, offset);
    updateAnalyzerTransportUI();

    const tick = () => {
      if (!state.analyzerIsPlaying) return;
      const curPos = getAnalyzerPlaybackTime();
      if (
        state.analyzerLoopA !== null &&
        state.analyzerLoopB !== null &&
        state.analyzerLoopB > state.analyzerLoopA + 0.3 &&
        curPos >= state.analyzerLoopB
      ) {
        seekAnalyzerTo(state.analyzerLoopA);
        return;
      }
      renderAnalyzerLiveVisuals();
      updateAnalyzerTransportUI();
      state.analyzerRafId = requestAnimationFrame(tick);
    };
    state.analyzerRafId = requestAnimationFrame(tick);
  }

  function seekAnalyzerTo(sec) {
    if (!state.analyzerAudioBuffer) return;
    const dur = state.analyzerAudioBuffer.duration;
    const wasPlaying = state.analyzerIsPlaying;
    if (wasPlaying) pauseAnalyzerPlayback();
    state.analyzerOffsetSec = Math.max(0, Math.min(dur - 0.05, sec));
    renderAnalyzerLiveVisuals();
    updateAnalyzerTransportUI();
    if (wasPlaying) startAnalyzerPlayback();
  }

  function updateAnalyzerTransportUI() {
    const playBtn = $('an-play-btn');
    if (playBtn) {
      playBtn.textContent = state.analyzerIsPlaying ? t('anPauseTrack') : t('anPlayTrack');
      playBtn.classList.toggle('fc-btn-primary', !state.analyzerIsPlaying);
    }
    const speedSel = $('an-speed-select');
    if (speedSel) speedSel.value = String(state.analyzerPlaybackRate || 1);

    const loopA = state.analyzerLoopA;
    const loopB = state.analyzerLoopB;
    const hasLoop = loopA !== null || loopB !== null;
    const clearBtn = $('an-loop-clear-btn');
    if (clearBtn) clearBtn.classList.toggle('fc-hidden', !hasLoop);
    const badgeEl = $('an-loop-badge');
    if (badgeEl) {
      badgeEl.classList.toggle('fc-hidden', !hasLoop);
      if (loopA !== null && loopB !== null) {
        badgeEl.textContent = `A–B: ${formatClock(loopA)}–${formatClock(loopB)}`;
      } else if (loopA !== null) {
        badgeEl.textContent = `A: ${formatClock(loopA)}`;
      } else if (loopB !== null) {
        badgeEl.textContent = `B: ${formatClock(loopB)}`;
      }
    }

    const timeEl = $('an-time-display');
    const dur = state.analyzerAudioRes ? state.analyzerAudioRes.durationSec : 0;
    const cur = Math.min(dur, getAnalyzerPlaybackTime());
    if (timeEl) {
      timeEl.textContent = `${formatClock(cur)} / ${formatClock(dur)}`;
    }
  }

  function createAudioBufferFromMono(samples, sampleRate) {
    const ctx = audio.ensureContext();
    if (ctx) {
      const buf = ctx.createBuffer(1, samples.length, sampleRate);
      buf.copyToChannel(samples, 0);
      return buf;
    }
    return {
      duration: samples.length / sampleRate,
      sampleRate,
      numberOfChannels: 1,
      getChannelData: () => samples
    };
  }

  let analyzerWorker = null;
  let analyzerWorkerFailed = false;
  let analyzerWorkerSeq = 0;
  const analyzerWorkerPending = new Map();
  let mainThreadOnnxEngine = null;

  function getAnalyzerWorker() {
    if (analyzerWorkerFailed || typeof Worker === 'undefined') return null;
    if (analyzerWorker) return analyzerWorker;
    try {
      const w = new Worker('./js/analyzer-worker.js');
      w.onmessage = (ev) => {
        const msg = ev.data || {};
        const pending = analyzerWorkerPending.get(msg.id);
        if (!pending) return;
        analyzerWorkerPending.delete(msg.id);
        if (msg.ok) pending.resolve(msg);
        else pending.reject(new Error(msg.error || 'Worker analysis error'));
      };
      w.onerror = () => {
        analyzerWorkerFailed = true;
        analyzerWorker = null;
        analyzerWorkerPending.forEach((p) => p.reject(new Error('Analyzer worker failed')));
        analyzerWorkerPending.clear();
      };
      analyzerWorker = w;
      return w;
    } catch (_) {
      analyzerWorkerFailed = true;
      return null;
    }
  }

  function postToAnalyzerWorker(payload, transferables) {
    const w = getAnalyzerWorker();
    if (!w) return Promise.reject(new Error('Worker unavailable'));
    return new Promise((resolve, reject) => {
      const id = ++analyzerWorkerSeq;
      analyzerWorkerPending.set(id, { resolve, reject });
      w.postMessage(Object.assign({ id }, payload), transferables || []);
    });
  }

  function updateOnnxStatusUI() {
    const statusEl = $('an-onnx-status');
    const disableBtn = $('an-onnx-disable-btn');
    const toggleBtn = $('an-ai-toggle-btn');
    if (statusEl) statusEl.textContent = state.analyzerOnnxStatus;
    if (disableBtn) disableBtn.classList.toggle('fc-hidden', !state.analyzerOnnxLoaded);
    if (toggleBtn) toggleBtn.classList.toggle('is-selected', Boolean(state.analyzerOnnxLoaded && state.analyzerUseOnnx));
  }

  async function loadAnalyzerOnnxModel(source, label) {
    const isVi = state.lang === 'vi';
    const resolvedSource =
      typeof source === 'string' && typeof window !== 'undefined'
        ? new URL(source, window.location.href).href
        : source;
    state.analyzerOnnxStatus = isVi
      ? `Đang nạp model ONNX (${label || 'model.onnx'})...`
      : `Loading ONNX model (${label || 'model.onnx'})...`;
    updateOnnxStatusUI();

    try {
      let info = null;
      const w = getAnalyzerWorker();
      if (w) {
        const transfer = resolvedSource instanceof ArrayBuffer ? [resolvedSource] : [];
        const resp = await postToAnalyzerWorker({ type: 'load_onnx', source: resolvedSource, label }, transfer);
        info = resp.info;
      } else if (window.FretCraftOnnxEngine) {
        if (!mainThreadOnnxEngine) {
          mainThreadOnnxEngine = new window.FretCraftOnnxEngine.OnnxChordEngine();
        }
        info = await mainThreadOnnxEngine.loadModel(resolvedSource, label);
      } else {
        throw new Error('ONNX engine script not loaded');
      }

      state.analyzerOnnxLoaded = true;
      state.analyzerUseOnnx = true;
      state.analyzerOnnxProvider = (info && info.provider) || 'wasm';
      state.analyzerOnnxLabel = (info && info.modelLabel) || label || 'model.onnx';
      state.analyzerOnnxStatus = isVi
        ? `AI ONNX sẵn sàng (${state.analyzerOnnxProvider.toUpperCase()}) · ${state.analyzerOnnxLabel}`
        : `ONNX AI Ready (${state.analyzerOnnxProvider.toUpperCase()}) · ${state.analyzerOnnxLabel}`;
      updateOnnxStatusUI();
      if (state.analyzerRawChannels) {
        await reanalyzeCurrentAudio();
      }
    } catch (err) {
      state.analyzerOnnxLoaded = false;
      state.analyzerUseOnnx = false;
      state.analyzerOnnxStatus = isVi
        ? `Lỗi nạp ONNX: ${err.message || err} (đang dùng CQT-DSP)`
        : `ONNX load error: ${err.message || err} (using CQT-DSP)`;
      updateOnnxStatusUI();
    }
  }

  async function unloadAnalyzerOnnxModel() {
    try {
      if (analyzerWorker) {
        await postToAnalyzerWorker({ type: 'unload_onnx' });
      }
    } catch (_) {}
    if (mainThreadOnnxEngine) mainThreadOnnxEngine.unload();
    state.analyzerOnnxLoaded = false;
    state.analyzerUseOnnx = false;
    state.analyzerOnnxProvider = '';
    state.analyzerOnnxLabel = '';
    state.analyzerOnnxStatus = 'Engine: CQT-DSP (Default)';
    updateOnnxStatusUI();
    if (state.analyzerRawChannels) {
      await reanalyzeCurrentAudio();
    }
  }

  function buildAnalyzerOptions() {
    return {
      sensitivity: state.analyzerSensitivity,
      vocalReduce: state.analyzerVocalReduce,
      vocabulary: state.analyzerVocabulary,
      beatSync: state.analyzerBeatSync,
      detectSlashChords: state.analyzerVocabulary === 'extended',
      useOnnx: state.analyzerUseOnnx && state.analyzerOnnxLoaded
    };
  }

  function runAnalyzerOnChannels(channels, sampleRate) {
    state.analyzerRawChannels = channels;
    state.analyzerRawSampleRate = sampleRate || 22050;
    return Analyzer.analyzeAudioSamples(channels, state.analyzerRawSampleRate, buildAnalyzerOptions());
  }

  async function runAnalyzerOnChannelsAsync(channels, sampleRate) {
    state.analyzerRawChannels = channels;
    state.analyzerRawSampleRate = sampleRate || 22050;
    const opts = buildAnalyzerOptions();

    const w = getAnalyzerWorker();
    if (w) {
      try {
        // Clone channel arrays before sending to worker so main-thread AudioBuffer stays intact
        const copies = channels.map((ch) => new Float32Array(ch));
        const transfers = copies.map((c) => c.buffer);
        const resp = await postToAnalyzerWorker(
          { type: 'analyze', channels: copies, sampleRate: state.analyzerRawSampleRate, options: opts },
          transfers
        );
        if (resp && resp.result) return resp.result;
      } catch (_) {
        // Fall through to main-thread execution gracefully
      }
    }

    if (opts.useOnnx && mainThreadOnnxEngine && mainThreadOnnxEngine.isLoaded) {
      try {
        const feat = Analyzer.extractCQTFeatures(channels, state.analyzerRawSampleRate, opts);
        const templates = Analyzer.getTemplatesForVocabulary(opts.vocabulary);
        const extScores = await mainThreadOnnxEngine.scoreCQTFrames(feat.btcCqtLogFrames || feat.cqtLogFrames, templates);
        return Analyzer.analyzeAudioSamples(
          channels,
          state.analyzerRawSampleRate,
          Object.assign({}, opts, {
            precomputedFeatures: feat,
            externalFrameScores: extScores,
            engineName: `onnx-${mainThreadOnnxEngine.provider}`
          })
        );
      } catch (_) {
        // Fallback to CQT-DSP
      }
    }

    return Analyzer.analyzeAudioSamples(channels, state.analyzerRawSampleRate, opts);
  }

  async function reanalyzeCurrentAudio() {
    if (!Analyzer || !state.analyzerRawChannels) return;
    const statusEl = $('analyzer-audio-status');
    if (statusEl) {
      statusEl.textContent = state.lang === 'vi' ? 'Đang phân tích CQT / Hợp âm...' : 'Analyzing CQT & chords...';
    }
    state.analyzerAudioRes = await runAnalyzerOnChannelsAsync(state.analyzerRawChannels, state.analyzerRawSampleRate);
    state.analyzerStatusText = t('anStatusDone', {
      file: state.analyzerFileName || 'Audio',
      dur: state.analyzerAudioRes.durationSec.toFixed(1),
      count: state.analyzerAudioRes.segments.length
    });
    if (statusEl) statusEl.textContent = state.analyzerStatusText;
    renderAnalyzerAudioResults();
  }

  async function runDemoTrack(demoId) {
    if (!Analyzer) return;
    const demo = Analyzer.DEMO_SONGS.find((d) => d.id === demoId) || Analyzer.DEMO_SONGS[0];
    pauseAnalyzerPlayback();
    state.analyzerActiveDemoId = demo.id;
    state.analyzerFileName = state.lang === 'vi' ? demo.titleVi : demo.titleEn;

    const synth = Analyzer.synthesizeDemoAudio(demo.chords, demo.bpm, 22050);
    state.analyzerAudioBuffer = createAudioBufferFromMono(synth.samples, synth.sampleRate);
    state.analyzerAudioRes = await runAnalyzerOnChannelsAsync([synth.samples], synth.sampleRate);
    state.analyzerOffsetSec = 0;
    state.analyzerCapo = 0;
    state.analyzerLoopA = null;
    state.analyzerLoopB = null;
    state.analyzerStatusText = t('anStatusDone', {
      file: state.analyzerFileName,
      dur: state.analyzerAudioRes.durationSec.toFixed(1),
      count: state.analyzerAudioRes.segments.length
    });
    recordPracticeActivity(5);
    renderAnalyzerTab();
  }

  async function handleAudioFileUpload(file) {
    if (!file || !Analyzer) return;
    pauseAnalyzerPlayback();
    state.analyzerActiveDemoId = '';
    state.analyzerFileName = file.name;
    const statusEl = $('analyzer-audio-status');
    if (statusEl) {
      statusEl.textContent = t('anStatusDecoding');
      statusEl.className = 'fc-surface-inset';
    }

    try {
      const arrBuf = await file.arrayBuffer();
      let ctx = audio.ensureContext();
      if (!ctx && typeof window !== 'undefined') {
        const OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OffCtx) ctx = new OffCtx(1, 44100, 44100);
      }
      if (!ctx || typeof ctx.decodeAudioData !== 'function') {
        throw new Error('AudioContext unavailable');
      }

      const decoded = await new Promise((resolve, reject) => {
        const res = ctx.decodeAudioData(arrBuf.slice(0), resolve, reject);
        if (res && typeof res.then === 'function') res.then(resolve, reject);
      });

      const channels = [];
      for (let c = 0; c < decoded.numberOfChannels; c += 1) {
        channels.push(decoded.getChannelData(c));
      }

      state.analyzerAudioBuffer = decoded;
      state.analyzerAudioRes = await runAnalyzerOnChannelsAsync(channels, decoded.sampleRate);
      state.analyzerOffsetSec = 0;
      state.analyzerCapo = 0;
      state.analyzerLoopA = null;
      state.analyzerLoopB = null;
      state.analyzerStatusText = t('anStatusDone', {
        file: file.name,
        dur: state.analyzerAudioRes.durationSec.toFixed(1),
        count: state.analyzerAudioRes.segments.length
      });
      recordPracticeActivity(5);
      renderAnalyzerTab();
    } catch (_) {
      state.analyzerStatusText = t('anStatusErr');
      if (statusEl) {
        statusEl.textContent = state.analyzerStatusText;
        statusEl.className = 'fc-surface-inset fc-badge-error';
      }
    }
  }

  function exportAnalyzerToChordSheet() {
    const res = state.analyzerAudioRes;
    if (!res || !Analyzer) return;
    const capo = Number(state.analyzerCapo) || 0;
    const segs = (res.segments || []).filter((s) => s.symbol !== 'N');
    const chords = segs.map((s) =>
      capo > 0 ? Analyzer.transposeSingleChord(s.symbol, 12 - capo, res.key.preferFlats) : s.symbol
    );
    const lines = [];
    lines.push(`Tone gốc: ${res.key.symbol}${capo > 0 ? ` | Capo: ${capo}` : ''} | Tempo: ${res.bpm} BPM`);
    lines.push('[Progression]');
    for (let i = 0; i < chords.length; i += 4) {
      lines.push(chords.slice(i, i + 4).map((c) => `[${c}]`).join('   '));
    }

    state.analyzerTextInput = lines.join('\n');
    state.songTitleInput = state.analyzerFileName || `Detected (${res.key.symbol})`;
    state.analyzerTextTranspose = 0;
    state.txtSelectedChord = '';
    state.hacStatus =
      state.lang === 'vi'
        ? 'Đã xuất hợp âm phát hiện sang Sổ Hợp Âm — bạn có thể lưu bài hoặc ghép lời.'
        : 'Exported detected chords to Chord Sheet — ready to save or add lyrics.';
    analyzeCurrentChordText();
    state.analyzerSubMode = 'text';
    renderAnalyzerTab();
  }

  function buildAnalyzerBeatCells(res) {
    if (!res || !res.durationSec) return [];
    const dur = res.durationSec;
    const segs = res.segments || [];
    const bpm = Math.max(50, Math.min(200, res.bpm || 90));
    const fallbackBeatDur = 60 / bpm;

    let marks = [];
    if (Array.isArray(res.beatsSec) && res.beatsSec.length >= 4) {
      marks = res.beatsSec.filter((t) => t >= 0 && t < dur);
      if (marks.length === 0 || marks[0] > fallbackBeatDur * 0.65) {
        marks.unshift(0);
      }
    } else {
      for (let t = 0; t < dur - 0.05; t += fallbackBeatDur) {
        marks.push(t);
      }
    }
    if (marks.length === 0) marks = [0];

    const cells = [];
    for (let i = 0; i < marks.length; i += 1) {
      const startSec = marks[i];
      const endSec = i + 1 < marks.length ? marks[i + 1] : dur;
      if (endSec <= startSec + 0.02) continue;
      const mid = 0.5 * (startSec + endSec);
      const seg = segs.find((s) => mid >= s.startSec && mid < s.endSec) || segs[segs.length - 1] || null;
      const symbol = seg ? seg.symbol : 'N';
      const prevSym = cells.length > 0 ? cells[cells.length - 1].symbol : null;
      cells.push({
        beatIdx: cells.length,
        barIdx: Math.floor(cells.length / 4),
        beatInBar: cells.length % 4,
        startSec,
        endSec,
        symbol,
        roman: seg ? seg.roman : '—',
        inKey: seg ? seg.inKey : true,
        isChordStart: cells.length === 0 || symbol !== prevSym
      });
    }
    return cells;
  }

  function renderAnalyzerLiveVisuals() {
    const res = state.analyzerAudioRes;
    if (!res) return;
    const curTime = Math.min(res.durationSec, getAnalyzerPlaybackTime());
    const capo = Number(state.analyzerCapo) || 0;
    const trLabel = (sym) => {
      if (!sym || sym === 'N' || capo === 0) return sym;
      return Analyzer.transposeSingleChord(sym, 12 - capo, res.key.preferFlats);
    };

    const segs = res.segments;
    let activeIdx = segs.findIndex((s) => curTime >= s.startSec && curTime < s.endSec);
    if (activeIdx < 0) activeIdx = segs.length > 0 ? 0 : -1;
    const currSeg = activeIdx >= 0 ? segs[activeIdx] : null;
    const nextSeg = activeIdx >= 0 && activeIdx + 1 < segs.length ? segs[activeIdx + 1] : null;

    // Waveform SVG
    const waveHost = $('an-waveform-host');
    if (waveHost) {
      const displaySegs = segs.map((s) => Object.assign({}, s, { symbol: trLabel(s.symbol) }));
      waveHost.innerHTML = SVG.renderWaveformTimelineSVG(res.waveformPeaks, displaySegs, res.durationSec, curTime, {
        a: state.analyzerLoopA,
        b: state.analyzerLoopB
      });
      const hit = waveHost.querySelector('[data-seek-target]');
      if (hit) {
        hit.addEventListener('click', (e) => {
          const rect = hit.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          seekAnalyzerTo(ratio * res.durationSec);
        });
      }
    }

    // Live Bar / Beat counter + 4-beat dots
    const beatCells = state.analyzerBeatCells || [];
    let activeBeatIdx = beatCells.findIndex((b) => curTime >= b.startSec && curTime < b.endSec);
    if (activeBeatIdx < 0 && beatCells.length > 0) {
      activeBeatIdx = curTime >= beatCells[beatCells.length - 1].startSec ? beatCells.length - 1 : 0;
    }
    const activeBeat = activeBeatIdx >= 0 ? beatCells[activeBeatIdx] : null;
    const beatPill = $('an-live-beat-pill');
    const beatDots = $('an-live-beat-dots');
    if (beatPill && activeBeat) {
      beatPill.classList.remove('fc-hidden');
      beatPill.textContent = `Bar ${activeBeat.barIdx + 1} · ${activeBeat.beatInBar + 1}/4`;
    }
    if (beatDots && activeBeat) {
      beatDots.classList.remove('fc-hidden');
      Array.from(beatDots.children).forEach((dot, dIdx) => {
        dot.classList.toggle('is-downbeat', dIdx === 0);
        dot.classList.toggle('is-active', dIdx === activeBeat.beatInBar);
      });
    }

    // Highlight active timeline beat cell (Grid mode) or progress card (Strip mode)
    const strip = $('an-timeline-strip');
    if (strip) {
      if (state.analyzerTimelineView === 'grid' && beatCells.length > 0) {
        // Find next chord change beat within 1-2 beats ahead for look-ahead visual cue
        let upcomingBeatIdx = -1;
        if (activeBeatIdx >= 0) {
          for (let k = activeBeatIdx + 1; k <= Math.min(beatCells.length - 1, activeBeatIdx + 2); k += 1) {
            if (beatCells[k].isChordStart && beatCells[k].symbol !== 'N') {
              upcomingBeatIdx = k;
              break;
            }
          }
        }
        const activeBarIdx = activeBeat ? activeBeat.barIdx : -1;
        strip.querySelectorAll('.fc-measure-box').forEach((box) => {
          const bIdx = Number(box.getAttribute('data-bar-idx'));
          box.classList.toggle('is-current-bar', bIdx === activeBarIdx);
        });
        strip.querySelectorAll('.fc-beat-cell').forEach((cell) => {
          const cIdx = Number(cell.getAttribute('data-beat-idx'));
          cell.classList.toggle('is-active', cIdx === activeBeatIdx);
          cell.classList.toggle('is-upcoming', cIdx === upcomingBeatIdx);
        });
        const scrollKey = `bar:${activeBarIdx}`;
        if (state.analyzerIsPlaying && activeBarIdx >= 0 && state.analyzerLastAutoScrollKey !== scrollKey) {
          state.analyzerLastAutoScrollKey = scrollKey;
          const activeBarEl = strip.querySelector(`.fc-measure-box[data-bar-idx="${activeBarIdx}"]`);
          if (activeBarEl && typeof activeBarEl.scrollIntoView === 'function') {
            activeBarEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        }
      } else {
        const chips = strip.querySelectorAll('.fc-timeline-chip');
        chips.forEach((el, idx) => {
          const isAct = idx === activeIdx;
          el.classList.toggle('is-active', isAct);
          const prog = el.querySelector('.fc-chip-progress');
          if (prog) {
            if (isAct && currSeg && currSeg.durationSec > 0) {
              const pct = Math.max(0, Math.min(100, ((curTime - currSeg.startSec) / currSeg.durationSec) * 100));
              prog.style.width = `${pct.toFixed(1)}%`;
            } else {
              prog.style.width = '0%';
            }
          }
        });
        const scrollKey = `seg:${activeIdx}`;
        if (state.analyzerIsPlaying && activeIdx >= 0 && state.analyzerLastAutoScrollKey !== scrollKey) {
          state.analyzerLastAutoScrollKey = scrollKey;
          const activeChip = chips[activeIdx];
          if (activeChip && typeof activeChip.scrollIntoView === 'function') {
            activeChip.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        }
      }
    }

    // Live Chromagram
    const frameIdx = Math.min(
      res.frameChromas.length - 1,
      Math.max(0, Math.floor(curTime / res.frameDurationSec))
    );
    const frameChroma = res.frameChromas[frameIdx] || res.avgChroma;
    const frameBass = res.frameBassChromas[frameIdx] || null;
    const currChordObj = currSeg && currSeg.symbol !== 'N' ? Data.resolveChordForSymbol(currSeg.symbol) : null;
    const hlPcs = currChordObj
      ? new Set(currChordObj.intervals.map((iv) => (currChordObj.root + iv) % 12))
      : new Set();

    const chromaHost = $('an-chroma-host');
    if (chromaHost) {
      chromaHost.innerHTML = SVG.renderChromagramSVG(frameChroma, frameBass, hlPcs);
    }

    // Current & Up Next Chord Diagrams (using finger-shape chord if capo active; click to hear)
    const tuning = Data.TUNINGS[state.tuningId];
    const currShapeSym = currSeg ? trLabel(currSeg.symbol) : '—';
    const nextShapeSym = nextSeg ? trLabel(nextSeg.symbol) : '—';

    const currSymEl = $('an-curr-chord-sym');
    if (currSymEl) {
      currSymEl.textContent = currSeg && capo > 0 && currSeg.symbol !== 'N' ? `${currShapeSym} (${currSeg.symbol})` : currShapeSym;
    }
    const nextSymEl = $('an-next-chord-sym');
    if (nextSymEl) {
      nextSymEl.textContent = nextSeg && capo > 0 && nextSeg.symbol !== 'N' ? `${nextShapeSym} (${nextSeg.symbol})` : nextShapeSym;
    }

    const currDiagEl = $('an-curr-chord-diag');
    if (currDiagEl) {
      if (currSeg && currSeg.symbol !== 'N') {
        const ch = Data.resolveChordForSymbol(currShapeSym);
        currDiagEl.style.cursor = 'pointer';
        currDiagEl.innerHTML = SVG.renderChordDiagramSVG(ch.voicings[0], {
          leftHanded: state.leftHanded,
          capo,
          compact: true,
          stringLabels: tuning.labels
        });
        currDiagEl.onclick = () => audio.strumChord(ch.voicings[0].frets, tuning.midi, { direction: 'down', capo });
      } else {
        currDiagEl.style.cursor = '';
        currDiagEl.innerHTML = '';
        currDiagEl.onclick = null;
      }
    }

    const nextDiagEl = $('an-next-chord-diag');
    if (nextDiagEl) {
      if (nextSeg && nextSeg.symbol !== 'N') {
        const ch = Data.resolveChordForSymbol(nextShapeSym);
        nextDiagEl.style.cursor = 'pointer';
        nextDiagEl.innerHTML = SVG.renderChordDiagramSVG(ch.voicings[0], {
          leftHanded: state.leftHanded,
          capo,
          compact: true,
          stringLabels: tuning.labels
        });
        nextDiagEl.onclick = () => audio.strumChord(ch.voicings[0].frets, tuning.midi, { direction: 'down', capo });
      } else {
        nextDiagEl.style.cursor = '';
        nextDiagEl.innerHTML = '';
        nextDiagEl.onclick = null;
      }
    }
  }

  function renderAnalyzerAudioResults() {
    const res = state.analyzerAudioRes;
    const box = $('analyzer-audio-results');
    if (!box) return;
    if (!res) {
      box.classList.add('fc-hidden');
      return;
    }
    box.classList.remove('fc-hidden');

    const keyEl = $('an-key-main');
    if (keyEl) keyEl.textContent = formatKeyName(res.key.rootPc, res.key.mode, res.key.preferFlats);
    const relEl = $('an-key-rel');
    if (relEl) relEl.textContent = formatKeyName(res.relativeKey.rootPc, res.relativeKey.mode, res.relativeKey.preferFlats);
    const bpmEl = $('an-bpm-val');
    if (bpmEl) bpmEl.textContent = `${res.bpm} BPM`;
    const bestCapo = res.capoSuggestions && res.capoSuggestions[0];
    const capoEl = $('an-capo-best');
    if (capoEl) {
      capoEl.textContent = bestCapo
        ? bestCapo.capo === 0
          ? `Capo 0 (${bestCapo.shapeKeySymbol})`
          : `Capo ${bestCapo.capo} → ${bestCapo.shapeKeySymbol}`
        : 'Capo 0';
    }

    const candHost = $('an-candidates-list');
    if (candHost) {
      candHost.innerHTML = '';
      res.keyCandidates.forEach((c, idx) => {
        const span = document.createElement('span');
        span.className = `fc-badge${idx === 0 ? ' fc-badge-primary' : ''}`;
        span.textContent = `${formatKeyName(c.rootPc, c.mode, c.preferFlats)} · ${Math.round(c.confidence * 100)}%`;
        candHost.appendChild(span);
      });
    }

    const sensSel = $('an-sensitivity-select');
    if (sensSel) sensSel.value = state.analyzerSensitivity;
    const vocabSel = $('an-vocab-select');
    if (vocabSel) vocabSel.value = state.analyzerVocabulary;
    const beatBtn = $('an-beatsync-btn');
    if (beatBtn) beatBtn.classList.toggle('is-selected', state.analyzerBeatSync);
    const vocBtn = $('an-vocal-reduce-btn');
    if (vocBtn) vocBtn.classList.toggle('is-selected', state.analyzerVocalReduce);
    updateOnnxStatusUI();

    const dspBadge = $('an-dsp-info-badge');
    if (dspBadge) {
      const parts = [];
      parts.push(res.engine && res.engine.startsWith('onnx') ? `AI ${res.engine.toUpperCase()}` : 'CQT-DSP');
      if (res.beatSync) parts.push('Beat-Sync');
      if (res.vocabulary === 'extended') parts.push(state.lang === 'vi' ? 'Mở rộng + Bass đảo' : 'Extended + Slash');
      if (res.vocalReduced) parts.push(state.lang === 'vi' ? 'Lọc Vocal Stereo' : 'Stereo Vocal Cut');
      if (res.tuningCents && Math.abs(res.tuningCents) >= 6) {
        const a4Hz = Math.round(440 * Math.pow(2, res.tuningCents / 1200));
        parts.push(`A4≈${a4Hz}Hz (${res.tuningCents > 0 ? '+' : ''}${res.tuningCents}c)`);
      }
      if (res.sensitivity === 'fast') {
        parts.push(state.lang === 'vi' ? 'Chia nửa nhịp' : 'Half-Bar');
      }
      dspBadge.classList.toggle('fc-hidden', parts.length === 0);
      dspBadge.textContent = parts.join(' · ');
    }

    const capoSel = $('an-capo-select');
    if (capoSel) capoSel.value = String(state.analyzerCapo);

    // Build beat-aligned cells for Beat Grid & live bar/beat counter
    state.analyzerBeatCells = buildAnalyzerBeatCells(res);
    state.analyzerLastAutoScrollKey = '';
    const viewGridBtn = $('an-tl-view-grid');
    const viewStripBtn = $('an-tl-view-strip');
    if (viewGridBtn) viewGridBtn.classList.toggle('is-selected', state.analyzerTimelineView === 'grid');
    if (viewStripBtn) viewStripBtn.classList.toggle('is-selected', state.analyzerTimelineView !== 'grid');

    // Timeline host (Mode 1: 4-Beat Measure Grid | Mode 2: Proportional Progress Cards)
    const strip = $('an-timeline-strip');
    if (strip) {
      strip.innerHTML = '';
      const capo = Number(state.analyzerCapo) || 0;
      const trSym = (sym) =>
        capo > 0 && sym && sym !== 'N' ? Analyzer.transposeSingleChord(sym, 12 - capo, res.key.preferFlats) : sym;

      if (state.analyzerTimelineView === 'grid' && state.analyzerBeatCells.length > 0) {
        const gridEl = document.createElement('div');
        gridEl.className = 'fc-beat-grid';
        const cells = state.analyzerBeatCells;
        const totalBars = Math.ceil(cells.length / 4);

        for (let b = 0; b < totalBars; b += 1) {
          const barCells = cells.slice(b * 4, b * 4 + 4);
          if (!barCells.length) continue;

          const box = document.createElement('div');
          box.className = 'fc-measure-box';
          box.setAttribute('data-bar-idx', String(b));

          const head = document.createElement('div');
          head.className = 'fc-measure-head fc-mono';
          const barLbl = document.createElement('span');
          barLbl.textContent = `Bar ${b + 1}`;
          const timeLbl = document.createElement('span');
          timeLbl.textContent = formatClock(barCells[0].startSec);
          head.appendChild(barLbl);
          head.appendChild(timeLbl);
          box.appendChild(head);

          const beatsRow = document.createElement('div');
          beatsRow.className = 'fc-measure-beats';

          barCells.forEach((cell) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'fc-beat-cell';
            btn.setAttribute('data-beat-idx', String(cell.beatIdx));
            const isRest = cell.symbol === 'N';
            const dispSym = trSym(cell.symbol);

            if (isRest) {
              btn.classList.add('is-rest');
            } else if (cell.isChordStart) {
              btn.classList.add('is-chord-start');
              if (!cell.inKey) btn.classList.add('is-borrowed');
            } else {
              btn.classList.add('is-cont');
            }

            const symEl = document.createElement('span');
            symEl.className = 'fc-beat-sym';
            symEl.textContent = isRest ? '—' : cell.isChordStart ? dispSym : '·';
            btn.appendChild(symEl);

            if (!isRest && cell.isChordStart && cell.roman && cell.roman !== '—') {
              const subEl = document.createElement('span');
              subEl.className = 'fc-beat-sub';
              subEl.textContent = cell.roman;
              btn.appendChild(subEl);
            }

            btn.title = `${isRest ? 'Rest' : dispSym} · Bar ${cell.barIdx + 1}, Beat ${cell.beatInBar + 1} (${cell.startSec.toFixed(1)}s)`;
            btn.addEventListener('click', () => {
              seekAnalyzerTo(cell.startSec + 0.01);
              if (!isRest) {
                const ch = Data.resolveChordForSymbol(dispSym);
                audio.strumChord(ch.voicings[0].frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down', capo });
              }
            });
            beatsRow.appendChild(btn);
          });

          box.appendChild(beatsRow);
          gridEl.appendChild(box);
        }
        strip.appendChild(gridEl);
      } else {
        const listEl = document.createElement('div');
        listEl.className = 'fc-timeline-strip';
        const beatDur = 60 / Math.max(50, Math.min(200, res.bpm || 90));
        const isVi = state.lang === 'vi';

        res.segments.forEach((seg, idx) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.id = `an-seg-${idx}`;
          chip.className = `fc-timeline-chip${!seg.inKey ? ' is-borrowed' : ''}`;
          const beatsCount = Math.max(1, Math.round(seg.durationSec / beatDur));
          chip.style.flexGrow = String(Math.min(8, beatsCount));
          chip.style.minWidth = `${Math.min(220, 62 + beatsCount * 16)}px`;

          const dispSym = trSym(seg.symbol);
          const top = document.createElement('strong');
          top.textContent = dispSym;
          const bot = document.createElement('span');
          bot.style.fontSize = '11px';
          bot.style.opacity = '0.82';
          bot.textContent = `${seg.roman} · ${beatsCount} ${isVi ? 'phách' : 'b'} · ${seg.startSec.toFixed(1)}s`;
          const prog = document.createElement('span');
          prog.className = 'fc-chip-progress';

          chip.appendChild(top);
          chip.appendChild(bot);
          chip.appendChild(prog);

          chip.addEventListener('click', () => {
            seekAnalyzerTo(seg.startSec + 0.02);
            if (seg.symbol !== 'N') {
              const ch = Data.resolveChordForSymbol(dispSym);
              audio.strumChord(ch.voicings[0].frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down', capo });
            }
          });
          listEl.appendChild(chip);
        });
        strip.appendChild(listEl);
      }
    }

    // Diatonic chords in key
    const diaHost = $('an-diatonic-strip');
    if (diaHost) {
      diaHost.innerHTML = '';
      const list = res.diatonicChords.slice();
      if (res.harmonicV7) list.push(res.harmonicV7);
      list.forEach((dc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `fc-btn fc-btn-sm ${getFnBadgeClass(dc.harmonicFunction)}`;
        b.textContent = `${dc.roman}: ${dc.symbol}`;
        b.addEventListener('click', () => {
          const ch = Data.resolveChordForSymbol(dc.symbol);
          audio.strumChord(ch.voicings[0].frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down' });
        });
        diaHost.appendChild(b);
      });
    }

    renderAnalyzerLiveVisuals();
    updateAnalyzerTransportUI();
  }

  function renderAnalyzerMic() {
    const btn = $('an-mic-btn');
    if (btn) {
      btn.textContent = state.analyzerMicActive ? t('anMicStop') : t('anMicStart');
      btn.classList.toggle('fc-btn-primary', !state.analyzerMicActive);
    }
    const statusEl = $('an-mic-status');
    if (statusEl) statusEl.textContent = state.analyzerMicStatus;

    const d = state.analyzerMicData;
    const chromaHost = $('an-mic-chroma-host');
    const currSym = $('an-mic-curr-sym');
    const currDiag = $('an-mic-curr-diag');
    const keyVal = $('an-mic-key-val');
    const candHost = $('an-mic-candidates');
    const histHost = $('an-mic-history');

    const chord = d && d.currentChord ? d.currentChord : null;
    const chObj = chord ? Data.resolveChordForSymbol(chord.symbol) : null;
    const hlPcs = chObj ? new Set(chObj.intervals.map((iv) => (chObj.root + iv) % 12)) : new Set();

    if (chromaHost) {
      chromaHost.innerHTML = SVG.renderChromagramSVG(
        d ? d.chroma : null,
        d ? d.bassChroma : null,
        hlPcs
      );
    }
    if (currSym) currSym.textContent = chord ? chord.symbol : '—';
    if (currDiag) {
      if (chObj) {
        currDiag.innerHTML = SVG.renderChordDiagramSVG(chObj.voicings[0], {
          leftHanded: state.leftHanded,
          compact: true,
          stringLabels: Data.TUNINGS[state.tuningId].labels
        });
      } else {
        currDiag.innerHTML = '';
      }
    }
    if (keyVal) {
      keyVal.textContent =
        d && d.keyInfo && d.keyInfo.key
          ? formatKeyName(d.keyInfo.key.rootPc, d.keyInfo.key.mode, d.keyInfo.key.preferFlats)
          : '—';
    }
    if (candHost) {
      candHost.innerHTML = '';
      if (d && d.keyInfo && d.keyInfo.candidates) {
        d.keyInfo.candidates.forEach((c, idx) => {
          const s = document.createElement('span');
          s.className = `fc-badge${idx === 0 ? ' fc-badge-primary' : ''}`;
          s.textContent = `${formatKeyName(c.rootPc, c.mode, c.preferFlats)} · ${Math.round(c.confidence * 100)}%`;
          candHost.appendChild(s);
        });
      }
    }
    if (histHost) {
      histHost.innerHTML = '';
      const hist = (d && d.chordHistory) || [];
      hist.forEach((h) => {
        const b = document.createElement('span');
        b.className = 'fc-badge';
        b.textContent = h.symbol;
        histHost.appendChild(b);
      });
    }
  }

  const TEXT_PRESETS = [
    {
      labelVi: 'Ballad Việt [Am]',
      labelEn: 'V-Pop Ballad [Am]',
      text: '[Am]Ngày hôm qua [F]em bước đi\n[C]Để lại đây [G]những nỗi sầu\n[Dm]Giờ còn đâu [E7]giấc mơ [Am]đầu'
    },
    {
      labelVi: 'Bolero Trữ Tình [Dm]',
      labelEn: 'Bolero Classic [Dm]',
      text: 'Tone gốc: Dm | Điệu: Bolero\n[Intro]\nDm Gm A7 Dm\n[Verse]\n[Dm]Chiều nay mưa bay [Gm]ngoài hiên vắng\n[C]Lòng nghe thương nhớ [F]chuyện ngày xưa\n[Bb]Đèn khuya hắt hiu [Gm]một bóng hình\n[A7]Khắc ghi ân tình [Dm]khó phai'
    },
    {
      labelVi: 'Acoustic Hiện Đại [C]',
      labelEn: 'Modern Acoustic [C]',
      text: 'Tone: C | Điệu: Ballad\n[Verse]\n[C]Một ngày nắng ấm [G]khẽ ghé qua\n[Am]Ngân nga câu hát [Em]giữa muôn hoa\n[Chorus]\n[F]Cùng đàn vang lên [C]khúc nhạc vui\n[Dm]Cho bao âu lo [G]chóng qua thôi [C]'
    },
    {
      labelVi: 'Pop Hiện Đại (G)',
      labelEn: 'Pop Anthem (G)',
      text: 'G - D - Em - C\nG - D - C - G'
    },
    {
      labelVi: 'Tone Cao Eb (Capo)',
      labelEn: 'High Key Eb (Capo)',
      text: '[Eb]Ánh nắng ban [Bb]mai nhẹ rơi\n[Cm]Khẽ hát câu [Ab]ca tình yêu'
    },
    {
      labelVi: 'Hợp Âm Trên Lời (C)',
      labelEn: 'Chords Over Lyrics (C)',
      text: 'C         G         Am        Em\nMột ngày mới nắng lên ngập tràn\nF         C         Dm        G\nĐàn nhẹ vang khúc ca dịu dàng'
    }
  ];

  function stopAutoScroll() {
    if (state.autoScrollTimerId !== null) {
      clearInterval(state.autoScrollTimerId);
      state.autoScrollTimerId = null;
    }
    state.autoScrollActive = false;
    const btn = $('an-autoscroll-btn');
    if (btn) {
      btn.textContent = t('anAutoScrollStart');
      btn.classList.remove('is-selected');
    }
  }

  function toggleAutoScroll() {
    if (state.autoScrollActive) {
      stopAutoScroll();
      return;
    }
    const host = $('an-txt-preview');
    if (!host) return;
    state.autoScrollActive = true;
    const btn = $('an-autoscroll-btn');
    if (btn) {
      btn.textContent = t('anAutoScrollStop');
      btn.classList.add('is-selected');
    }
    state.autoScrollTimerId = setInterval(() => {
      const el = $('an-txt-preview');
      if (!el || !state.autoScrollActive) {
        stopAutoScroll();
        return;
      }
      el.scrollTop += Number(state.autoScrollSpeed) || 1;
      if (el.scrollHeight > el.clientHeight && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
        stopAutoScroll();
      }
    }, 65);
  }

  function selectTxtPreviewChord(sym, shouldStrum) {
    if (!sym) return;
    state.txtSelectedChord = sym;
    const ch = Data.resolveChordForSymbol(sym);
    const tuning = Data.TUNINGS[state.tuningId];
    if (shouldStrum) {
      audio.strumChord(ch.voicings[0].frets, tuning.midi, { direction: 'down' });
    }
    const symEl = $('an-txt-active-sym');
    if (symEl) symEl.textContent = `${sym} (${ch.name})`;
    const diagEl = $('an-txt-active-diag');
    if (diagEl) {
      diagEl.innerHTML = SVG.renderChordDiagramSVG(ch.voicings[0], {
        leftHanded: state.leftHanded,
        compact: true,
        stringLabels: tuning.labels
      });
    }
    const previewEl = $('an-txt-preview');
    if (previewEl) {
      previewEl.querySelectorAll('.fc-inline-chord-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-chord-sym') === sym);
      });
    }
  }

  function renderSongbook() {
    const wrap = $('an-songbook-wrap');
    const list = $('an-songbook-list');
    if (!wrap || !list) return;
    if (!state.savedSongs || state.savedSongs.length === 0) {
      wrap.classList.add('fc-hidden');
      list.innerHTML = '';
      return;
    }
    wrap.classList.remove('fc-hidden');
    list.innerHTML = '';
    state.savedSongs.forEach((song) => {
      const chip = document.createElement('div');
      chip.className = `fc-songbook-chip${state.activeSavedSongId === song.id ? ' is-selected' : ''}`;

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.textContent = song.title;
      loadBtn.addEventListener('click', () => {
        state.activeSavedSongId = song.id;
        state.songTitleInput = song.title;
        state.analyzerTextInput = song.text;
        state.analyzerTextTranspose = 0;
        state.txtSelectedChord = '';
        analyzeCurrentChordText();
        renderAnalyzerText();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'fc-songbook-del';
      delBtn.setAttribute('aria-label', `Delete ${song.title}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        state.savedSongs = state.savedSongs.filter((s) => s.id !== song.id);
        if (state.activeSavedSongId === song.id) state.activeSavedSongId = '';
        persistState();
        renderSongbook();
      });

      chip.appendChild(loadBtn);
      chip.appendChild(delBtn);
      list.appendChild(chip);
    });
  }

  function saveCurrentSongToSongbook() {
    const titleInp = $('an-song-title-input');
    const res = state.analyzerTextRes;
    const rawTitle = (titleInp ? titleInp.value : state.songTitleInput) || '';
    const fallbackTitle = res && res.key ? `Bài hát (${res.key.symbol})` : 'Untitled Song';
    const title = rawTitle.trim() || fallbackTitle;
    const text = ($('analyzer-text-input') ? $('analyzer-text-input').value : state.analyzerTextInput) || '';
    if (!text.trim()) return;

    const existing = state.savedSongs.find((s) => s.title.toLowerCase() === title.toLowerCase());
    if (existing) {
      existing.text = text;
      existing.updatedAt = Date.now();
      state.activeSavedSongId = existing.id;
    } else {
      const item = {
        id: `song_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        text,
        updatedAt: Date.now()
      };
      state.savedSongs.unshift(item);
      if (state.savedSongs.length > 30) state.savedSongs = state.savedSongs.slice(0, 30);
      state.activeSavedSongId = item.id;
    }
    state.songTitleInput = title;
    state.hacStatus =
      state.lang === 'vi' ? `Đã lưu "${title}" vào Sổ Tay Bài Hát.` : `Saved "${title}" to your Songbook.`;
    persistState();
    renderAnalyzerText();
  }

  function searchHopAmChuan() {
    if (!Analyzer) return;
    const rawQ = ($('an-hac-query') ? $('an-hac-query').value : state.hacQuery) || '';
    const cleanQ = rawQ.trim();
    const parsedUrl = Analyzer.parseHopAmChuanUrl(cleanQ);
    const targetUrl = parsedUrl.ok
      ? parsedUrl.url
      : Analyzer.buildHopAmChuanSearchUrl(cleanQ || state.ytTitle || 'Ballad Guitar');
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    state.hacStatus =
      state.lang === 'vi'
        ? 'Đã mở Hợp Âm Chuẩn ở tab mới — hãy bôi đen chép lời + [Hợp âm] rồi nhấn "Dán Hợp Âm Từ Clipboard".'
        : 'Opened HopAmChuan in a new tab — copy the lyrics + [Chords] and click "Paste from Clipboard".';
    const stEl = $('an-hac-status');
    if (stEl) stEl.textContent = state.hacStatus;
  }

  async function importHopAmChuanUrl() {
    if (!Analyzer) return;
    const rawQ = ($('an-hac-query') ? $('an-hac-query').value : state.hacQuery) || '';
    const parsed = Analyzer.parseHopAmChuanUrl(rawQ);
    if (!parsed.ok) {
      state.hacStatus =
        state.lang === 'vi'
          ? 'Hãy dán link bài hát cụ thể (ví dụ https://hopamchuan.com/song/...) để tải qua Companion Server, hoặc bấm "Mở Tìm HopAmChuan".'
          : 'Enter a specific song URL (https://hopamchuan.com/song/...) for the Companion Server, or click "Search HopAmChuan".';
      const stEl = $('an-hac-status');
      if (stEl) stEl.textContent = state.hacStatus;
      return;
    }

    const base = normalizeCompanionBaseUrl();
    state.hacStatus = state.lang === 'vi' ? 'Đang tải bài hát từ Companion Server...' : 'Importing from Companion Server...';
    const stEl = $('an-hac-status');
    if (stEl) stEl.textContent = state.hacStatus;

    try {
      const resp = await fetch(`${base}/api/hopamchuan/song?url=${encodeURIComponent(parsed.url)}`);
      const data = await resp.json();
      if (!resp.ok || !data || !data.ok) {
        throw new Error((data && data.message) || `HTTP ${resp.status}`);
      }
      state.analyzerTextInput = data.sheet || '';
      state.songTitleInput = data.title || '';
      state.analyzerTextTranspose = 0;
      state.txtSelectedChord = '';
      state.hacStatus =
        state.lang === 'vi'
          ? `Đã nhập thành công "${data.title}" từ Hợp Âm Chuẩn!`
          : `Imported "${data.title}" from HopAmChuan!`;
      analyzeCurrentChordText();
      renderAnalyzerText();
    } catch (err) {
      state.hacStatus =
        state.lang === 'vi'
          ? `Không tải tự động được (${err.message || 'Server chưa chạy / bị chống bot'}). Hãy bấm "Mở Tìm HopAmChuan" và dán trực tiếp vào ô bên dưới.`
          : `Could not auto-import (${err.message || 'Server offline / host blocked'}). Click "Search HopAmChuan" and paste directly below.`;
      if (stEl) stEl.textContent = state.hacStatus;
    }
  }

  function analyzeCurrentChordText() {
    if (!Analyzer) return;
    const tr = ((state.analyzerTextTranspose % 12) + 12) % 12;
    const shiftedText = tr === 0 ? state.analyzerTextInput : Analyzer.transposeChordText(state.analyzerTextInput, tr);
    state.analyzerTextRes = Analyzer.analyzeChordText(shiftedText);
    state.analyzerTextRes._previewText = shiftedText;
  }

  function renderInteractiveChordSheet(res) {
    const host = $('an-txt-preview');
    if (!host) return;
    host.innerHTML = '';
    const sheet = res.sheet;
    if (!sheet || !Array.isArray(sheet.lines)) {
      host.textContent = res._previewText || state.analyzerTextInput;
      return;
    }

    sheet.lines.forEach((line) => {
      if (line.type === 'blank') {
        const sp = document.createElement('div');
        sp.style.height = '8px';
        host.appendChild(sp);
        return;
      }
      if (line.type === 'meta') {
        const div = document.createElement('div');
        div.className = 'fc-hac-meta-line';
        div.textContent = `${line.label}: ${line.value}`;
        host.appendChild(div);
        return;
      }
      if (line.type === 'section') {
        const div = document.createElement('div');
        const badge = document.createElement('span');
        badge.className = 'fc-hac-section';
        badge.textContent = `[${line.title}]`;
        div.appendChild(badge);
        host.appendChild(div);
        return;
      }
      if (line.type === 'inline_chords') {
        const p = document.createElement('div');
        p.className = 'fc-hac-line';
        line.segments.forEach((seg) => {
          if (seg.chord) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `fc-inline-chord-btn${state.txtSelectedChord === seg.chord ? ' is-active' : ''}`;
            btn.setAttribute('data-chord-sym', seg.chord);
            btn.textContent = `[${seg.chord}]`;
            btn.addEventListener('click', () => selectTxtPreviewChord(seg.chord, true));
            p.appendChild(btn);
          }
          if (seg.text) {
            p.appendChild(document.createTextNode(seg.text));
          }
        });
        host.appendChild(p);
        return;
      }
      if (line.type === 'chord_line') {
        const p = document.createElement('div');
        p.className = 'fc-hac-line is-chords-only';
        line.tokens.forEach((tok, idx) => {
          if (idx > 0) p.appendChild(document.createTextNode('   '));
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `fc-inline-chord-btn${state.txtSelectedChord === tok.symbol ? ' is-active' : ''}`;
          btn.setAttribute('data-chord-sym', tok.symbol);
          btn.textContent = tok.symbol;
          btn.addEventListener('click', () => selectTxtPreviewChord(tok.symbol, true));
          p.appendChild(btn);
        });
        host.appendChild(p);
        return;
      }

      const lyricLine = document.createElement('div');
      lyricLine.className = 'fc-hac-line';
      lyricLine.textContent = line.raw;
      host.appendChild(lyricLine);
    });
  }

  function renderAnalyzerText() {
    const hacInp = $('an-hac-query');
    if (hacInp && document.activeElement !== hacInp && hacInp.value !== state.hacQuery) {
      hacInp.value = state.hacQuery;
    }
    const hacStatusEl = $('an-hac-status');
    if (hacStatusEl) {
      hacStatusEl.textContent = state.hacStatus || t('anHacStatusDefault');
    }
    const songTitleEl = $('an-song-title-input');
    if (songTitleEl && document.activeElement !== songTitleEl && songTitleEl.value !== state.songTitleInput) {
      songTitleEl.value = state.songTitleInput;
    }
    renderSongbook();

    const presetsHost = $('an-text-presets');
    if (presetsHost && presetsHost.children.length === 0) {
      TEXT_PRESETS.forEach((pr, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = `an-text-preset-${idx}`;
        b.className = 'fc-btn fc-btn-sm fc-btn-pill';
        b.textContent = state.lang === 'vi' ? pr.labelVi : pr.labelEn;
        b.addEventListener('click', () => {
          state.analyzerTextInput = pr.text;
          state.analyzerTextTranspose = 0;
          state.txtSelectedChord = '';
          const ta = $('analyzer-text-input');
          if (ta) ta.value = pr.text;
          analyzeCurrentChordText();
          renderAnalyzerText();
        });
        presetsHost.appendChild(b);
      });
    } else if (presetsHost) {
      Array.from(presetsHost.children).forEach((b, idx) => {
        if (TEXT_PRESETS[idx]) {
          b.textContent = state.lang === 'vi' ? TEXT_PRESETS[idx].labelVi : TEXT_PRESETS[idx].labelEn;
        }
      });
    }

    const ta = $('analyzer-text-input');
    if (ta && ta.value !== state.analyzerTextInput) ta.value = state.analyzerTextInput;

    const trBadge = $('an-tr-val');
    if (trBadge) {
      const s = state.analyzerTextTranspose;
      trBadge.textContent = s > 0 ? `+${s}` : String(s);
    }

    if (!state.analyzerTextRes) analyzeCurrentChordText();
    const res = state.analyzerTextRes;
    const resultsBox = $('analyzer-text-results');
    if (!resultsBox) return;

    if (!res || !res.ok) {
      resultsBox.classList.add('fc-hidden');
      return;
    }
    resultsBox.classList.remove('fc-hidden');

    const keyEl = $('an-txt-key');
    if (keyEl) keyEl.textContent = formatKeyName(res.key.rootPc, res.key.mode, res.key.preferFlats);
    const relEl = $('an-txt-rel');
    if (relEl) relEl.textContent = formatKeyName(res.relativeKey.rootPc, res.relativeKey.mode, res.relativeKey.preferFlats);

    const candHost = $('an-txt-candidates');
    if (candHost) {
      candHost.innerHTML = '';
      res.keyCandidates.forEach((c, idx) => {
        const sp = document.createElement('span');
        sp.className = `fc-badge${idx === 0 ? ' fc-badge-primary' : ''}`;
        sp.textContent = `${formatKeyName(c.rootPc, c.mode, c.preferFlats)} · ${Math.round(c.confidence * 100)}%`;
        candHost.appendChild(sp);
      });
    }

    // Parsed HopAmChuan Header Metadata (Tone gốc / Capo / Điệu)
    const metaWrap = $('an-txt-meta-wrap');
    const metaStrip = $('an-txt-meta-strip');
    const mInfo = res.sheet && res.sheet.meta;
    if (metaWrap && metaStrip) {
      metaStrip.innerHTML = '';
      const hasMeta = Boolean(mInfo && (mInfo.declaredTone || mInfo.declaredCapo !== null || mInfo.declaredRhythm));
      metaWrap.classList.toggle('fc-hidden', !hasMeta);
      if (hasMeta) {
        if (mInfo.declaredTone) {
          const b = document.createElement('span');
          b.className = 'fc-badge fc-badge-primary';
          b.textContent = `${state.lang === 'vi' ? 'Tone sheet' : 'Sheet Tone'}: ${mInfo.declaredTone}`;
          metaStrip.appendChild(b);
        }
        if (mInfo.declaredCapo !== null) {
          const b = document.createElement('span');
          b.className = 'fc-badge';
          b.textContent = `Capo: ${mInfo.declaredCapo}`;
          metaStrip.appendChild(b);
        }
        if (mInfo.declaredRhythm) {
          const b = document.createElement('span');
          b.className = 'fc-badge fc-badge-success';
          b.textContent = `${state.lang === 'vi' ? 'Điệu gợi ý' : 'Rhythm'}: ${mInfo.declaredRhythm}`;
          metaStrip.appendChild(b);
        }
      }
    }

    const romanHost = $('an-txt-roman-list');
    if (romanHost) {
      romanHost.innerHTML = '';
      res.analyzedChords.forEach((ac) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `fc-btn fc-btn-sm ${getFnBadgeClass(ac.functionRole)}`;
        const tag = ac.inKey ? formatFunctionLabel(ac.functionRole) : t('anBorrowedTag');
        chip.textContent = `${ac.symbol} → ${ac.roman} (${tag})`;
        chip.addEventListener('click', () => selectTxtPreviewChord(ac.symbol, true));
        romanHost.appendChild(chip);
      });
    }

    const capoList = $('an-txt-capo-list');
    if (capoList) {
      capoList.innerHTML = '';
      res.capoSuggestions.forEach((cp, idx) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'fc-surface-inset fc-flex-between fc-capo-row-btn';
        if (idx === 0) row.style.borderColor = 'var(--success)';

        const left = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent =
          cp.capo === 0
            ? `${state.lang === 'vi' ? 'Không Capo (Đánh trực tiếp)' : 'No Capo (Open)'} — ${cp.shapeKeySymbol}`
            : `Capo ${cp.capo} → ${state.lang === 'vi' ? 'Đánh bộ' : 'Play shapes'} ${cp.shapeKeySymbol}`;
        const sub = document.createElement('div');
        sub.className = 'fc-muted fc-mono';
        sub.style.fontSize = '12px';
        sub.textContent = cp.shapeChords.join(' · ');
        left.appendChild(title);
        left.appendChild(sub);

        const badge = document.createElement('span');
        badge.className = `fc-badge${idx === 0 ? ' fc-badge-success' : ''}`;
        badge.textContent = `${Math.round(cp.easyRatio * 100)}% ${state.lang === 'vi' ? 'thế mở' : 'open'}`;

        row.appendChild(left);
        row.appendChild(badge);
        row.addEventListener('click', () => {
          state.analyzerTextTranspose = state.analyzerTextTranspose - cp.capo;
          state.txtSelectedChord = '';
          analyzeCurrentChordText();
          renderAnalyzerText();
        });
        capoList.appendChild(row);
      });
    }

    renderInteractiveChordSheet(res);
    const defaultSym =
      state.txtSelectedChord && res.uniqueChords.includes(state.txtSelectedChord)
        ? state.txtSelectedChord
        : res.uniqueChords[0];
    if (defaultSym) {
      selectTxtPreviewChord(defaultSym, false);
    }

    const diagGrid = $('an-txt-diagrams-grid');
    if (diagGrid) {
      diagGrid.innerHTML = '';
      const tuning = Data.TUNINGS[state.tuningId];
      res.uniqueChords.forEach((sym) => {
        const ch = Data.resolveChordForSymbol(sym);
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'fc-diagram-tile';

        const lbl = document.createElement('strong');
        lbl.style.fontSize = '16px';
        lbl.textContent = sym;

        const svgWrap = document.createElement('div');
        svgWrap.innerHTML = SVG.renderChordDiagramSVG(ch.voicings[0], {
          leftHanded: state.leftHanded,
          compact: true,
          stringLabels: tuning.labels
        });

        tile.appendChild(lbl);
        tile.appendChild(svgWrap);
        tile.addEventListener('click', () => selectTxtPreviewChord(sym, true));
        diagGrid.appendChild(tile);
      });
    }
  }

  function renderAnalyzerTab() {
    const sub = state.analyzerSubMode;
    ['audio', 'youtube', 'mic', 'text'].forEach((m) => {
      const btn = $(`an-sub-${m}`);
      const view = $(`analyzer-${m}-view`);
      if (btn) btn.classList.toggle('is-selected', sub === m);
      if (view) view.classList.toggle('fc-hidden', sub !== m);
    });

    const demoList = $('analyzer-demo-list');
    if (demoList && Analyzer) {
      demoList.innerHTML = '';
      Analyzer.DEMO_SONGS.forEach((d, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = `analyzer-demo-${idx}`;
        b.className = `fc-btn fc-btn-sm${state.analyzerActiveDemoId === d.id ? ' is-selected' : ''}`;
        b.textContent = state.lang === 'vi' ? d.titleVi : d.titleEn;
        b.addEventListener('click', () => runDemoTrack(d.id));
        demoList.appendChild(b);
      });
    }

    const statusEl = $('analyzer-audio-status');
    if (statusEl) {
      statusEl.textContent = state.analyzerStatusText || t('anStatusIdle');
    }

    if (sub === 'audio') {
      renderAnalyzerAudioResults();
    } else if (sub === 'youtube') {
      renderAnalyzerYoutube();
    } else if (sub === 'mic') {
      renderAnalyzerMic();
    } else {
      renderAnalyzerText();
    }
  }

  // ==================== TAB 3: MUSIC THEORY STUDIO (NHẠC LÝ) ====================
  function renderTheoryCof() {
    const rootSel = $('th-root-select');
    if (rootSel && rootSel.options.length === 0) {
      Data.NOTE_NAMES_SHARP.forEach((n, pc) => {
        const opt = document.createElement('option');
        opt.value = String(pc);
        const flat = Data.NOTE_NAMES_FLAT[pc];
        opt.textContent = flat !== n ? `${n} / ${flat}` : n;
        rootSel.appendChild(opt);
      });
    }
    if (rootSel) rootSel.value = String(state.theoryRoot);

    const majBtn = $('th-mode-major');
    const minBtn = $('th-mode-minor');
    if (majBtn) majBtn.classList.toggle('is-selected', state.theoryMode !== 'minor');
    if (minBtn) minBtn.classList.toggle('is-selected', state.theoryMode === 'minor');

    const cofHost = $('th-cof-svg-host');
    if (cofHost) {
      cofHost.innerHTML = SVG.renderCircleOfFifthsSVG(Data.CIRCLE_OF_FIFTHS, state.theoryRoot, state.theoryMode);
      cofHost.querySelectorAll('[data-cof-root]').forEach((el) => {
        const selectWedge = () => {
          state.theoryRoot = Number(el.getAttribute('data-cof-root'));
          state.theoryMode = el.getAttribute('data-cof-mode') === 'minor' ? 'minor' : 'major';
          state.theorySelectedChordIdx = 0;
          renderTheoryCof();
        };
        el.addEventListener('click', selectWedge);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectWedge();
          }
        });
      });
    }

    const dia = Data.getKeyDiatonicChords(state.theoryRoot, state.theoryMode);
    const cofEntry = Data.CIRCLE_OF_FIFTHS.find((e) =>
      state.theoryMode === 'minor' ? e.minorPc === state.theoryRoot : e.majorPc === state.theoryRoot
    );
    const relPc = state.theoryMode === 'major' ? (state.theoryRoot + 9) % 12 : (state.theoryRoot + 3) % 12;
    const relMode = state.theoryMode === 'major' ? 'minor' : 'major';

    const titleEl = $('th-key-title');
    if (titleEl) titleEl.textContent = formatKeyName(state.theoryRoot, state.theoryMode, dia.preferFlats);
    const sigEl = $('th-key-sig');
    if (sigEl) sigEl.textContent = cofEntry ? `${cofEntry.accidentals} (${cofEntry.accidentalNotes})` : '0';
    const relEl = $('th-key-rel');
    if (relEl) relEl.textContent = formatKeyName(relPc, relMode, dia.preferFlats);
    const formEl = $('th-key-formula');
    if (formEl) formEl.textContent = state.theoryMode === 'minor' ? '1 – ½ – 1 – 1 – ½ – 1 – 1' : '1 – 1 – ½ – 1 – 1 – 1 – ½';

    const notesRow = $('th-key-notes-row');
    if (notesRow) {
      notesRow.innerHTML = '';
      dia.scaleNotes.forEach((n, idx) => {
        const b = document.createElement('span');
        b.className = `fc-badge${idx === 0 ? ' fc-badge-primary' : ''}`;
        b.textContent = state.lang === 'vi' && I18n ? `${idx + 1}. ${n} (${I18n.formatNoteVi(n)})` : `${idx + 1}. ${n}`;
        notesRow.appendChild(b);
      });
    }

    const cardsList = dia.chords.slice();
    if (dia.harmonicV7) cardsList.push(dia.harmonicV7);

    const grid = $('th-diatonic-grid');
    if (grid) {
      grid.innerHTML = '';
      cardsList.forEach((dc, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.id = `th-dia-card-${idx}`;
        card.className = `fc-diatonic-card${state.theorySelectedChordIdx === idx ? ' is-selected' : ''}`;

        const rom = document.createElement('span');
        rom.className = `fc-badge ${getFnBadgeClass(dc.harmonicFunction)}`;
        rom.textContent = `${dc.roman} · ${formatFunctionLabel(dc.harmonicFunction)}`;

        const sym = document.createElement('strong');
        sym.style.fontSize = '18px';
        sym.textContent = dc.symbol;

        const notesTxt = document.createElement('span');
        notesTxt.className = 'fc-muted fc-mono';
        notesTxt.style.fontSize = '12px';
        notesTxt.textContent = dc.notes.join('–');

        card.appendChild(rom);
        card.appendChild(sym);
        card.appendChild(notesTxt);
        card.addEventListener('click', () => {
          state.theorySelectedChordIdx = idx;
          const ch = Data.resolveChordForSymbol(dc.symbol);
          audio.strumChord(ch.voicings[0].frets, Data.TUNINGS[state.tuningId].midi, { direction: 'down' });
          renderTheoryCof();
        });
        grid.appendChild(card);
      });
    }

    const v7Hint = $('th-harmonic-v7-hint');
    if (v7Hint) v7Hint.classList.toggle('fc-hidden', state.theoryMode !== 'minor');

    const selChord = cardsList[Math.min(state.theorySelectedChordIdx, cardsList.length - 1)] || cardsList[0];
    if (selChord) {
      const resolved = Data.resolveChordForSymbol(selChord.symbol);
      const symEl = $('th-diag-preview-sym');
      const infoEl = $('th-diag-preview-info');
      const hostEl = $('th-diag-preview-host');
      if (symEl) symEl.textContent = `${selChord.symbol} (${selChord.roman})`;
      if (infoEl) infoEl.textContent = `${formatFunctionLabel(selChord.harmonicFunction)} · ${selChord.notes.join(' – ')}`;
      if (hostEl) {
        hostEl.innerHTML = SVG.renderChordDiagramSVG(resolved.voicings[0], {
          leftHanded: state.leftHanded,
          compact: true,
          stringLabels: Data.TUNINGS[state.tuningId].labels
        });
      }
    }
  }

  function renderTheoryBuilder() {
    const rSel = $('th-bld-root-select');
    if (rSel && rSel.options.length === 0) {
      Data.NOTE_NAMES_SHARP.forEach((n, pc) => {
        const opt = document.createElement('option');
        opt.value = String(pc);
        const flat = Data.NOTE_NAMES_FLAT[pc];
        opt.textContent = flat !== n ? `${n} / ${flat}` : n;
        rSel.appendChild(opt);
      });
    }
    if (rSel) rSel.value = String(state.theoryBuilderRoot);

    const qSel = $('th-bld-quality-select');
    if (qSel) {
      qSel.innerHTML = '';
      Data.CHORD_FORMULAS.forEach((cf) => {
        const opt = document.createElement('option');
        opt.value = cf.id;
        opt.textContent = state.lang === 'vi' ? `${cf.vi} (${cf.formula})` : `${cf.en} (${cf.formula})`;
        qSel.appendChild(opt);
      });
      qSel.value = state.theoryBuilderQuality;
    }

    const formulaObj = Data.CHORD_FORMULAS.find((f) => f.id === state.theoryBuilderQuality) || Data.CHORD_FORMULAS[0];
    const preferFlats = [1, 3, 5, 8, 10].includes(state.theoryBuilderRoot);
    const rootName = Data.getNoteName(state.theoryBuilderRoot, preferFlats);
    const symbol = rootName + formulaObj.suffix;
    const resolved = Data.resolveChordForSymbol(symbol);
    const notesList = formulaObj.intervals.map((iv) => Data.getNoteName((state.theoryBuilderRoot + iv) % 12, preferFlats));

    const symEl = $('th-bld-symbol');
    if (symEl) symEl.textContent = symbol;
    const fEl = $('th-bld-formula');
    if (fEl) fEl.textContent = formulaObj.formula;
    const nEl = $('th-bld-notes');
    if (nEl) {
      const disp = state.lang === 'vi' && I18n ? notesList.map((n) => `${n}(${I18n.formatNoteVi(n)})`).join(' – ') : notesList.join(' – ');
      nEl.textContent = disp;
    }
    const mEl = $('th-bld-mood');
    if (mEl) mEl.textContent = state.lang === 'vi' ? `${formulaObj.vi}: ${formulaObj.moodVi}` : `${formulaObj.en}: ${formulaObj.moodEn}`;

    const diagHost = $('th-bld-diag-host');
    if (diagHost) {
      diagHost.innerHTML = SVG.renderChordDiagramSVG(resolved.voicings[0], {
        leftHanded: state.leftHanded,
        stringLabels: Data.TUNINGS[state.tuningId].labels
      });
    }

    const intGrid = $('th-intervals-grid');
    if (intGrid) {
      intGrid.innerHTML = '';
      Data.INTERVALS_TABLE.forEach((iv) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `th-interval-${iv.semitones}`;
        btn.className = `fc-interval-btn${state.theorySelectedInterval === iv.semitones ? ' is-selected' : ''}`;

        const top = document.createElement('div');
        top.className = 'fc-flex-between';
        top.style.width = '100%';
        const title = document.createElement('strong');
        title.textContent = `${iv.short} · ${state.lang === 'vi' ? iv.vi : iv.en}`;
        const semi = document.createElement('span');
        semi.className = 'fc-badge fc-mono';
        semi.textContent = `${iv.semitones} st`;
        top.appendChild(title);
        top.appendChild(semi);

        const ex = document.createElement('span');
        ex.className = 'fc-muted';
        ex.style.fontSize = '12px';
        ex.textContent = state.lang === 'vi' ? iv.exampleVi : iv.exampleEn;

        const tip = document.createElement('span');
        tip.style.fontSize = '12px';
        tip.style.color = 'var(--primary)';
        tip.textContent = state.lang === 'vi' ? iv.fretTipVi : iv.fretTipEn;

        btn.appendChild(top);
        btn.appendChild(ex);
        btn.appendChild(tip);
        btn.addEventListener('click', () => {
          state.theorySelectedInterval = iv.semitones;
          const baseMidi = 48 + state.theoryBuilderRoot; // C3..B3
          const ctx = audio.ensureContext();
          const now = ctx ? ctx.currentTime : 0;
          audio.pluckNote(baseMidi, { time: now, gain: 0.72 });
          audio.pluckNote(baseMidi + iv.semitones, { time: now + 0.36, gain: 0.72 });
          renderTheoryBuilder();
        });
        intGrid.appendChild(btn);
      });
    }
  }

  function renderTheoryCapo() {
    const kSel = $('th-capo-key-select');
    if (kSel && kSel.options.length === 0) {
      Data.NOTE_NAMES_SHARP.forEach((n, pc) => {
        const opt = document.createElement('option');
        opt.value = String(pc);
        const flat = Data.NOTE_NAMES_FLAT[pc];
        opt.textContent = flat !== n ? `${n} / ${flat}` : n;
        kSel.appendChild(opt);
      });
    }
    if (kSel) kSel.value = String(state.theoryCapoRoot);

    const mSel = $('th-capo-mode-select');
    if (mSel) mSel.value = state.theoryCapoMode;

    const dia = Data.getKeyDiatonicChords(state.theoryCapoRoot, state.theoryCapoMode);
    const coreChords = [dia.chords[0].symbol, dia.chords[3].symbol, dia.chords[4].symbol, dia.chords[5].symbol];
    const capoSugs = Analyzer ? Analyzer.suggestCapoPositions(coreChords, state.theoryCapoRoot, state.theoryCapoMode) : [];

    const capoGrid = $('th-capo-results-grid');
    if (capoGrid) {
      capoGrid.innerHTML = '';
      capoSugs.forEach((cp, idx) => {
        const card = document.createElement('div');
        card.className = 'fc-surface-inset';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '6px';
        if (idx === 0) card.style.borderColor = 'var(--success)';

        const hdr = document.createElement('div');
        hdr.className = 'fc-flex-between';
        const tEl = document.createElement('strong');
        tEl.textContent = cp.capo === 0 ? 'Capo 0' : `Capo ${cp.capo}`;
        const badge = document.createElement('span');
        badge.className = `fc-badge${idx === 0 ? ' fc-badge-success' : ''}`;
        badge.textContent = `${state.lang === 'vi' ? 'Bộ' : 'Key'} ${cp.shapeKeySymbol}`;
        hdr.appendChild(tEl);
        hdr.appendChild(badge);

        const chLine = document.createElement('div');
        chLine.className = 'fc-mono';
        chLine.style.fontSize = '13px';
        chLine.textContent = cp.shapeChords.join(' – ');

        const jamBtn = document.createElement('button');
        jamBtn.type = 'button';
        jamBtn.className = 'fc-btn fc-btn-sm';
        jamBtn.textContent = state.lang === 'vi' ? 'Đệm Bộ Này' : 'Jam Shapes';
        jamBtn.addEventListener('click', () => {
          stopAllClocks();
          state.jamChords = cp.shapeChords.map((s) => Data.resolveChordForSymbol(s).id);
          state.jamCapo = cp.capo;
          state.jamActiveBar = 0;
          switchTab('jam');
        });

        card.appendChild(hdr);
        card.appendChild(chLine);
        card.appendChild(jamBtn);
        capoGrid.appendChild(card);
      });
    }

    const progGrid = $('th-progressions-grid');
    if (progGrid) {
      progGrid.innerHTML = '';
      Data.THEORY_PROGRESSIONS.forEach((tp) => {
        const keyDia = Data.getKeyDiatonicChords(tp.defaultRootPc, tp.mode);
        const romanMap = {};
        keyDia.chords.forEach((c) => {
          romanMap[c.roman] = c.symbol;
        });
        if (keyDia.harmonicV7) romanMap['V7'] = keyDia.harmonicV7.symbol;
        const resolvedChords = tp.romans.map((r) => romanMap[r] || keyDia.chords[0].symbol);

        const card = document.createElement('div');
        card.className = 'fc-surface-inset';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '8px';

        const title = document.createElement('strong');
        title.textContent = state.lang === 'vi' ? tp.nameVi : tp.nameEn;

        const desc = document.createElement('p');
        desc.className = 'fc-muted';
        desc.style.margin = '0';
        desc.textContent = state.lang === 'vi' ? tp.descVi : tp.descEn;

        const chordBadge = document.createElement('div');
        chordBadge.className = 'fc-mono';
        chordBadge.style.fontSize = '13px';
        chordBadge.style.color = 'var(--primary)';
        chordBadge.textContent = resolvedChords.join(' – ');

        const btnRow = document.createElement('div');
        btnRow.className = 'fc-flex-row';

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'fc-btn fc-btn-sm';
        playBtn.textContent = state.lang === 'vi' ? 'Nghe Thử' : 'Preview';
        playBtn.addEventListener('click', () => {
          const ctx = audio.ensureContext();
          const now = ctx ? ctx.currentTime : 0;
          const tuning = Data.TUNINGS[state.tuningId];
          resolvedChords.slice(0, 4).forEach((sym, i) => {
            const ch = Data.resolveChordForSymbol(sym);
            audio.strumChord(ch.voicings[0].frets, tuning.midi, { time: now + i * 0.72, direction: 'down', gain: 0.65 });
          });
        });

        const jamBtn = document.createElement('button');
        jamBtn.type = 'button';
        jamBtn.className = 'fc-btn fc-btn-sm fc-btn-primary';
        jamBtn.textContent = t('anSendJam');
        jamBtn.addEventListener('click', () => sendSongToJam(resolvedChords, tp.defaultRootPc, tp.mode, tp.bpm));

        btnRow.appendChild(playBtn);
        btnRow.appendChild(jamBtn);

        card.appendChild(title);
        card.appendChild(desc);
        card.appendChild(chordBadge);
        card.appendChild(btnRow);
        progGrid.appendChild(card);
      });
    }
  }

  function highlightDegreeLabCard(activeIdx) {
    const grid = $('th-deg-cards-grid');
    if (!grid) return;
    grid.querySelectorAll('.fc-deg-card').forEach((card, idx) => {
      card.classList.toggle('is-playing', idx === activeIdx);
    });
  }

  function renderTheoryDegreeLab() {
    const isVi = state.lang === 'vi';
    const sel = $('th-deg-key-select');
    if (sel) sel.value = state.theoryDegKey;

    const { rootPc, mode } = parseEarKeyPref(state.theoryDegKey);
    const dia = Data.getKeyDiatonicChords(rootPc, mode);
    const tonicSym = dia.chords[0].symbol;
    const tonicRoman = mode === 'minor' ? 'i' : 'I';

    const cadBtn = $('th-deg-cadence-btn');
    if (cadBtn) {
      cadBtn.textContent = mode === 'minor'
        ? (isVi ? `Nghe Chuẩn Chủ Âm (${tonicSym}–${romanToSymbolInDia('iv', dia)}–${romanToSymbolInDia('V7', dia)}–${tonicSym})` : 'Play Key Anchor (i–iv–V7–i)')
        : (isVi ? `Nghe Chuẩn Chủ Âm (${tonicSym}–${romanToSymbolInDia('IV', dia)}–${romanToSymbolInDia('V', dia)}–${tonicSym})` : 'Play Key Anchor (I–IV–V–I)');
    }

    const grid = $('th-deg-cards-grid');
    if (!grid || !Data.DEGREE_EAR_PROFILES) return;
    grid.innerHTML = '';

    const profiles = Data.DEGREE_EAR_PROFILES[mode] || Data.DEGREE_EAR_PROFILES.major;
    profiles.forEach((p, idx) => {
      const chordSym = romanToSymbolInDia(p.roman, dia);
      const card = document.createElement('div');
      card.id = `th-deg-card-${idx}`;
      card.className = 'fc-deg-card';

      const body = document.createElement('div');
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.gap = '6px';

      const hdr = document.createElement('div');
      hdr.className = 'fc-flex-between';
      const title = document.createElement('strong');
      title.style.fontSize = '17px';
      title.style.color = 'var(--primary)';
      title.textContent = `${p.roman} · ${chordSym}`;

      const qBadge = document.createElement('span');
      qBadge.className = `fc-badge ${getFnBadgeClass(p.role)}`;
      qBadge.textContent = isVi ? p.qualityVi : p.qualityEn;
      hdr.appendChild(title);
      hdr.appendChild(qBadge);

      const feel = document.createElement('p');
      feel.style.margin = '2px 0 0';
      feel.style.fontSize = '13px';
      feel.textContent = isVi ? p.feelVi : p.feelEn;

      const cue = document.createElement('p');
      cue.className = 'fc-muted';
      cue.style.margin = '0';
      cue.style.fontSize = '12px';
      cue.textContent = `${isVi ? 'Bắt gặp:' : 'Cue:'} ${isVi ? p.cueVi : p.cueEn}`;

      const bass = document.createElement('p');
      bass.className = 'fc-muted';
      bass.style.margin = '0';
      bass.style.fontSize = '12px';
      bass.textContent = isVi ? p.bassStepVi : p.bassStepEn;

      body.appendChild(hdr);
      body.appendChild(feel);
      body.appendChild(cue);
      body.appendChild(bass);

      const actions = document.createElement('div');
      actions.className = 'fc-flex-row';

      const pairBtn = document.createElement('button');
      pairBtn.type = 'button';
      pairBtn.id = `th-deg-pair-${idx}`;
      pairBtn.className = 'fc-btn fc-btn-sm';
      pairBtn.textContent = idx === 0
        ? (isVi ? `Nghe ${tonicSym} (${tonicRoman})` : `Hear ${tonicSym} (${tonicRoman})`)
        : (isVi ? `Nghe ${tonicRoman} → ${p.roman} (${chordSym})` : `Hear ${tonicRoman} → ${p.roman}`);
      pairBtn.addEventListener('click', () => {
        highlightDegreeLabCard(idx);
        const seq = idx === 0 ? [tonicSym] : [tonicSym, chordSym];
        playChordSequenceWithTimers(seq, state.degreeLabTimers, {
          stepMs: 820,
          onDone: () => highlightDegreeLabCard(-1)
        });
      });

      const demoBtn = document.createElement('button');
      demoBtn.type = 'button';
      demoBtn.id = `th-deg-demo-${idx}`;
      demoBtn.className = 'fc-btn fc-btn-sm';
      demoBtn.textContent = `${isVi ? 'Mẫu' : 'Sample'}: ${p.demoRomans.join('–')}`;
      demoBtn.addEventListener('click', () => {
        highlightDegreeLabCard(idx);
        const seq = p.demoRomans.map((r) => romanToSymbolInDia(r, dia));
        playChordSequenceWithTimers(seq, state.degreeLabTimers, {
          stepMs: 740,
          onDone: () => highlightDegreeLabCard(-1)
        });
      });

      actions.appendChild(pairBtn);
      actions.appendChild(demoBtn);
      card.appendChild(body);
      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  function renderTheoryGuides() {
    renderTheoryDegreeLab();
    const grid = $('th-guides-grid');
    if (!grid) return;
    grid.innerHTML = '';
    Data.THEORY_GUIDES.forEach((g) => {
      const card = document.createElement('article');
      card.className = 'fc-card';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.gap = '10px';

      const h3 = document.createElement('h3');
      h3.className = 'fc-section-title';
      h3.style.margin = '0';
      h3.style.color = 'var(--primary)';
      h3.textContent = state.lang === 'vi' ? g.titleVi : g.titleEn;

      const sum = document.createElement('p');
      sum.style.margin = '0';
      sum.textContent = state.lang === 'vi' ? g.summaryVi : g.summaryEn;

      const ul = document.createElement('ul');
      ul.style.margin = '0';
      ul.style.paddingLeft = '18px';
      ul.style.fontSize = '13px';
      const bullets = state.lang === 'vi' ? g.bulletsVi : g.bulletsEn;
      bullets.forEach((b) => {
        const li = document.createElement('li');
        li.style.marginBottom = '5px';
        li.textContent = b;
        ul.appendChild(li);
      });

      card.appendChild(h3);
      card.appendChild(sum);
      card.appendChild(ul);
      grid.appendChild(card);
    });
  }

  function renderTheoryTab() {
    const sub = state.theorySubMode;
    ['cof', 'builder', 'capo', 'guides'].forEach((m) => {
      const btn = $(`th-sub-${m}`);
      const view = $(`theory-${m}-view`);
      if (btn) btn.classList.toggle('is-selected', sub === m);
      if (view) view.classList.toggle('fc-hidden', sub !== m);
    });

    if (sub === 'cof') renderTheoryCof();
    else if (sub === 'builder') renderTheoryBuilder();
    else if (sub === 'capo') renderTheoryCapo();
    else renderTheoryGuides();
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Global header
    const langBtn = $('global-lang-btn');
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        state.lang = state.lang === 'vi' ? 'en' : 'vi';
        persistState();
        syncHeaderUI();
        renderActiveTab();
      });
    }

    const toneSel = $('global-tone-select');
    if (toneSel) {
      toneSel.addEventListener('change', () => {
        state.toneMode = toneSel.value;
        syncHeaderUI();
        persistState();
      });
    }

    const revSel = $('global-reverb-select');
    if (revSel) {
      revSel.addEventListener('change', () => {
        state.reverbMode = revSel.value;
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
        themeBtn.textContent = state.theme === 'light' ? t('btnDarkMode') : t('btnLightMode');
      };
      applyStandaloneTheme();
      themeBtn.addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        applyStandaloneTheme();
        persistState();
        window.dispatchEvent(new Event('themechange'));
      });
    }

    // Tab switching (8 tabs)
    ['learn', 'analyzer', 'theory', 'chords', 'jam', 'fretboard', 'tuner', 'drills'].forEach((id) => {
      const btn = $(`tab-btn-${id}`);
      if (btn) btn.addEventListener('click', () => switchTab(id));
    });

    // Analyzer controls
    ['audio', 'youtube', 'mic', 'text'].forEach((m) => {
      const b = $(`an-sub-${m}`);
      if (b) {
        b.addEventListener('click', () => {
          if (m !== 'audio') pauseAnalyzerPlayback();
          if (m !== 'mic' && state.analyzerMicActive && songListener) songListener.stop();
          if (m !== 'youtube' && state.ytCaptureActive && ytListener) ytListener.stop();
          if (m !== 'text') stopAutoScroll();
          state.analyzerSubMode = m;
          renderAnalyzerTab();
        });
      }
    });

    const fileInput = $('analyzer-file-input');
    const chooseBtn = $('analyzer-choose-btn');
    const dropzone = $('analyzer-dropzone');
    if (chooseBtn && fileInput) {
      chooseBtn.addEventListener('click', () => fileInput.click());
    }
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) handleAudioFileUpload(f);
      });
    }
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('is-dragover');
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleAudioFileUpload(f);
      });
    }

    if ($('an-play-btn')) $('an-play-btn').addEventListener('click', startAnalyzerPlayback);
    if ($('an-restart-btn')) {
      $('an-restart-btn').addEventListener('click', () => {
        seekAnalyzerTo(0);
        if (!state.analyzerIsPlaying) startAnalyzerPlayback();
      });
    }
    if ($('an-speed-select')) {
      $('an-speed-select').addEventListener('change', (e) => {
        state.analyzerPlaybackRate = Number(e.target.value) || 1;
        if (state.analyzerIsPlaying) {
          pauseAnalyzerPlayback();
          startAnalyzerPlayback();
        } else {
          updateAnalyzerTransportUI();
        }
      });
    }
    if ($('an-loop-a-btn')) {
      $('an-loop-a-btn').addEventListener('click', () => {
        if (!state.analyzerAudioRes) return;
        const cur = getAnalyzerPlaybackTime();
        state.analyzerLoopA = cur;
        if (state.analyzerLoopB !== null && state.analyzerLoopB <= cur + 0.3) {
          state.analyzerLoopB = null;
        }
        renderAnalyzerLiveVisuals();
        updateAnalyzerTransportUI();
      });
    }
    if ($('an-loop-b-btn')) {
      $('an-loop-b-btn').addEventListener('click', () => {
        if (!state.analyzerAudioRes) return;
        const dur = state.analyzerAudioRes.durationSec;
        const cur = getAnalyzerPlaybackTime();
        if (state.analyzerLoopA === null) state.analyzerLoopA = 0;
        state.analyzerLoopB = cur > state.analyzerLoopA + 0.3 ? cur : Math.min(dur, state.analyzerLoopA + 1.0);
        renderAnalyzerLiveVisuals();
        updateAnalyzerTransportUI();
      });
    }
    if ($('an-loop-clear-btn')) {
      $('an-loop-clear-btn').addEventListener('click', () => {
        state.analyzerLoopA = null;
        state.analyzerLoopB = null;
        renderAnalyzerLiveVisuals();
        updateAnalyzerTransportUI();
      });
    }
    if ($('an-capo-select')) {
      $('an-capo-select').addEventListener('change', (e) => {
        state.analyzerCapo = Number(e.target.value) || 0;
        renderAnalyzerAudioResults();
      });
    }
    if ($('an-sensitivity-select')) {
      $('an-sensitivity-select').addEventListener('change', (e) => {
        state.analyzerSensitivity = e.target.value === 'fast' ? 'fast' : 'standard';
        reanalyzeCurrentAudio();
      });
    }
    if ($('an-vocal-reduce-btn')) {
      $('an-vocal-reduce-btn').addEventListener('click', () => {
        state.analyzerVocalReduce = !state.analyzerVocalReduce;
        $('an-vocal-reduce-btn').classList.toggle('is-selected', state.analyzerVocalReduce);
        reanalyzeCurrentAudio();
      });
    }
    if ($('an-vocab-select')) {
      $('an-vocab-select').addEventListener('change', (e) => {
        state.analyzerVocabulary = e.target.value === 'extended' ? 'extended' : 'standard';
        reanalyzeCurrentAudio();
      });
    }
    if ($('an-beatsync-btn')) {
      $('an-beatsync-btn').addEventListener('click', () => {
        state.analyzerBeatSync = !state.analyzerBeatSync;
        $('an-beatsync-btn').classList.toggle('is-selected', state.analyzerBeatSync);
        reanalyzeCurrentAudio();
      });
    }
    if ($('an-ai-toggle-btn')) {
      $('an-ai-toggle-btn').addEventListener('click', () => {
        if (state.analyzerOnnxLoaded && state.analyzerUseOnnx) {
          unloadAnalyzerOnnxModel();
        } else {
          const urlInp = $('an-onnx-url');
          const url = (urlInp && urlInp.value ? urlInp.value : state.analyzerOnnxUrl || './models/btc_chord_int8.onnx').trim();
          state.analyzerOnnxUrl = url;
          loadAnalyzerOnnxModel(url, url.split('/').pop() || 'btc_chord_int8.onnx');
        }
      });
    }
    if ($('an-tl-view-grid')) {
      $('an-tl-view-grid').addEventListener('click', () => {
        state.analyzerTimelineView = 'grid';
        renderAnalyzerAudioResults();
      });
    }
    if ($('an-tl-view-strip')) {
      $('an-tl-view-strip').addEventListener('click', () => {
        state.analyzerTimelineView = 'strip';
        renderAnalyzerAudioResults();
      });
    }
    if ($('an-onnx-load-url-btn')) {
      $('an-onnx-load-url-btn').addEventListener('click', () => {
        const urlInp = $('an-onnx-url');
        const url = (urlInp && urlInp.value ? urlInp.value : state.analyzerOnnxUrl).trim();
        if (!url) return;
        state.analyzerOnnxUrl = url;
        loadAnalyzerOnnxModel(url, url.split('/').pop() || 'model.onnx');
      });
    }
    if ($('an-onnx-file-input')) {
      $('an-onnx-file-input').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const buf = await file.arrayBuffer();
        loadAnalyzerOnnxModel(buf, file.name);
        e.target.value = '';
      });
    }
    if ($('an-onnx-disable-btn')) {
      $('an-onnx-disable-btn').addEventListener('click', () => {
        unloadAnalyzerOnnxModel();
      });
    }
    if ($('an-send-jam-btn')) {
      $('an-send-jam-btn').addEventListener('click', () => {
        const r = state.analyzerAudioRes;
        if (!r) return;
        const capo = Number(state.analyzerCapo) || 0;
        const list = r.segments
          .filter((s) => s.symbol !== 'N')
          .map((s) => (capo > 0 ? Analyzer.transposeSingleChord(s.symbol, 12 - capo, r.key.preferFlats) : s.symbol));
        sendSongToJam(list, r.key.rootPc, r.key.mode, r.bpm);
        if (capo > 0) {
          state.jamCapo = capo;
          renderJamStage();
        }
      });
    }
    if ($('an-send-fb-btn')) {
      $('an-send-fb-btn').addEventListener('click', () => {
        const r = state.analyzerAudioRes;
        if (r) sendKeyToFretboard(r.key.rootPc, r.key.mode);
      });
    }
    if ($('an-export-sheet-btn')) {
      $('an-export-sheet-btn').addEventListener('click', exportAnalyzerToChordSheet);
    }

    // YouTube URL & Live Tab Capture controls
    if ($('an-yt-url')) {
      $('an-yt-url').addEventListener('input', (e) => {
        state.ytUrlInput = e.target.value;
      });
      $('an-yt-url').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          loadYouTubeUrl();
        }
      });
    }
    if ($('an-yt-load-btn')) $('an-yt-load-btn').addEventListener('click', loadYouTubeUrl);
    if ($('an-yt-paste-btn')) {
      $('an-yt-paste-btn').addEventListener('click', async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const clip = await navigator.clipboard.readText();
            if (clip) {
              state.ytUrlInput = clip.trim();
              if ($('an-yt-url')) $('an-yt-url').value = state.ytUrlInput;
              loadYouTubeUrl();
            }
          }
        } catch (_) {}
      });
    }
    if ($('an-yt-capture-btn')) {
      $('an-yt-capture-btn').addEventListener('click', () => toggleYouTubeCapture('tab'));
    }
    if ($('an-yt-mic-btn')) {
      $('an-yt-mic-btn').addEventListener('click', () => toggleYouTubeCapture('mic'));
    }
    if ($('an-yt-finalize-btn')) {
      $('an-yt-finalize-btn').addEventListener('click', finalizeYouTubeCapture);
    }
    if ($('an-yt-reset-btn')) {
      $('an-yt-reset-btn').addEventListener('click', () => {
        if (ytListener) {
          if (state.ytCaptureActive) ytListener.stop();
          ytListener.resetHistory();
        }
        state.ytCaptureActive = false;
        state.ytCaptureSource = '';
        state.ytLiveData = null;
        renderAnalyzerYoutubeMetrics();
      });
    }
    if ($('an-yt-hac-search-btn')) {
      $('an-yt-hac-search-btn').addEventListener('click', () => {
        if (!Analyzer) return;
        const url = Analyzer.buildHopAmChuanSearchUrl(state.ytTitle || state.ytVideoId || '');
        if (typeof window !== 'undefined' && typeof window.open === 'function') {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      });
    }
    if ($('an-yt-go-hac-btn')) {
      $('an-yt-go-hac-btn').addEventListener('click', () => {
        if (state.ytCaptureActive && ytListener) ytListener.stop();
        state.analyzerSubMode = 'text';
        state.hacQuery = Analyzer ? Analyzer.cleanSongTitleForSearch(state.ytTitle || '') : '';
        if (state.ytTitle) state.songTitleInput = Analyzer ? Analyzer.cleanSongTitleForSearch(state.ytTitle) : state.ytTitle;
        renderAnalyzerTab();
      });
    }
    if ($('an-yt-send-jam-btn')) {
      $('an-yt-send-jam-btn').addEventListener('click', () => {
        const d = state.ytLiveData;
        if (!d || !d.chordHistory || !d.chordHistory.length || !d.keyInfo || !d.keyInfo.key) return;
        sendSongToJam(
          d.chordHistory.map((h) => h.symbol),
          d.keyInfo.key.rootPc,
          d.keyInfo.key.mode,
          92
        );
      });
    }
    if ($('an-yt-send-fb-btn')) {
      $('an-yt-send-fb-btn').addEventListener('click', () => {
        const d = state.ytLiveData;
        if (d && d.keyInfo && d.keyInfo.key) {
          sendKeyToFretboard(d.keyInfo.key.rootPc, d.keyInfo.key.mode);
        }
      });
    }
    if ($('an-server-url')) {
      $('an-server-url').addEventListener('change', normalizeCompanionBaseUrl);
    }
    if ($('an-server-ping-btn')) $('an-server-ping-btn').addEventListener('click', pingCompanionServer);
    if ($('an-yt-server-analyze-btn')) {
      $('an-yt-server-analyze-btn').addEventListener('click', analyzeYouTubeViaCompanion);
    }

    // Mic listener controls
    if ($('an-mic-btn')) {
      $('an-mic-btn').addEventListener('click', async () => {
        if (!songListener) return;
        if (state.ytCaptureActive && ytListener) ytListener.stop();
        if (state.analyzerMicActive) songListener.stop();
        else await songListener.start();
      });
    }
    if ($('an-mic-reset-btn')) {
      $('an-mic-reset-btn').addEventListener('click', () => {
        if (songListener) songListener.resetHistory();
        state.analyzerMicData = null;
        renderAnalyzerMic();
      });
    }

    // HopAmChuan & Songbook & Interactive Chord Sheet controls
    if ($('an-hac-query')) {
      $('an-hac-query').addEventListener('input', (e) => {
        state.hacQuery = e.target.value;
      });
      $('an-hac-query').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          searchHopAmChuan();
        }
      });
    }
    if ($('an-hac-search-btn')) $('an-hac-search-btn').addEventListener('click', searchHopAmChuan);
    if ($('an-hac-import-btn')) $('an-hac-import-btn').addEventListener('click', importHopAmChuanUrl);
    if ($('an-text-paste-btn')) {
      $('an-text-paste-btn').addEventListener('click', async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const txt = await navigator.clipboard.readText();
            if (txt && txt.trim()) {
              state.analyzerTextInput = txt;
              state.analyzerTextTranspose = 0;
              state.txtSelectedChord = '';
              if ($('analyzer-text-input')) $('analyzer-text-input').value = txt;
              analyzeCurrentChordText();
              renderAnalyzerText();
              return;
            }
          }
        } catch (_) {}
        state.hacStatus =
          state.lang === 'vi'
            ? 'Trình duyệt chặn đọc Clipboard tự động — hãy nhấn Ctrl+V (Cmd+V) trực tiếp vào khung soạn thảo bên dưới.'
            : 'Clipboard read blocked by browser — press Ctrl+V (Cmd+V) directly inside the text box below.';
        const stEl = $('an-hac-status');
        if (stEl) stEl.textContent = state.hacStatus;
      });
    }
    if ($('an-song-title-input')) {
      $('an-song-title-input').addEventListener('input', (e) => {
        state.songTitleInput = e.target.value;
      });
    }
    if ($('an-song-save-btn')) $('an-song-save-btn').addEventListener('click', saveCurrentSongToSongbook);

    if ($('an-autoscroll-btn')) $('an-autoscroll-btn').addEventListener('click', toggleAutoScroll);
    if ($('an-autoscroll-speed')) {
      $('an-autoscroll-speed').addEventListener('change', (e) => {
        state.autoScrollSpeed = Number(e.target.value) || 1;
      });
    }

    if ($('analyzer-text-input')) {
      $('analyzer-text-input').addEventListener('input', (e) => {
        state.analyzerTextInput = e.target.value;
      });
    }
    if ($('an-text-analyze-btn')) {
      $('an-text-analyze-btn').addEventListener('click', () => {
        analyzeCurrentChordText();
        renderAnalyzerText();
      });
    }
    if ($('an-tr-down-btn')) {
      $('an-tr-down-btn').addEventListener('click', () => {
        state.analyzerTextTranspose -= 1;
        state.txtSelectedChord = '';
        analyzeCurrentChordText();
        renderAnalyzerText();
      });
    }
    if ($('an-tr-up-btn')) {
      $('an-tr-up-btn').addEventListener('click', () => {
        state.analyzerTextTranspose += 1;
        state.txtSelectedChord = '';
        analyzeCurrentChordText();
        renderAnalyzerText();
      });
    }
    if ($('an-tr-reset-btn')) {
      $('an-tr-reset-btn').addEventListener('click', () => {
        state.analyzerTextTranspose = 0;
        state.txtSelectedChord = '';
        analyzeCurrentChordText();
        renderAnalyzerText();
      });
    }
    if ($('an-text-copy-btn')) {
      $('an-text-copy-btn').addEventListener('click', async () => {
        const txt =
          state.analyzerTextRes && state.analyzerTextRes._previewText
            ? state.analyzerTextRes._previewText
            : state.analyzerTextInput;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(txt);
          }
        } catch (_) {}
        const btn = $('an-text-copy-btn');
        if (btn) {
          btn.textContent = t('anTextCopied');
          setTimeout(() => {
            btn.textContent = t('anTextCopy');
          }, 1400);
        }
      });
    }
    if ($('an-txt-send-jam-btn')) {
      $('an-txt-send-jam-btn').addEventListener('click', () => {
        const r = state.analyzerTextRes;
        if (!r || !r.ok) return;
        sendSongToJam(r.analyzedChords.map((c) => c.symbol), r.key.rootPc, r.key.mode, 90);
        if (r.sheet && r.sheet.meta && r.sheet.meta.suggestedPatternId) {
          loadJamPattern(r.sheet.meta.suggestedPatternId);
          renderJamTab();
        }
      });
    }
    if ($('an-txt-send-fb-btn')) {
      $('an-txt-send-fb-btn').addEventListener('click', () => {
        const r = state.analyzerTextRes;
        if (r && r.ok) sendKeyToFretboard(r.key.rootPc, r.key.mode);
      });
    }

    // Music Theory controls
    ['cof', 'builder', 'capo', 'guides'].forEach((m) => {
      const b = $(`th-sub-${m}`);
      if (b) {
        b.addEventListener('click', () => {
          state.theorySubMode = m;
          renderTheoryTab();
        });
      }
    });
    if ($('th-root-select')) {
      $('th-root-select').addEventListener('change', (e) => {
        state.theoryRoot = Number(e.target.value);
        state.theorySelectedChordIdx = 0;
        renderTheoryCof();
      });
    }
    if ($('th-mode-major')) {
      $('th-mode-major').addEventListener('click', () => {
        state.theoryMode = 'major';
        state.theorySelectedChordIdx = 0;
        renderTheoryCof();
      });
    }
    if ($('th-mode-minor')) {
      $('th-mode-minor').addEventListener('click', () => {
        state.theoryMode = 'minor';
        state.theorySelectedChordIdx = 0;
        renderTheoryCof();
      });
    }
    if ($('th-jam-key-btn')) {
      $('th-jam-key-btn').addEventListener('click', () => {
        const dia = Data.getKeyDiatonicChords(state.theoryRoot, state.theoryMode);
        const prog =
          state.theoryMode === 'minor'
            ? [dia.chords[0].symbol, dia.chords[5].symbol, dia.chords[2].symbol, dia.chords[6].symbol]
            : [dia.chords[0].symbol, dia.chords[4].symbol, dia.chords[5].symbol, dia.chords[3].symbol];
        sendSongToJam(prog, state.theoryRoot, state.theoryMode, 92);
      });
    }
    if ($('th-fb-key-btn')) {
      $('th-fb-key-btn').addEventListener('click', () => sendKeyToFretboard(state.theoryRoot, state.theoryMode));
    }

    if ($('th-bld-root-select')) {
      $('th-bld-root-select').addEventListener('change', (e) => {
        state.theoryBuilderRoot = Number(e.target.value);
        renderTheoryBuilder();
      });
    }
    if ($('th-bld-quality-select')) {
      $('th-bld-quality-select').addEventListener('change', (e) => {
        state.theoryBuilderQuality = e.target.value;
        renderTheoryBuilder();
      });
    }
    const playBuilderChord = (direction) => {
      const formulaObj = Data.CHORD_FORMULAS.find((f) => f.id === state.theoryBuilderQuality) || Data.CHORD_FORMULAS[0];
      const preferFlats = [1, 3, 5, 8, 10].includes(state.theoryBuilderRoot);
      const sym = Data.getNoteName(state.theoryBuilderRoot, preferFlats) + formulaObj.suffix;
      const ch = Data.resolveChordForSymbol(sym);
      audio.strumChord(ch.voicings[0].frets, Data.TUNINGS[state.tuningId].midi, { direction });
    };
    if ($('th-bld-strum-btn')) $('th-bld-strum-btn').addEventListener('click', () => playBuilderChord('down'));
    if ($('th-bld-arp-btn')) $('th-bld-arp-btn').addEventListener('click', () => playBuilderChord('arpeggio'));

    if ($('th-capo-key-select')) {
      $('th-capo-key-select').addEventListener('change', (e) => {
        state.theoryCapoRoot = Number(e.target.value);
        renderTheoryCapo();
      });
    }
    if ($('th-capo-mode-select')) {
      $('th-capo-mode-select').addEventListener('change', (e) => {
        state.theoryCapoMode = e.target.value;
        renderTheoryCapo();
      });
    }

    const openEarDegreesForKey = (keySpec) => {
      const keySel = $('ear-key-select');
      if (keySel && !Array.from(keySel.options).some((o) => o.value === keySpec)) {
        const parsed = parseEarKeyPref(keySpec);
        const opt = document.createElement('option');
        opt.value = keySpec;
        opt.textContent = formatKeyName(parsed.rootPc, parsed.mode);
        keySel.insertBefore(opt, keySel.options[keySel.options.length - 1] || null);
      }
      state.drillsSubMode = 'ear';
      state.earMode = 'degrees';
      state.earKeyPref = keySpec;
      nextEarQuestion(false);
      switchTab('drills');
    };

    if ($('th-cof-practice-deg-btn')) {
      $('th-cof-practice-deg-btn').addEventListener('click', () => {
        const spec = `${state.theoryRoot}:${state.theoryMode === 'minor' ? 'minor' : 'major'}`;
        state.theoryDegKey = spec;
        openEarDegreesForKey(spec);
      });
    }
    if ($('th-deg-key-select')) {
      $('th-deg-key-select').addEventListener('change', (e) => {
        state.theoryDegKey = e.target.value;
        renderTheoryDegreeLab();
      });
    }
    if ($('th-deg-cadence-btn')) {
      $('th-deg-cadence-btn').addEventListener('click', () => {
        const { rootPc, mode } = parseEarKeyPref(state.theoryDegKey);
        const dia = Data.getKeyDiatonicChords(rootPc, mode);
        const seq = mode === 'minor'
          ? [dia.chords[0].symbol, romanToSymbolInDia('iv', dia), romanToSymbolInDia('V7', dia), dia.chords[0].symbol]
          : [dia.chords[0].symbol, romanToSymbolInDia('IV', dia), romanToSymbolInDia('V', dia), dia.chords[0].symbol];
        playChordSequenceWithTimers(seq, state.degreeLabTimers, { stepMs: 740 });
      });
    }
    if ($('th-deg-practice-btn')) {
      $('th-deg-practice-btn').addEventListener('click', () => {
        openEarDegreesForKey(state.theoryDegKey);
      });
    }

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
    if ($('jam-countin-btn')) {
      $('jam-countin-btn').addEventListener('click', () => {
        state.jamCountIn = !state.jamCountIn;
        $('jam-countin-btn').classList.toggle('is-selected', state.jamCountIn);
        persistState();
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
        state.jamNotes = state.lang === 'vi'
          ? 'Vòng hợp âm tự chọn — nhấp vào ô nhịp để nghe thử hoặc chuyển nhanh.'
          : 'Custom chord progression — click any bar to preview or jump.';
        renderJamTab();
      });
    }
    if ($('jam-clear-custom-btn')) {
      $('jam-clear-custom-btn').addEventListener('click', () => {
        state.jamChords = ['G'];
        state.jamActiveBar = 0;
        state.jamNotes = state.lang === 'vi'
          ? 'Vòng hợp âm tự chọn — thêm hợp âm để tạo vòng lặp riêng.'
          : 'Custom chord progression — add chords to build your loop.';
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
    if ($('drills-sub-theory')) {
      $('drills-sub-theory').addEventListener('click', () => {
        state.drillsSubMode = 'theory';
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
    if ($('ear-key-select')) {
      $('ear-key-select').addEventListener('change', (e) => {
        state.earKeyPref = e.target.value;
        nextEarQuestion(false);
      });
    }
    if ($('ear-play-primary-btn')) $('ear-play-primary-btn').addEventListener('click', () => playEarPrompt('primary'));
    if ($('ear-play-secondary-btn')) $('ear-play-secondary-btn').addEventListener('click', () => playEarPrompt('secondary'));
    if ($('ear-hint-btn')) $('ear-hint-btn').addEventListener('click', () => playEarPrompt('hint'));
    if ($('ear-next-btn')) $('ear-next-btn').addEventListener('click', () => nextEarQuestion(true));

    if ($('tq-mode-select')) {
      $('tq-mode-select').addEventListener('change', (e) => {
        state.tqMode = e.target.value;
        nextTheoryQuizQuestion(false);
      });
    }
    if ($('tq-play-btn')) $('tq-play-btn').addEventListener('click', playTheoryQuizPrompt);
    if ($('tq-next-btn')) $('tq-next-btn').addEventListener('click', () => nextTheoryQuizQuestion(true));

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        if (state.activeTab === 'jam') {
          e.preventDefault();
          toggleJamPlayback();
        } else if (state.activeTab === 'analyzer' && state.analyzerSubMode === 'audio' && state.analyzerAudioBuffer) {
          e.preventDefault();
          startAnalyzerPlayback();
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
