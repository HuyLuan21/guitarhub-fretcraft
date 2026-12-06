import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Data = require('../js/music-data.js');

test('Tunings contain 6 valid guitar strings in ascending standard ranges', () => {
  const tuningIds = Object.keys(Data.TUNINGS);
  assert.ok(tuningIds.length >= 5);
  for (const id of tuningIds) {
    const t = Data.TUNINGS[id];
    assert.equal(t.midi.length, 6, `${id} should have 6 MIDI strings`);
    assert.equal(t.labels.length, 6, `${id} should have 6 labels`);
    for (let s = 0; s < 6; s += 1) {
      const freq = Data.midiToFreq(t.midi[s]);
      assert.ok(freq > 65 && freq < 360, `${id} string ${s} frequency out of guitar range: ${freq}`);
    }
  }
});

test('All chord voicings strictly match theoretical chord formulas', () => {
  assert.ok(Data.CHORDS.length >= 36, `Expected >= 36 chords, got ${Data.CHORDS.length}`);
  let totalVoicings = 0;
  const standardMidi = Data.TUNINGS.standard.midi;

  for (const chord of Data.CHORDS) {
    assert.ok(chord.voicings.length >= 1, `${chord.id} missing voicings`);
    const allowedSet = new Set(chord.intervals);

    for (const v of chord.voicings) {
      totalVoicings += 1;
      assert.equal(v.frets.length, 6, `${chord.id} (${v.label}) must have 6 frets`);
      assert.equal(v.fingers.length, 6, `${chord.id} (${v.label}) must have 6 fingers`);

      const soundingIntervals = new Set();
      for (let s = 0; s < 6; s += 1) {
        const f = v.frets[s];
        if (f < 0) {
          assert.equal(v.fingers[s], 0, `${chord.id} (${v.label}) muted string ${s} must have finger 0`);
        } else if (f === 0) {
          assert.equal(v.fingers[s], 0, `${chord.id} (${v.label}) open string ${s} must have finger 0`);
        } else {
          assert.ok(v.fingers[s] >= 1 && v.fingers[s] <= 4, `${chord.id} (${v.label}) fretted string ${s} missing finger`);
        }

        if (f >= 0) {
          const pc = (standardMidi[s] + f) % 12;
          const relInterval = ((pc - chord.root) % 12 + 12) % 12;
          assert.ok(
            allowedSet.has(relInterval),
            `${chord.id} (${v.label}) string ${s} fret ${f} produces unexpected interval ${relInterval} (allowed: ${chord.intervals.join(',')})`
          );
          soundingIntervals.add(relInterval);
        }
      }

      assert.ok(soundingIntervals.has(0), `${chord.id} (${v.label}) must sound its root`);
      if (chord.intervals.length === 4) {
        // 7th/add9 chords must sound root, 3rd (or 3/4), and color tone (7th or 9th); 5th may be omitted
        const third = chord.intervals[1];
        const seventh = chord.intervals[3];
        assert.ok(soundingIntervals.has(third), `${chord.id} (${v.label}) missing 3rd interval ${third}`);
        assert.ok(soundingIntervals.has(seventh), `${chord.id} (${v.label}) missing 7th/add interval ${seventh}`);
      } else {
        for (const req of chord.intervals) {
          assert.ok(soundingIntervals.has(req), `${chord.id} (${v.label}) missing required interval ${req}`);
        }
      }
    }
  }
  assert.ok(totalVoicings >= 45, `Expected >= 45 voicings, got ${totalVoicings}`);
});

test('Chord transposition computes accurate capo chord symbols', () => {
  assert.equal(Data.transposeChordSymbol('G', 0), 'G');
  assert.equal(Data.transposeChordSymbol('G', 2), 'A');
  assert.equal(Data.transposeChordSymbol('Am', 2), 'Bm');
  assert.equal(Data.transposeChordSymbol('C', 3), 'Eb');
  assert.equal(Data.transposeChordSymbol('E7', 5), 'A7');
});

test('Anchor-finger transition analyzer finds shared fretted anchors accurately', () => {
  const cChord = Data.getChordById('C').voicings[0];
  const amChord = Data.getChordById('Am').voicings[0];
  const cToAm = Data.analyzeChordTransition(cChord, amChord);
  assert.equal(cToAm.anchors.length, 2, 'C <-> Am must identify 2 shared anchors (D2 and B1)');
  const cToAmStrings = cToAm.anchors.map((a) => a.stringIdx).sort();
  assert.deepEqual(cToAmStrings, [2, 4]);

  const g4 = Data.getChordById('G').voicings[1];
  const cadd9 = Data.getChordById('Cadd9').voicings[0];
  const gToCadd9 = Data.analyzeChordTransition(g4, cadd9);
  assert.equal(gToCadd9.anchors.length, 2, '4-finger G <-> Cadd9 must identify top 2 fret-3 anchors');
  assert.deepEqual(gToCadd9.anchors.map((a) => a.stringIdx).sort(), [4, 5]);
});

test('All 10 scales x 12 keys x 5 CAGED positions produce playable notes on every string within frets 0..15', () => {
  assert.equal(Data.SCALES.length, 10);
  for (const scale of Data.SCALES) {
    for (let rootPc = 0; rootPc < 12; rootPc += 1) {
      for (let pos = 0; pos <= 5; pos += 1) {
        const res = Data.getScaleNotesOnFretboard(rootPc, scale.id, 'standard', pos);
        assert.ok(res.notes.length >= 10, `Too few notes for root=${rootPc} scale=${scale.id} pos=${pos}`);
        const stringsCovered = new Set();
        for (const n of res.notes) {
          assert.ok(n.fret >= 0 && n.fret <= 15, `Fret out of bounds 0..15: ${n.fret}`);
          assert.ok(scale.intervals.includes(n.interval), `Invalid interval ${n.interval} for ${scale.id}`);
          stringsCovered.add(n.stringIdx);
        }
        assert.equal(stringsCovered.size, 6, `Missing string notes for root=${rootPc} scale=${scale.id} pos=${pos}`);
      }
    }
  }
  const triads = Data.getDiatonicTriads(7, 'major');
  assert.equal(triads.length, 7);
  assert.ok(triads[0].label.includes('G'));
  assert.ok(triads[5].label.includes('Em'));
});

test('Progressions, strumming patterns, curriculum, and practice routines cross-reference valid IDs', () => {
  const validChordIds = new Set(Data.CHORDS.map((c) => c.id));
  const validPatternIds = new Set(Data.STRUM_PATTERNS.map((p) => p.id));
  const validScaleIds = new Set(Data.SCALES.map((s) => s.id));
  const validProgIds = new Set(Data.PROGRESSIONS.map((p) => p.id));

  assert.ok(Data.STRUM_PATTERNS.length >= 11);
  assert.ok(Data.PROGRESSIONS.length >= 16);
  for (const pat of Data.STRUM_PATTERNS) {
    assert.ok(pat.nameVi && pat.nameVi.length > 0, `Strum pattern ${pat.id} has nameVi`);
  }
  for (const p of Data.PROGRESSIONS) {
    assert.ok(p.nameVi && p.nameVi.length > 0, `Progression ${p.id} has nameVi`);
    assert.ok(validPatternIds.has(p.patternId), `Invalid patternId ${p.patternId} in ${p.id}`);
    assert.ok(p.chords.length >= 2, `Progression ${p.id} too short`);
    for (const cid of p.chords) {
      assert.ok(validChordIds.has(cid), `Unknown chord ${cid} in progression ${p.id}`);
    }
  }

  let lessonCount = 0;
  for (const stage of Data.CURRICULUM) {
    assert.ok(stage.titleVi && stage.titleVi.length > 0, `Stage ${stage.stage} has titleVi`);
    for (const lesson of stage.lessons) {
      lessonCount += 1;
      assert.ok(lesson.title && lesson.title.length > 0, `Lesson ${lesson.id} has title`);
      assert.ok(lesson.titleVi && lesson.titleVi.length > 0, `Lesson ${lesson.id} has titleVi`);
      assert.ok(lesson.objectiveVi && lesson.objectiveVi.length > 0, `Lesson ${lesson.id} has objectiveVi`);
      assert.ok(Array.isArray(lesson.stepsVi) && lesson.stepsVi.length > 0, `Lesson ${lesson.id} has stepsVi`);
      if (stage.stage === 7) {
        assert.ok(lesson.titleEn && lesson.titleEn.length > 0, `Stage 7 lesson ${lesson.id} has titleEn`);
      }
      const { tab, params } = lesson.launchAction;
      assert.ok(['learn', 'analyzer', 'theory', 'chords', 'jam', 'fretboard', 'tuner', 'drills'].includes(tab));
      if (params.chordId) assert.ok(validChordIds.has(params.chordId));
      if (params.chordA) assert.ok(validChordIds.has(params.chordA));
      if (params.chordB) assert.ok(validChordIds.has(params.chordB));
      if (params.progressionId) assert.ok(validProgIds.has(params.progressionId));
      if (params.patternId) assert.ok(validPatternIds.has(params.patternId));
      if (params.scaleId) assert.ok(validScaleIds.has(params.scaleId));
    }
  }
  assert.equal(lessonCount, 21);
  assert.equal(Data.PRACTICE_ROUTINES.length, 4);
  for (const rt of Data.PRACTICE_ROUTINES) {
    assert.ok(rt.nameVi && rt.nameVi.length > 0, `Routine ${rt.id} has nameVi`);
  }
});

test('resolveChordForSymbol resolves enharmonics, slash chords, and builds valid movable voicings across 12 keys', () => {
  const std = Data.TUNINGS.standard.midi;
  assert.equal(Data.resolveChordForSymbol('Db').id, 'C#');
  assert.equal(Data.resolveChordForSymbol('C/G').id, 'C');
  assert.equal(Data.resolveChordForSymbol('Abm').id, 'G#m');

  const roots = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const quals = ['', 'm', '7', 'maj7', 'm7', 'dim', 'aug', 'sus2', 'sus4', 'add9', '5'];
  for (const r of roots) {
    for (const q of quals) {
      const ch = Data.resolveChordForSymbol(r + q);
      const v = ch.voicings[0];
      const allowed = new Set(ch.intervals);
      const sounded = new Set();
      for (let s = 0; s < 6; s += 1) {
        if (v.frets[s] >= 0) {
          const iv = (((std[s] + v.frets[s]) % 12) - ch.root + 12) % 12;
          assert.ok(allowed.has(iv), `${r + q}: invalid interval ${iv} on string ${s}`);
          sounded.add(iv);
        }
      }
      assert.ok(sounded.has(0), `${r + q}: missing root`);
    }
  }
});

test('Circle of Fifths, Diatonic Chords, Intervals, Chord Formulas, and Theory Progressions are valid', () => {
  assert.equal(Data.CIRCLE_OF_FIFTHS.length, 12);
  assert.equal(Data.INTERVALS_TABLE.length, 13);
  assert.equal(Data.CHORD_FORMULAS.length, 10);
  assert.equal(Data.THEORY_PROGRESSIONS.length, 8);
  assert.equal(Data.THEORY_GUIDES.length, 5);
  assert.ok(Data.DEGREE_EAR_PROFILES && Array.isArray(Data.DEGREE_EAR_PROFILES.major) && Array.isArray(Data.DEGREE_EAR_PROFILES.minor));
  assert.equal(Data.DEGREE_EAR_PROFILES.major.length, 6);
  assert.equal(Data.DEGREE_EAR_PROFILES.minor.length, 6);
  for (const [modeName, list] of [['major', Data.DEGREE_EAR_PROFILES.major], ['minor', Data.DEGREE_EAR_PROFILES.minor]]) {
    for (const p of list) {
      assert.ok(p.roman && p.feelVi && p.feelEn && p.cueVi && p.cueEn && p.bassStepVi && p.bassStepEn, `${modeName} ${p.roman} complete`);
      assert.ok(Array.isArray(p.demoRomans) && p.demoRomans.length >= 3, `${modeName} ${p.roman} demoRomans`);
    }
  }

  const gMaj = Data.getKeyDiatonicChords(7, 'major');
  assert.deepEqual(gMaj.chords.map((c) => c.symbol), ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);

  const aMin = Data.getKeyDiatonicChords(9, 'minor');
  assert.deepEqual(aMin.chords.map((c) => c.symbol), ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
  assert.equal(aMin.harmonicV7.symbol, 'E7');
});

