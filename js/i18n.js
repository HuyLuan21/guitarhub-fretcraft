(function (rootScope) {
  'use strict';

  const NOTE_VI = {
    C: 'Đô',
    'C#': 'Đô♯',
    Db: 'Rê♭',
    D: 'Rê',
    'D#': 'Rê♯',
    Eb: 'Mi♭',
    E: 'Mi',
    F: 'Fa',
    'F#': 'Fa♯',
    Gb: 'Sol♭',
    G: 'Sol',
    'G#': 'Sol♯',
    Ab: 'La♭',
    A: 'La',
    'A#': 'La♯',
    Bb: 'Si♭',
    B: 'Si'
  };

  const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const DICT = {
    vi: {
      brandSub: 'Học Guitar, Nhạc Lý & Dò Tone',
      lblTone: 'Âm sắc',
      toneAcoustic: 'Acoustic Dây Sắt',
      toneElectric: 'Electric Sạch',
      toneNylon: 'Nylon Cổ Điển',
      btnTuningPrefix: 'Dây',
      btnLeftHanded: 'Tay Trái',
      btnSoundOn: 'Bật Tiếng',
      btnMuted: 'Tắt Tiếng',
      lblVol: 'Âm lượng',
      btnLightMode: 'Nền Sáng',
      btnDarkMode: 'Nền Tối',

      // Main Tabs
      tabLearn: 'Lộ Trình',
      tabAnalyzer: 'Dò Tone & Hợp Âm',
      tabTheory: 'Nhạc Lý',
      tabChords: 'Hợp Âm',
      tabJam: 'Đệm Hát',
      tabFretboard: 'Cần Đàn',
      tabTuner: 'Lên Dây & Nhịp',
      tabDrills: 'Luyện Tập',

      // Learn Tab
      learnProgressTitle: 'Tiến Độ Luyện Tập',
      learnToday: 'Hôm nay',
      learnStreak: 'Chuỗi ngày',
      learnRoutineTitle: 'Bài Tập Hàng Ngày',
      routineStart: 'Bắt Đầu',
      routinePause: 'Tạm Dừng',
      routineNext: 'Tiếp',
      routineReset: 'Đặt Lại',
      routineOpenStudio: 'Mở Công Cụ',
      lessonsDoneSuffix: 'bài học',
      lessonCompleted: 'Đã Xong',
      lessonMarkDone: 'Đánh Dấu Xong',
      lessonDoneBadge: 'Hoàn Thành ✓',

      // Chords Tab
      chordsSubLibrary: 'Thư Viện Hợp Âm',
      chordsSubSwitch: 'Tập Chuyển Hợp Âm',
      chordsSearchLabel: 'Tìm 60+ Hợp Âm',
      chordsSearchPh: 'VD: Am, Fmaj7, Bm, Eb, Sus4...',
      catAll: 'Tất cả',
      catOpen: 'Thế mở',
      catBarre: 'Thế chặn',
      catSeventh: 'Bậc 7',
      catSusAdd: 'Sus/Add',
      catDim: 'Dim',
      catPower: 'Power',
      chordPluckHint: 'Nhấp vào từng dây trên sơ đồ để nghe âm từng dây',
      chordStrumDown: 'Quạt ↓',
      chordStrumUp: 'Quạt ↑',
      chordArpeggio: 'Rải Dây',
      chordTonesLabel: 'Cấu Tạo Nốt & Quãng',
      chordTipLabel: 'Mẹo Bấm Tay',
      switchPairTitle: 'Cặp Hợp Âm & Điểm Neo Ngón Tay',
      switchChordA: 'Hợp Âm A',
      switchChordB: 'Hợp Âm B',
      switchAnchorTitle: 'Phân Tích Ngón Neo (tô viền xanh lá)',
      switchStrumA: 'Nghe A',
      switchStrumB: 'Nghe B',
      switchDrillTitle: 'Thử Thách Chuyển 1 Phút',
      switchCount: 'Số lần',
      switchBest: 'Kỷ lục cá nhân',
      switchDrillStart: 'Bắt Đầu 60s',
      switchDrillPause: 'Tạm Dừng',
      switchDrillTap: '+1 Lần Chuyển (Space)',
      switchLoopTitle: 'Tự Động Đổi Hợp Âm Theo Nhịp',
      switchRampLabel: 'Tự tăng +5 BPM sau mỗi 4 ô nhịp',
      switchLoopStart: 'Chạy Tự Động',
      switchLoopStop: 'Dừng Tự Động',
      switchReady: 'Sẵn sàng tập chuyển hợp âm',

      // Jam Tab
      jamPlay: 'Chơi Đệm',
      jamPause: 'Tạm Dừng',
      jamLoop: 'Lặp lại',
      jamClick: 'Phách gõ',
      jamBuilder: 'Tùy chỉnh',
      jamAddBar: '+ Thêm ô nhịp',
      jamClear: 'Xóa',
      jamBarsTitle: 'Chuỗi Ô Nhịp Hợp Âm',
      jamPatternTitle: 'Điệu Quạt Chả / Rải',
      jamNowPlaying: 'Đang Chơi',
      jamUpNext: 'Sắp Tới',

      // Fretboard Tab
      fbPlayScale: 'Chạy Âm Giai ↑↓',
      fbStopScale: 'Dừng Chạy',
      fbOptions: 'Tùy chọn',
      fbLblNotes: 'Tên Nốt',
      fbLblIntervals: 'Quãng',
      fbLblDegrees: 'Bậc',
      fbSpeed: 'Tốc độ',
      fbClickedNote: 'Nốt đang bấm',
      fbClickPrompt: 'Nhấp phím đàn để nghe cao độ',
      fbLegend: 'Chú thích:',
      fbLegendRoot: 'Chủ âm (Root)',
      fbLegendChordTone: 'Nốt hợp âm',
      fbLegendScale: 'Nốt trong âm giai',

      // Tuner Tab
      tunerTitle: 'Máy Lên Dây Guitar (Chromatic)',
      tunerMicStart: 'Bật Micro Lên Dây',
      tunerMicStop: 'Tắt Micro',
      tunerRepeatRef: 'Lặp Lại Dây Mẫu',
      tunerRefLabel: 'Dây Chuẩn Tham Chiếu (nhấp hoặc bấm phím 6–1)',
      metroTitle: 'Máy Đếm Nhịp (Metronome)',
      metroTap: 'Gõ Nhịp (Tap)',
      metroTimeSig: 'Số Chỉ Nhịp',
      metroSubdiv: 'Chia Nhịp',
      metroStart: 'Bắt Đầu Đếm Nhịp',
      metroStop: 'Dừng Đếm Nhịp',

      // Drills Tab
      drillsSubFretboard: 'Đoán Nốt Cần Đàn',
      drillsSubEar: 'Luyện Tai Cảm Âm',
      drillsSubTheory: 'Đoán Tone & Nhạc Lý',
      quizScope: 'Phạm vi',
      quizStreak: 'Chuỗi đúng',
      quizBest: 'Kỷ lục',
      quizAcc: 'Độ chính xác',
      quizReplay: 'Nghe Lại Nốt',
      quizNext: 'Nốt Tiếp →',
      quizPerString: 'Độ chính xác theo từng dây',
      earPlayStrum: 'Nghe Quạt Hợp Âm',
      earPlayArp: 'Nghe Rải Từng Nốt',
      earPlayMelodic: 'Nghe Nối Tiếp (1 → 2)',
      earPlayHarmonic: 'Nghe Đồng Thời',
      earNext: 'Câu Tiếp →',

      // Theory Quiz
      tqTitle: 'Thử Thách Nghe & Nhận Diện Tone / Bậc Hợp Âm',
      tqDesc: 'Nghe vòng 4 hợp âm hoặc quan sát chuỗi hợp âm để xác định Tone chính (Giọng) hoặc bậc La Mã.',
      tqModeLabel: 'Chế độ hỏi',
      tqModeKey: 'Nghe Vòng Hợp Âm → Đoán Tone',
      tqModeRoman: 'Xem Hợp Âm & Tone → Đoán Bậc La Mã',
      tqPlayBtn: 'Nghe Vòng Hợp Âm',
      tqNextBtn: 'Câu Hỏi Mới →',
      tqPromptKey: 'Nghe vòng hợp âm và chọn đúng Tone (Giọng) của đoạn nhạc:',
      tqPromptRoman: 'Trong Tone {key}, hợp âm {chord} giữ bậc và chức năng nào?',
      tqCorrect: 'Chính xác!',
      tqWrong: 'Chưa đúng — đáp án là',

      // Analyzer Tab
      anSubAudio: 'Dò Từ File Nhạc / Bài Mẫu',
      anSubMic: 'Nghe Trực Tiếp Qua Micro',
      anSubText: 'Dò Từ Hợp Âm / Lời Bài Hát',
      anDropTitle: 'Kéo thả hoặc chọn file nhạc (MP3, WAV, M4A, OGG)',
      anDropSub: 'Xử lý 100% trên trình duyệt bằng thuật toán FFT Chromagram + Viterbi HMM — không gửi audio lên server.',
      anChooseFile: 'Chọn File Nhạc',
      anDemoLabel: 'Hoặc thử ngay bài guitar mẫu để kiểm tra độ chính xác:',
      anStatusIdle: 'Tải lên file nhạc hoặc bấm một bài mẫu để phân tích tone và hợp âm theo thời gian.',
      anStatusDecoding: 'Đang giải mã âm thanh và chạy FFT Chromagram + Viterbi HMM...',
      anStatusDone: 'Phân tích hoàn tất: {file} ({dur}s, {count} đoạn hợp âm).',
      anStatusErr: 'Không thể giải mã file âm thanh này. Hãy thử MP3, WAV hoặc bài mẫu.',
      anKeyMain: 'Tone Chính Phát Hiện',
      anKeyRel: 'Giọng Song Song',
      anBpmLabel: 'Nhịp Độ Ước Lượng',
      anCapoBest: 'Gợi Ý Kẹp Capo Dễ Đánh',
      anCandidatesTitle: 'Xác Suất Các Tone Ứng Viên',
      anPlayTrack: 'Phát Nhạc & Theo Dõi',
      anPauseTrack: 'Tạm Dừng Nhạc',
      anRestartTrack: 'Phát Từ Đầu',
      anCapoLabel: 'Thử Kẹp Capo',
      anSendJam: 'Chuyển Sang Đệm Hát',
      anSendFretboard: 'Mở Âm Giai Trên Cần Đàn',
      anWaveformTitle: 'Sóng Âm & Trục Thời Gian Hợp Âm (nhấp để tua)',
      anLiveChromaTitle: 'Phổ 12 Nốt Nhạc Trực Quan (Chromagram)',
      anCurrentChord: 'Hợp Âm Hiện Tại',
      anNextChord: 'Hợp Âm Tiếp Theo',
      anDiatonicInKey: 'Bộ 7 Hợp Âm Tự Nhiên Trong Tone Này',
      anTimelineTitle: 'Dòng Thời Gian Hợp Âm Phát Hiện',
      anMicTitle: 'Dò Tone & Hợp Âm Thời Gian Thực Qua Micro',
      anMicDesc: 'Đàn một hợp âm guitar hoặc mở loa bài hát gần micro. Thuật toán sẽ tích lũy phổ nốt để đoán hợp âm đang vang và tone tổng thể của bài.',
      anMicStart: 'Bắt Đầu Nghe Micro',
      anMicStop: 'Dừng Nghe Micro',
      anMicReset: 'Xóa Lịch Sử',
      anMicHistory: 'Lịch Sử Hợp Âm Đã Bắt Được',
      anTextTitle: 'Dán Hợp Âm Hoặc Lời Bài Hát Có Hợp Âm ([C]...)',
      anTextDesc: 'Hỗ trợ cả danh sách hợp âm thuần (C G Am F) lẫn định dạng Hợp Âm Chuẩn có ngoặc vuông [C]Lời [G]hát hoặc dòng hợp âm nằm trên lời.',
      anTextPh: 'Ví dụ:\n[Am]Ngày hôm qua [F]em bước đi\n[C]Để lại đây [G]những nỗi sầu...',
      anTextAnalyze: 'Phân Tích Tone & Bậc',
      anTextTranspose: 'Dịch Tone (Transpose)',
      anTextResetTr: 'Về Tone Gốc',
      anTextCopy: 'Chép Hợp Âm Đã Dịch',
      anTextCopied: 'Đã chép!',
      anRomanTitle: 'Phân Tích Bậc La Mã & Chức Năng Hòa Âm',
      anUniqueChords: 'Thế Tay Hợp Âm Trong Bài (nhấp để nghe)',
      anCapoTableTitle: 'Bảng Chọn Capo Đánh Thế Tay Mở Dễ Nhất',
      anPreviewTitle: 'Bản Xem Trước Sau Khi Dịch Tone',
      anBorrowedTag: 'Vay mượn ngoài giọng',
      anInKeyTag: 'Trong giọng',

      // Theory Tab
      thSubCof: 'Vòng Bậc 5 & Bộ Hợp Âm',
      thSubBuilder: 'Ghép Hợp Âm & Quãng',
      thSubCapo: 'Vòng Hòa Âm & Bảng Capo',
      thSubGuides: 'Cẩm Nang Nhạc Lý Guitar',
      thCofTitle: 'Vòng Bậc 5 Tương Tác (Circle of Fifths)',
      thCofHint: 'Vòng ngoài: Giọng Trưởng • Vòng trong: Giọng Thứ Song Song. Vùng tô màu nhẹ là 6 hợp âm hàng xóm luôn đi cùng nhau!',
      thScaleNotes: '7 Nốt Âm Giai',
      thKeySig: 'Hóa Biểu',
      thRelKey: 'Giọng Song Song',
      thFormula: 'Công Thức Cung',
      thDiatonicTitle: 'Bộ Hợp Âm Trong Giọng (Bấm Để Nghe & Xem Thế Tay)',
      thHarmonicV7Hint: 'Trong giọng thứ, bậc V7 (như E7 trong Am) thường dùng để tạo lực hút cực mạnh về chủ âm!',
      thBuilderTitle: 'Xây Dựng Hợp Âm Từ Nốt Gốc & Công Thức Quãng',
      thBuilderRoot: 'Nốt Gốc (Root)',
      thBuilderQuality: 'Loại Hợp Âm',
      thIntervalsTitle: 'Bảng 13 Quãng Nhạc Lý Cơ Bản Trên Cần Đàn (Bấm Để Nghe)',
      thProgTitle: '8 Vòng Hợp Âm Kinh Điển Theo Bậc La Mã',
      thCapoCalcTitle: 'Máy Tính Kẹp Capo & Chuyển Thế Tay Dễ',
      thCapoCalcKey: 'Tone Gốc Bài Hát',
      thGuidesTitle: 'Kiến Thức Nhạc Lý Guitar Cốt Lõi (4 Bước Nền Tảng)'
    },
    en: {
      brandSub: 'Guitar Learning, Music Theory & Song Key Finder',
      lblTone: 'Tone',
      toneAcoustic: 'Acoustic Steel',
      toneElectric: 'Electric Clean',
      toneNylon: 'Nylon Classical',
      btnTuningPrefix: 'Tuning',
      btnLeftHanded: 'Left-Handed',
      btnSoundOn: 'Sound On',
      btnMuted: 'Muted',
      lblVol: 'Vol',
      btnLightMode: 'Light Mode',
      btnDarkMode: 'Dark Mode',

      tabLearn: 'Learn',
      tabAnalyzer: 'Song Key Finder',
      tabTheory: 'Music Theory',
      tabChords: 'Chords',
      tabJam: 'Jam',
      tabFretboard: 'Fretboard',
      tabTuner: 'Tuner & Tempo',
      tabDrills: 'Drills',

      learnProgressTitle: 'Practice Progress',
      learnToday: "Today's Practice",
      learnStreak: 'Practice Streak',
      learnRoutineTitle: 'Guided Daily Routine',
      routineStart: 'Start Block',
      routinePause: 'Pause Timer',
      routineNext: 'Next',
      routineReset: 'Reset',
      routineOpenStudio: 'Open Studio',
      lessonsDoneSuffix: 'lessons',
      lessonCompleted: 'Completed',
      lessonMarkDone: 'Mark Complete',
      lessonDoneBadge: 'Completed ✓',

      chordsSubLibrary: 'Chord Library',
      chordsSubSwitch: 'Chord Switch Trainer',
      chordsSearchLabel: 'Search 60+ Chords',
      chordsSearchPh: 'e.g. Am, Fmaj7, Bm, Eb, Sus4...',
      catAll: 'All',
      catOpen: 'Open',
      catBarre: 'Barre',
      catSeventh: '7th',
      catSusAdd: 'Sus/Add',
      catDim: 'Dim',
      catPower: 'Power',
      chordPluckHint: 'Click any string line to pluck that single string',
      chordStrumDown: 'Strum ↓',
      chordStrumUp: 'Strum ↑',
      chordArpeggio: 'Arpeggiate',
      chordTonesLabel: 'Notes & Intervals',
      chordTipLabel: 'Technique Tip',
      switchPairTitle: 'Chord Pair & Anchor Finder',
      switchChordA: 'Chord A',
      switchChordB: 'Chord B',
      switchAnchorTitle: 'Anchor Finger Analysis (highlighted in green)',
      switchStrumA: 'Strum A',
      switchStrumB: 'Strum B',
      switchDrillTitle: '1-Minute Change Drill',
      switchCount: 'Count',
      switchBest: 'Personal Best',
      switchDrillStart: 'Start 60s Drill',
      switchDrillPause: 'Pause 60s',
      switchDrillTap: '+1 Change (Space)',
      switchLoopTitle: 'Timed Auto-Switch Loop',
      switchRampLabel: 'Auto-ramp +5 BPM every 4 bars',
      switchLoopStart: 'Start Auto-Switch',
      switchLoopStop: 'Stop Auto-Switch',
      switchReady: 'Ready for timed chord switching',

      jamPlay: 'Play Jam',
      jamPause: 'Pause Jam',
      jamLoop: 'Loop',
      jamClick: 'Click',
      jamBuilder: 'Builder',
      jamAddBar: '+ Add Bar',
      jamClear: 'Clear',
      jamBarsTitle: 'Progression Bars',
      jamPatternTitle: 'Strumming Pattern',
      jamNowPlaying: 'Now Playing',
      jamUpNext: 'Up Next',

      fbPlayScale: 'Play Scale ↑↓',
      fbStopScale: 'Stop Scale',
      fbOptions: 'Options',
      fbLblNotes: 'Notes',
      fbLblIntervals: 'Intervals',
      fbLblDegrees: 'Degrees',
      fbSpeed: 'Speed',
      fbClickedNote: 'Clicked Note',
      fbClickPrompt: 'Click any fret to hear pitch',
      fbLegend: 'Legend:',
      fbLegendRoot: 'Root',
      fbLegendChordTone: 'Chord Tone',
      fbLegendScale: 'Scale Note',

      tunerTitle: 'Chromatic Guitar Tuner',
      tunerMicStart: 'Start Microphone Tuner',
      tunerMicStop: 'Stop Microphone',
      tunerRepeatRef: 'Repeat Reference Tone',
      tunerRefLabel: 'Reference Strings (click or press keys 6–1)',
      metroTitle: 'Practice Metronome',
      metroTap: 'Tap Tempo',
      metroTimeSig: 'Time Signature',
      metroSubdiv: 'Subdivision',
      metroStart: 'Start Metronome',
      metroStop: 'Stop Metronome',

      drillsSubFretboard: 'Fretboard Note Quiz',
      drillsSubEar: 'Guitar Ear Trainer',
      drillsSubTheory: 'Key & Theory Quiz',
      quizScope: 'Scope',
      quizStreak: 'Streak',
      quizBest: 'Best',
      quizAcc: 'Accuracy',
      quizReplay: 'Replay Tone',
      quizNext: 'Next Note →',
      quizPerString: 'Per-String Accuracy',
      earPlayStrum: 'Play Strum',
      earPlayArp: 'Play Arpeggio',
      earPlayMelodic: 'Play Melodic (1 → 2)',
      earPlayHarmonic: 'Play Harmonic (Together)',
      earNext: 'New Question →',

      tqTitle: 'Song Key & Harmonic Function Challenge',
      tqDesc: 'Listen to a 4-chord progression or inspect the chords to identify the song key or Roman numeral function.',
      tqModeLabel: 'Question Mode',
      tqModeKey: 'Listen to Progression → Detect Key',
      tqModeRoman: 'Given Key & Chord → Identify Roman Numeral',
      tqPlayBtn: 'Play Progression',
      tqNextBtn: 'New Question →',
      tqPromptKey: 'Listen closely to the progression and pick its tonal key:',
      tqPromptRoman: 'In the key of {key}, what Roman numeral & role is {chord}?',
      tqCorrect: 'Correct!',
      tqWrong: 'Not quite — the answer is',

      anSubAudio: 'Audio File / Demo Tracks',
      anSubMic: 'Live Mic Listener',
      anSubText: 'Chord Sheet / Lyrics Parser',
      anDropTitle: 'Drop or select an audio file (MP3, WAV, M4A, OGG)',
      anDropSub: 'Runs 100% locally in your browser via FFT Chromagram + Viterbi HMM — your audio never leaves your device.',
      anChooseFile: 'Choose Audio File',
      anDemoLabel: 'Or analyze a built-in guitar track right away:',
      anStatusIdle: 'Upload an audio file or click a demo track to detect the song key and chord timeline.',
      anStatusDecoding: 'Decoding audio and running FFT Chromagram + Viterbi HMM...',
      anStatusDone: 'Analysis complete: {file} ({dur}s, {count} chord segments).',
      anStatusErr: 'Could not decode this audio file. Try MP3, WAV, or a demo track.',
      anKeyMain: 'Detected Song Key',
      anKeyRel: 'Relative Key',
      anBpmLabel: 'Estimated Tempo',
      anCapoBest: 'Best Guitar Capo',
      anCandidatesTitle: 'Top Candidate Keys',
      anPlayTrack: 'Play & Follow Chords',
      anPauseTrack: 'Pause Track',
      anRestartTrack: 'Restart',
      anCapoLabel: 'Capo Transpose',
      anSendJam: 'Send to Jam Studio',
      anSendFretboard: 'Explore Scale on Fretboard',
      anWaveformTitle: 'Waveform & Chord Timeline (click to seek)',
      anLiveChromaTitle: 'Live 12-Pitch Chromagram',
      anCurrentChord: 'Current Chord',
      anNextChord: 'Up Next',
      anDiatonicInKey: '7 Diatonic Chords in This Key',
      anTimelineTitle: 'Detected Chord Progression Timeline',
      anMicTitle: 'Real-Time Microphone Key & Chord Listener',
      anMicDesc: 'Strum your guitar or play a song near your mic. Chroma energy accumulates to identify the current chord and overall song key.',
      anMicStart: 'Start Mic Listener',
      anMicStop: 'Stop Mic Listener',
      anMicReset: 'Reset History',
      anMicHistory: 'Detected Chord History',
      anTextTitle: 'Paste Chords or Lyrics with Inline Chords ([C]...)',
      anTextDesc: 'Supports plain chord lists (C G Am F), inline bracketed lyrics ([C]Hello [G]world), and chords-above-lyrics format.',
      anTextPh: 'Example:\n[Am]Yesterday all my [F]troubles seemed so\n[C]far away, now it [G]looks as though...',
      anTextAnalyze: 'Detect Key & Analyze',
      anTextTranspose: 'Transpose',
      anTextResetTr: 'Reset',
      anTextCopy: 'Copy Transposed Sheet',
      anTextCopied: 'Copied!',
      anRomanTitle: 'Roman Numerals & Harmonic Function Breakdown',
      anUniqueChords: 'Chord Shapes Used in Song (click to hear)',
      anCapoTableTitle: 'Best Capo Positions for Easy Open Shapes',
      anPreviewTitle: 'Transposed Chord Sheet Preview',
      anBorrowedTag: 'Borrowed / Non-diatonic',
      anInKeyTag: 'Diatonic',

      thSubCof: 'Circle of Fifths & Keys',
      thSubBuilder: 'Chord Builder & Intervals',
      thSubCapo: 'Progressions & Capo Map',
      thSubGuides: 'Guitar Theory Guides',
      thCofTitle: 'Interactive Circle of Fifths',
      thCofHint: 'Outer ring: Major keys • Inner ring: Relative Minor keys. Highlighted neighbors form the 6 core chords of the selected key.',
      thScaleNotes: 'Scale Notes',
      thKeySig: 'Key Signature',
      thRelKey: 'Relative Key',
      thFormula: 'Scale Formula',
      thDiatonicTitle: 'Diatonic Chords in Key (Click to Hear & Inspect)',
      thHarmonicV7Hint: 'In minor keys, the Harmonic Minor V7 chord (like E7 in Am) adds a strong pull back to the tonic!',
      thBuilderTitle: 'Interactive Chord Constructor',
      thBuilderRoot: 'Root Note',
      thBuilderQuality: 'Chord Quality',
      thIntervalsTitle: 'All 13 Musical Intervals on Guitar (Click to Hear)',
      thProgTitle: '8 Classic Harmonic Progressions by Roman Numeral',
      thCapoCalcTitle: 'Capo & Easy-Shape Key Transposer',
      thCapoCalcKey: 'Original Song Key',
      thGuidesTitle: 'Core Guitar Music Theory Reference (4 Foundations)'
    }
  };

  function t(lang, key, vars) {
    const l = lang === 'en' ? 'en' : 'vi';
    const table = DICT[l] || DICT.vi;
    let str = table[key] !== undefined ? table[key] : DICT.en[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function formatNoteVi(note) {
    return NOTE_VI[note] || note;
  }

  function formatKeyLabel(rootPc, mode, lang, preferFlats) {
    const pc = ((Number(rootPc) % 12) + 12) % 12;
    const isMinor = mode === 'minor';
    const flats =
      preferFlats !== undefined
        ? Boolean(preferFlats)
        : isMinor
        ? [0, 2, 3, 5, 7, 10].includes(pc)
        : [1, 3, 5, 8, 10].includes(pc);
    const note = flats ? NOTE_NAMES_FLAT[pc] : NOTE_NAMES_SHARP[pc];
    const viNote = NOTE_VI[note] || note;
    if (lang === 'en') {
      return `${note} ${isMinor ? 'Minor' : 'Major'}`;
    }
    return `${note}${isMinor ? 'm' : ''} (${viNote} ${isMinor ? 'Thứ' : 'Trưởng'})`;
  }

  function applyDataI18n(lang) {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang === 'en' ? 'en' : 'vi';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = t(lang, k);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      if (k) el.setAttribute('placeholder', t(lang, k));
    });
  }

  const exported = {
    DICT,
    NOTE_VI,
    t,
    formatNoteVi,
    formatKeyLabel,
    applyDataI18n
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftI18n = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
