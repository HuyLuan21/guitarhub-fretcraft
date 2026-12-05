(function (rootScope) {
  'use strict';

  const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const INTERVAL_LABELS = {
    0: 'R',
    1: 'b2',
    2: '2',
    3: 'b3',
    4: '3',
    5: '4',
    6: 'b5',
    7: '5',
    8: 'b6',
    9: '6',
    10: 'b7',
    11: '7'
  };

  // String index convention: 0 = 6th string (thickest / lowest), 5 = 1st string (thinnest / highest)
  const TUNINGS = {
    standard: {
      id: 'standard',
      name: 'E Standard',
      shortName: 'Standard',
      midi: [40, 45, 50, 55, 59, 64],
      labels: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
      description: 'Classic E-A-D-G-B-E tuning used in rock, pop, blues, and acoustic.'
    },
    drop_d: {
      id: 'drop_d',
      name: 'Drop D',
      shortName: 'Drop D',
      midi: [38, 45, 50, 55, 59, 64],
      labels: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
      description: '6th string dropped a whole step for one-finger power chords and heavy riffs.'
    },
    eb_standard: {
      id: 'eb_standard',
      name: 'Eb Standard (Half-Step Down)',
      shortName: 'Eb Std',
      midi: [39, 44, 49, 54, 58, 63],
      labels: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
      description: 'Half-step down for warmer tension, easy bending, and classic blues-rock.'
    },
    open_g: {
      id: 'open_g',
      name: 'Open G',
      shortName: 'Open G',
      midi: [38, 43, 50, 55, 59, 62],
      labels: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
      description: 'Open strings strum a resonant G major chord; great for slide and Keith Richards riffs.'
    },
    dadgad: {
      id: 'dadgad',
      name: 'DADGAD (Celtic)',
      shortName: 'DADGAD',
      midi: [38, 45, 50, 55, 57, 62],
      labels: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
      description: 'Modal Dsus4 open tuning favored in Celtic fingerstyle and modern ambient acoustic.'
    }
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function getNoteName(pc, preferFlats) {
    const idx = ((pc % 12) + 12) % 12;
    return preferFlats ? NOTE_NAMES_FLAT[idx] : NOTE_NAMES_SHARP[idx];
  }

  function midiToNoteName(midi, preferFlats) {
    const note = getNoteName(midi % 12, preferFlats);
    const octave = Math.floor(midi / 12) - 1;
    return { note, octave, full: note + octave };
  }

  function getFretMidi(stringIdx, fret, tuningId, capo) {
    const tuning = TUNINGS[tuningId] || TUNINGS.standard;
    const cap = Number(capo) || 0;
    return tuning.midi[stringIdx] + fret + cap;
  }

  function transposeChordSymbol(symbol, semitones) {
    const shift = ((semitones % 12) + 12) % 12;
    if (shift === 0) return symbol;
    const match = /^([A-G])([#b]?)(.*)$/.exec(symbol);
    if (!match) return symbol;
    const baseMap = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let pc = baseMap[match[1]];
    if (match[2] === '#') pc += 1;
    if (match[2] === 'b') pc -= 1;
    const targetPc = (pc + shift) % 12;
    const preferFlats = [1, 3, 5, 8, 10].includes(targetPc);
    return getNoteName(targetPc, preferFlats) + match[3];
  }

  const CHORDS = [
    // Open Major
    {
      id: 'C',
      symbol: 'C',
      name: 'C Major',
      root: 0,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 3, 2, 0, 1, 0],
          fingers: [0, 3, 2, 0, 1, 0],
          tip: 'Arch your index finger on the B string so the open high e string rings clearly.'
        },
        {
          label: 'C/G (Full 6-String)',
          frets: [3, 3, 2, 0, 1, 0],
          fingers: [3, 4, 2, 0, 1, 0],
          tip: 'Adds a rich low G bass note with ring on 6th string and pinky on 5th string.'
        }
      ]
    },
    {
      id: 'A',
      symbol: 'A',
      name: 'A Major',
      root: 9,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 2, 2, 0],
          fingers: [0, 0, 1, 2, 3, 0],
          tip: 'Keep fingers stacked snugly inside fret 2; try 2-1-3 anchor if switching to D or E.'
        }
      ]
    },
    {
      id: 'G',
      symbol: 'G',
      name: 'G Major',
      root: 7,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: '3-Finger Open',
          frets: [3, 2, 0, 0, 0, 3],
          fingers: [2, 1, 0, 0, 0, 3],
          tip: 'Classic shape using ring finger on high e; keeps index ready to pivot to C or G7.'
        },
        {
          label: '4-Finger Modern',
          frets: [3, 2, 0, 0, 3, 3],
          fingers: [2, 1, 0, 0, 3, 4],
          tip: 'Ring & pinky lock onto strings 2 & 1 at fret 3 — effortless anchor to Cadd9, Em7, and D.'
        }
      ]
    },
    {
      id: 'E',
      symbol: 'E',
      name: 'E Major',
      root: 4,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [0, 2, 2, 1, 0, 0],
          fingers: [0, 2, 3, 1, 0, 0],
          tip: 'Full 6-string strum. Form the shape as one unit from the index finger up.'
        }
      ]
    },
    {
      id: 'D',
      symbol: 'D',
      name: 'D Major',
      root: 2,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, -1, 0, 2, 3, 2],
          fingers: [0, 0, 0, 1, 3, 2],
          tip: 'Strum from the open D string (4th) down; keep your ring finger anchored for G/Cadd9.'
        }
      ]
    },
    {
      id: 'F',
      symbol: 'F',
      name: 'F Major',
      root: 5,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 2,
      voicings: [
        {
          label: 'Mini-Barre (4-String)',
          frets: [-1, -1, 3, 2, 1, 1],
          fingers: [0, 0, 3, 2, 1, 1],
          barre: { fret: 1, fromString: 4, toString: 5, finger: 1 },
          tip: 'Roll your index finger slightly onto its bony side to cleanly fret strings 1 and 2 together.'
        },
        {
          label: 'Full E-Shape Barre',
          frets: [1, 3, 3, 2, 1, 1],
          fingers: [1, 3, 4, 2, 1, 1],
          barre: { fret: 1, fromString: 0, toString: 5, finger: 1 },
          tip: 'Pull gently back with your fretting arm instead of squeezing hard with your thumb.'
        }
      ]
    },

    // Open Minor
    {
      id: 'Am',
      symbol: 'Am',
      name: 'A Minor',
      root: 9,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 2, 1, 0],
          fingers: [0, 0, 2, 3, 1, 0],
          tip: 'Identical shape to E Major shifted one string thinner; shares two anchors with C Major.'
        }
      ]
    },
    {
      id: 'Em',
      symbol: 'Em',
      name: 'E Minor',
      root: 4,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [0, 2, 2, 0, 0, 0],
          fingers: [0, 2, 3, 0, 0, 0],
          tip: 'Fingers 2 & 3 leave your index finger free to drop onto G# for E or C for Am.'
        }
      ]
    },
    {
      id: 'Dm',
      symbol: 'Dm',
      name: 'D Minor',
      root: 2,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'open',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, -1, 0, 2, 3, 1],
          fingers: [0, 0, 0, 2, 3, 1],
          tip: 'Keep the ring finger pressed on B-string fret 3; aim your pick from string 4 downward.'
        }
      ]
    },

    // Barre Chords
    {
      id: 'Bm',
      symbol: 'Bm',
      name: 'B Minor',
      root: 11,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'Full A-Shape Barre',
          frets: [-1, 2, 4, 4, 3, 2],
          fingers: [0, 1, 3, 4, 2, 1],
          barre: { fret: 2, fromString: 1, toString: 5, finger: 1 },
          tip: 'Touch the tip of your index finger lightly against the 6th string to mute accidental bass noise.'
        },
        {
          label: 'Easy 4-String',
          frets: [-1, -1, 4, 4, 3, 2],
          fingers: [0, 0, 3, 4, 2, 1],
          tip: 'Great stepping stone before tackling the full 5-string barre.'
        }
      ]
    },
    {
      id: 'Bb',
      symbol: 'Bb',
      name: 'Bb Major',
      root: 10,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 1)',
          frets: [-1, 1, 3, 3, 3, 1],
          fingers: [0, 1, 2, 3, 4, 1],
          barre: { fret: 1, fromString: 1, toString: 5, finger: 1 },
          tip: 'Or flatten your ring finger across strings 4-3-2 while letting the high e string mute.'
        }
      ]
    },
    {
      id: 'B',
      symbol: 'B',
      name: 'B Major',
      root: 11,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 2)',
          frets: [-1, 2, 4, 4, 4, 2],
          fingers: [0, 1, 2, 3, 4, 1],
          barre: { fret: 2, fromString: 1, toString: 5, finger: 1 },
          tip: 'Move this exact shape up 1 fret for C, 3 frets for D, or 5 frets for E.'
        }
      ]
    },
    {
      id: 'F#m',
      symbol: 'F#m',
      name: 'F# Minor',
      root: 6,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Barre (Fret 2)',
          frets: [2, 4, 4, 2, 2, 2],
          fingers: [1, 3, 4, 1, 1, 1],
          barre: { fret: 2, fromString: 0, toString: 5, finger: 1 },
          tip: 'Use your middle finger lightly on top of the index finger for extra support if needed.'
        }
      ]
    },
    {
      id: 'C#m',
      symbol: 'C#m',
      name: 'C# Minor',
      root: 1,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 4)',
          frets: [-1, 4, 6, 6, 5, 4],
          fingers: [0, 1, 3, 4, 2, 1],
          barre: { fret: 4, fromString: 1, toString: 5, finger: 1 },
          tip: 'Essential vi chord in the key of E Major (E - B - C#m - A).'
        }
      ]
    },
    {
      id: 'Gm',
      symbol: 'Gm',
      name: 'G Minor',
      root: 7,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Barre (Fret 3)',
          frets: [3, 5, 5, 3, 3, 3],
          fingers: [1, 3, 4, 1, 1, 1],
          barre: { fret: 3, fromString: 0, toString: 5, finger: 1 },
          tip: 'Fret 3 requires noticeably less finger tension than fret 1 — great first minor barre.'
        }
      ]
    },
    {
      id: 'Cm',
      symbol: 'Cm',
      name: 'C Minor',
      root: 0,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 3)',
          frets: [-1, 3, 5, 5, 4, 3],
          fingers: [0, 1, 3, 4, 2, 1],
          barre: { fret: 3, fromString: 1, toString: 5, finger: 1 },
          tip: 'Same shape as Bm shifted up one fret.'
        }
      ]
    },
    {
      id: 'Fm',
      symbol: 'Fm',
      name: 'F Minor',
      root: 5,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Barre (Fret 1)',
          frets: [1, 3, 3, 1, 1, 1],
          fingers: [1, 3, 4, 1, 1, 1],
          barre: { fret: 1, fromString: 0, toString: 5, finger: 1 },
          tip: 'Keep the index finger straight and parallel to fret 1 wire.'
        }
      ]
    },

    // Seventh Chords (Dom7, Maj7, Min7)
    {
      id: 'A7',
      symbol: 'A7',
      name: 'A Dominant 7th',
      root: 9,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open 2-Finger',
          frets: [-1, 0, 2, 0, 2, 0],
          fingers: [0, 0, 1, 0, 2, 0],
          tip: 'Using fingers 1 & 2 (or 2 & 3) leaves a clear gap for the open G string (the b7).'
        }
      ]
    },
    {
      id: 'D7',
      symbol: 'D7',
      name: 'D Dominant 7th',
      root: 2,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, -1, 0, 2, 1, 2],
          fingers: [0, 0, 0, 2, 1, 3],
          tip: 'A mirror triangle of D Major; great blues turnaround chord.'
        }
      ]
    },
    {
      id: 'E7',
      symbol: 'E7',
      name: 'E Dominant 7th',
      root: 4,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open 2-Finger',
          frets: [0, 2, 0, 1, 0, 0],
          fingers: [0, 2, 0, 1, 0, 0],
          tip: 'Lift the ring finger off E Major to expose the open D string (the bluesy b7).'
        },
        {
          label: 'Open 4-Finger',
          frets: [0, 2, 2, 1, 3, 0],
          fingers: [0, 2, 3, 1, 4, 0],
          tip: 'Adds the high D on the B string for a brighter dominant sparkle.'
        }
      ]
    },
    {
      id: 'G7',
      symbol: 'G7',
      name: 'G Dominant 7th',
      root: 7,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [3, 2, 0, 0, 0, 1],
          fingers: [3, 2, 0, 0, 0, 1],
          tip: 'Notice how similar this stretch is to C Major — great bridge chord into C.'
        }
      ]
    },
    {
      id: 'C7',
      symbol: 'C7',
      name: 'C Dominant 7th',
      root: 0,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 3, 2, 3, 1, 0],
          fingers: [0, 3, 2, 4, 1, 0],
          tip: 'Start with a normal C Major chord, then tuck your pinky onto G-string fret 3.'
        }
      ]
    },
    {
      id: 'B7',
      symbol: 'B7',
      name: 'B Dominant 7th',
      root: 11,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 2, 1, 2, 0, 2],
          fingers: [0, 2, 1, 3, 0, 4],
          tip: 'Essential V7 chord in E blues and folk; keep your middle finger anchored when moving from Em/E7.'
        }
      ]
    },
    {
      id: 'Cmaj7',
      symbol: 'Cmaj7',
      name: 'C Major 7th',
      root: 0,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Lush',
          frets: [-1, 3, 2, 0, 0, 0],
          fingers: [0, 3, 2, 0, 0, 0],
          tip: 'Lift your index finger off C Major for an instant dreamy major-7th color.'
        }
      ]
    },
    {
      id: 'Fmaj7',
      symbol: 'Fmaj7',
      name: 'F Major 7th',
      root: 5,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open 4-String',
          frets: [-1, -1, 3, 2, 1, 0],
          fingers: [0, 0, 3, 2, 1, 0],
          tip: 'No barre required! Keep high e open to ring the major 7th (E).'
        }
      ]
    },
    {
      id: 'Gmaj7',
      symbol: 'Gmaj7',
      name: 'G Major 7th',
      root: 7,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Standard',
          frets: [3, 2, 0, 0, 0, 2],
          fingers: [3, 2, 0, 0, 0, 1],
          tip: 'Index finger catches F# on the 1st string; smooth ballad flavor.'
        }
      ]
    },
    {
      id: 'Dmaj7',
      symbol: 'Dmaj7',
      name: 'D Major 7th',
      root: 2,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Half-Barre',
          frets: [-1, -1, 0, 2, 2, 2],
          fingers: [0, 0, 0, 1, 1, 1],
          barre: { fret: 2, fromString: 3, toString: 5, finger: 1 },
          tip: 'Lay your index finger flat across the top 3 strings at fret 2.'
        }
      ]
    },
    {
      id: 'Am7',
      symbol: 'Am7',
      name: 'A Minor 7th',
      root: 9,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 0, 1, 0],
          fingers: [0, 0, 2, 0, 1, 0],
          tip: 'Lift your ring finger from Am to open the G string.'
        }
      ]
    },
    {
      id: 'Em7',
      symbol: 'Em7',
      name: 'E Minor 7th',
      root: 4,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open 1-Finger',
          frets: [0, 2, 0, 0, 0, 0],
          fingers: [0, 2, 0, 0, 0, 0],
          tip: 'One finger on A-string fret 2 gives a wide, shimmering Em7.'
        },
        {
          label: 'Modern 4-Finger',
          frets: [0, 2, 2, 0, 3, 3],
          fingers: [0, 1, 2, 0, 3, 4],
          tip: 'Shares ring & pinky anchors on fret 3 with 4-finger G, Cadd9, and Dsus4.'
        }
      ]
    },
    {
      id: 'Dm7',
      symbol: 'Dm7',
      name: 'D Minor 7th',
      root: 2,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Mini-Barre',
          frets: [-1, -1, 0, 2, 1, 1],
          fingers: [0, 0, 0, 2, 1, 1],
          barre: { fret: 1, fromString: 4, toString: 5, finger: 1 },
          tip: 'Great warm ii7 chord leading into G7 and Cmaj7.'
        }
      ]
    },
    {
      id: 'Bm7',
      symbol: 'Bm7',
      name: 'B Minor 7th',
      root: 11,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open No-Barre',
          frets: [-1, 2, 0, 2, 0, 2],
          fingers: [0, 1, 0, 2, 0, 3],
          tip: 'Rich open-string substitute for Bm that avoids any barre.'
        }
      ]
    },

    // Sus & Add9
    {
      id: 'Cadd9',
      symbol: 'Cadd9',
      name: 'C Add 9',
      root: 0,
      quality: 'Add 9',
      intervals: [0, 4, 7, 2],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Modern Acoustic',
          frets: [-1, 3, 2, 0, 3, 3],
          fingers: [0, 2, 1, 0, 3, 4],
          tip: 'Identical top-two fingers to 4-finger G; just drop fingers 1 & 2 down one string.'
        }
      ]
    },
    {
      id: 'Dsus2',
      symbol: 'Dsus2',
      name: 'D Suspended 2',
      root: 2,
      quality: 'Sus 2',
      intervals: [0, 2, 7],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, -1, 0, 2, 3, 0],
          fingers: [0, 0, 0, 1, 3, 0],
          tip: 'Lift your middle finger off D Major for an open, airy acoustic chime.'
        }
      ]
    },
    {
      id: 'Dsus4',
      symbol: 'Dsus4',
      name: 'D Suspended 4',
      root: 2,
      quality: 'Sus 4',
      intervals: [0, 5, 7],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, -1, 0, 2, 3, 3],
          fingers: [0, 0, 0, 1, 3, 4],
          tip: 'Drop your pinky onto high e fret 3 on top of D Major, then release back to D.'
        }
      ]
    },
    {
      id: 'Asus2',
      symbol: 'Asus2',
      name: 'A Suspended 2',
      root: 9,
      quality: 'Sus 2',
      intervals: [0, 2, 7],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 2, 0, 0],
          fingers: [0, 0, 1, 2, 0, 0],
          tip: 'Super easy 2-finger chord with sparkling open B and high e strings.'
        }
      ]
    },
    {
      id: 'Asus4',
      symbol: 'Asus4',
      name: 'A Suspended 4',
      root: 9,
      quality: 'Sus 4',
      intervals: [0, 5, 7],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 2, 3, 0],
          fingers: [0, 0, 1, 2, 3, 0],
          tip: 'Slide ring finger from fret 2 to fret 3 from A Major to create classic tension.'
        }
      ]
    },
    {
      id: 'Esus4',
      symbol: 'Esus4',
      name: 'E Suspended 4',
      root: 4,
      quality: 'Sus 4',
      intervals: [0, 5, 7],
      category: 'sus_add',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [0, 2, 2, 2, 0, 0],
          fingers: [0, 2, 3, 4, 0, 0],
          tip: 'Add your pinky to G-string fret 2 while holding E Major.'
        }
      ]
    },

    // Power Chords
    {
      id: 'E5',
      symbol: 'E5',
      name: 'E Power Chord',
      root: 4,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Open 3-String',
          frets: [0, 2, 2, -1, -1, -1],
          fingers: [0, 1, 2, 0, 0, 0],
          tip: 'Rest your fretting fingers lightly over strings 1–3 so only the bottom 3 roar.'
        }
      ]
    },
    {
      id: 'F5',
      symbol: 'F5',
      name: 'F Power Chord',
      root: 5,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Root-6 (Fret 1)',
          frets: [1, 3, 3, -1, -1, -1],
          fingers: [1, 3, 4, 0, 0, 0],
          tip: 'Keep the underside of your index finger gently touching strings 1–3 to mute them.'
        }
      ]
    },
    {
      id: 'G5',
      symbol: 'G5',
      name: 'G Power Chord',
      root: 7,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Root-6 (Fret 3)',
          frets: [3, 5, 5, -1, -1, -1],
          fingers: [1, 3, 4, 0, 0, 0],
          tip: 'Lock your hand shape and slide horizontally across frets to play rock riffs.'
        }
      ]
    },
    {
      id: 'A5',
      symbol: 'A5',
      name: 'A Power Chord',
      root: 9,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Root-5',
          frets: [-1, 0, 2, 2, -1, -1],
          fingers: [0, 0, 1, 2, 0, 0],
          tip: 'Barre strings 3 & 4 with one finger or use index + middle for palm-muted rock rhythms.'
        },
        {
          label: 'Root-6 (Fret 5)',
          frets: [5, 7, 7, -1, -1, -1],
          fingers: [1, 3, 4, 0, 0, 0],
          tip: 'Movable root-6 shape at the 5th-fret inlay marker.'
        }
      ]
    },
    {
      id: 'C5',
      symbol: 'C5',
      name: 'C Power Chord',
      root: 0,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Root-5 (Fret 3)',
          frets: [-1, 3, 5, 5, -1, -1],
          fingers: [0, 1, 3, 4, 0, 0],
          tip: 'Touch the tip of your index finger softly against the 6th string to keep it quiet.'
        }
      ]
    },
    {
      id: 'D5',
      symbol: 'D5',
      name: 'D Power Chord',
      root: 2,
      quality: 'Power (5)',
      intervals: [0, 7],
      category: 'power',
      difficulty: 1,
      voicings: [
        {
          label: 'Root-5 (Fret 5)',
          frets: [-1, 5, 7, 7, -1, -1],
          fingers: [0, 1, 3, 4, 0, 0],
          tip: 'Slide smoothly down two frets from D5 to C5 without lifting off the strings.'
        },
        {
          label: 'Open Power D',
          frets: [-1, -1, 0, 2, 3, -1],
          fingers: [0, 0, 0, 1, 3, 0],
          tip: 'Omit the high e string from open D Major for an AC/DC-style punchy power D.'
        }
      ]
    }
  ];

  const CHORD_MAP = {};
  CHORDS.forEach((c) => {
    CHORD_MAP[c.id] = c;
  });

  function getChordById(id) {
    return CHORD_MAP[id] || CHORDS[0];
  }

  function analyzeChordTransition(voicingA, voicingB) {
    if (!voicingA || !voicingB) {
      return { anchors: [], guides: [], summary: 'Select two chords to inspect anchor fingers.' };
    }
    const stringLabels = ['6th (E)', '5th (A)', '4th (D)', '3rd (G)', '2nd (B)', '1st (e)'];
    const anchors = [];
    const guides = [];

    for (let s = 0; s < 6; s += 1) {
      const fA = voicingA.frets[s];
      const fB = voicingB.frets[s];
      if (fA > 0 && fB > 0) {
        if (fA === fB) {
          anchors.push({
            stringIdx: s,
            fret: fA,
            label: `${stringLabels[s]} fret ${fA}`,
            sameFinger: voicingA.fingers[s] === voicingB.fingers[s]
          });
        } else if (Math.abs(fA - fB) <= 3) {
          guides.push({
            stringIdx: s,
            fromFret: fA,
            toFret: fB,
            label: `${stringLabels[s]} slides fret ${fA} -> ${fB}`
          });
        }
      }
    }

    let summary = '';
    if (anchors.length > 0) {
      const list = anchors.map((a) => a.label).join(' & ');
      summary = `Anchor ${anchors.length === 1 ? 'finger' : 'fingers'} on ${list}: keep ${anchors.length === 1 ? 'it' : 'them'} planted while moving the rest.`;
    } else if (guides.length > 0) {
      summary = `Guide finger opportunity: ${guides[0].label} without lifting completely off the string.`;
    } else {
      summary = 'No shared fretted anchor. Practice forming the destination shape in mid-air before landing all fingers together.';
    }

    return { anchors, guides, summary };
  }

  const SCALES = [
    {
      id: 'minor_pentatonic',
      name: 'Minor Pentatonic',
      intervals: [0, 3, 5, 7, 10],
      description: 'The foundation 5-note rock, blues, and pop soloing scale.'
    },
    {
      id: 'major_pentatonic',
      name: 'Major Pentatonic',
      intervals: [0, 2, 4, 7, 9],
      description: 'Bright, melodic 5-note country, soul, and acoustic lead vocabulary.'
    },
    {
      id: 'blues',
      name: 'Blues Scale',
      intervals: [0, 3, 5, 6, 7, 10],
      description: 'Minor pentatonic plus the expressive b5 blue note for tension and bends.'
    },
    {
      id: 'major',
      name: 'Major (Ionian)',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      description: 'The parent 7-note diatonic scale from which all western chords and intervals derive.'
    },
    {
      id: 'natural_minor',
      name: 'Natural Minor (Aeolian)',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      description: 'Expressive 7-note minor scale for ballads, classic rock, and metal.'
    },
    {
      id: 'dorian',
      name: 'Dorian Mode',
      intervals: [0, 2, 3, 5, 7, 9, 10],
      description: 'Minor scale with a raised natural 6th — funky, fusion, and Santana-style phrasing.'
    },
    {
      id: 'mixolydian',
      name: 'Mixolydian Mode',
      intervals: [0, 2, 4, 5, 7, 9, 10],
      description: 'Major scale with a b7 — the sound of dominant 7th vamps and classic jam bands.'
    },
    {
      id: 'harmonic_minor',
      name: 'Harmonic Minor',
      intervals: [0, 2, 3, 5, 7, 8, 11],
      description: 'Minor scale with a dramatic raised 7th leading tone for neoclassical & Spanish flavor.'
    },
    {
      id: 'lydian',
      name: 'Lydian Mode',
      intervals: [0, 2, 4, 6, 7, 9, 11],
      description: 'Dreamy, cinematic major scale colored by an ethereal #4.'
    },
    {
      id: 'phrygian',
      name: 'Phrygian Mode',
      intervals: [0, 1, 3, 5, 7, 8, 10],
      description: 'Dark b2 tension central to flamenco acoustic and heavy metal riffs.'
    }
  ];

  const SCALE_MAP = {};
  SCALES.forEach((s) => {
    SCALE_MAP[s.id] = s;
  });

  function getScaleById(id) {
    return SCALE_MAP[id] || SCALES[0];
  }

  function getCagedWindow(rootPc, tuningId, position) {
    if (!position || position === 0) {
      return { minFret: 0, maxFret: 15, label: 'Full Neck (0–15)' };
    }
    const tuning = TUNINGS[tuningId] || TUNINGS.standard;
    const openLowPc = tuning.midi[0] % 12;
    const baseRootFret = ((rootPc - openLowPc) % 12 + 12) % 12;
    const offsets = [
      [0, 4],
      [2, 6],
      [4, 8],
      [7, 11],
      [9, 13]
    ];
    const idx = Math.max(0, Math.min(4, position - 1));
    let minFret = baseRootFret + offsets[idx][0];
    let maxFret = baseRootFret + offsets[idx][1];
    if (maxFret > 15) {
      minFret -= 12;
      maxFret -= 12;
    }
    return {
      minFret,
      maxFret,
      label: `Box ${position} (Frets ${minFret}–${maxFret})`
    };
  }

  function getScaleNotesOnFretboard(rootPc, scaleId, tuningId, position) {
    const scale = getScaleById(scaleId);
    const tuning = TUNINGS[tuningId] || TUNINGS.standard;
    const intervalSet = new Set(scale.intervals);
    const windowRange = getCagedWindow(rootPc, tuningId, position);
    const preferFlats = [1, 3, 5, 8, 10].includes(((rootPc % 12) + 12) % 12);
    const notes = [];

    for (let s = 0; s < 6; s += 1) {
      for (let f = windowRange.minFret; f <= windowRange.maxFret; f += 1) {
        const midi = tuning.midi[s] + f;
        const pc = ((midi % 12) + 12) % 12;
        const interval = ((pc - rootPc) % 12 + 12) % 12;
        if (intervalSet.has(interval)) {
          const degreeIdx = scale.intervals.indexOf(interval) + 1;
          notes.push({
            stringIdx: s,
            fret: f,
            midi,
            pc,
            noteName: getNoteName(pc, preferFlats),
            interval,
            intervalLabel: INTERVAL_LABELS[interval],
            degree: String(degreeIdx),
            isRoot: interval === 0
          });
        }
      }
    }

    return {
      scale,
      windowRange,
      notes
    };
  }

  function getDiatonicTriads(rootPc, scaleId) {
    const scale = getScaleById(scaleId);
    const ints = scale.intervals;
    const preferFlats = [1, 3, 5, 8, 10].includes(((rootPc % 12) + 12) % 12);
    if (ints.length < 7) {
      // For pentatonic/blues scales return root & b3/4/5 guide chords
      return [
        { label: `${getNoteName(rootPc, preferFlats)} (Tonic)`, pitchClasses: ints.slice(0, 3).map((x) => (rootPc + x) % 12) }
      ];
    }
    const romans = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
    const result = [];
    for (let i = 0; i < 7; i += 1) {
      const r = ints[i];
      const t = ints[(i + 2) % 7];
      const f = ints[(i + 4) % 7];
      const thirdInt = ((t - r) + 12) % 12;
      const fifthInt = ((f - r) + 12) % 12;
      let qual = '';
      if (thirdInt === 3 && fifthInt === 6) qual = 'dim';
      else if (thirdInt === 3) qual = 'm';
      else if (thirdInt === 4 && fifthInt === 8) qual = 'aug';
      const chordPc = (rootPc + r) % 12;
      result.push({
        label: `${romans[i]} · ${getNoteName(chordPc, preferFlats)}${qual}`,
        rootPc: chordPc,
        pitchClasses: [chordPc, (rootPc + t) % 12, (rootPc + f) % 12]
      });
    }
    return result;
  }

  // Strumming Patterns: 'D' = down, 'U' = up, 'x' = percussive mute, 'B' = bass pluck, '-' = skip/ring
  const STRUM_PATTERNS = [
    {
      id: 'old_faithful',
      name: 'Old Faithful',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'],
      accents: [1, 0, 0.8, 0.5, 0, 0.6, 0.8, 0.5],
      feel: 'The iconic acoustic campfire groove (D · D U · U D U).'
    },
    {
      id: 'steady_8ths',
      name: 'Steady 8ths',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'],
      accents: [1, 0.45, 0.75, 0.45, 0.9, 0.45, 0.75, 0.45],
      feel: 'Keep your strumming hand moving like a continuous pendulum.'
    },
    {
      id: 'folk_boom_chuck',
      name: 'Folk Boom-Chuck',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '-', 'D', 'U', 'B', '-', 'D', 'U'],
      accents: [1, 0, 0.75, 0.5, 0.9, 0, 0.75, 0.5],
      feel: 'Bass note on beats 1 & 3 followed by crisp upper-string brush on 2 & 4.'
    },
    {
      id: 'acoustic_ballad',
      name: 'Acoustic Ballad',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', 'D', '-', 'D', 'U', 'D', 'U'],
      accents: [1, 0, 0.75, 0, 0.85, 0.5, 0.75, 0.5],
      feel: 'Open ringing downstrokes early in the bar into a flowing finish.'
    },
    {
      id: 'muted_rock',
      name: 'Muted Percussive Groove',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', 'x', 'D', 'U', 'x', 'U', 'D', 'U'],
      accents: [1, 0.7, 0.8, 0.55, 0.75, 0.55, 0.8, 0.5],
      feel: 'Rest the palm edge across strings on slots 2 & 5 for crisp rhythmic snap.'
    },
    {
      id: 'blues_shuffle',
      name: 'Blues Driving Groove',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '-', 'D', '-', 'B', '-', 'D', 'U'],
      accents: [1, 0, 0.8, 0, 0.95, 0, 0.8, 0.55],
      feel: 'Heavy bass pulse anchored on 1 and 3 with quick turnaround pickup.'
    },
    {
      id: 'waltz_3_4',
      name: 'Acoustic Waltz (3/4)',
      timeSig: '3/4',
      subdivision: 2,
      slots: ['B', '-', 'D', '-', 'D', '-'],
      accents: [1, 0, 0.7, 0, 0.65, 0],
      feel: 'Classic three-beat lilt: ONE-two-three, bass-brush-brush.'
    },
    {
      id: 'half_time',
      name: 'Sparse Half-Time',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', '-', '-', 'D', 'U', '-', 'U'],
      accents: [1, 0, 0, 0, 0.85, 0.55, 0, 0.55],
      feel: 'Lots of breathing room for slow singer-songwriter phrasing.'
    }
  ];

  const STRUM_PATTERN_MAP = {};
  STRUM_PATTERNS.forEach((p) => {
    STRUM_PATTERN_MAP[p.id] = p;
  });

  function getStrumPatternById(id) {
    return STRUM_PATTERN_MAP[id] || STRUM_PATTERNS[0];
  }

  const PROGRESSIONS = [
    {
      id: 'pop_g',
      name: 'Modern Pop Anthem (I–V–vi–IV)',
      genre: 'Pop / Acoustic',
      key: 'G Major',
      bpm: 96,
      patternId: 'old_faithful',
      chords: ['G', 'D', 'Em', 'C'],
      notes: 'Heard in hundreds of hit songs. Keep your strum hand moving nonstop.'
    },
    {
      id: 'campfire_c',
      name: 'Classic Campfire (I–V–vi–IV in C)',
      genre: 'Acoustic',
      key: 'C Major',
      bpm: 92,
      patternId: 'old_faithful',
      chords: ['C', 'G', 'Am', 'F'],
      notes: 'Try the F Mini-Barre voicing if full F feels stiff at first.'
    },
    {
      id: 'blues_e',
      name: '12-Bar Blues in E',
      genre: 'Blues',
      key: 'E',
      bpm: 104,
      patternId: 'blues_shuffle',
      chords: ['E7', 'E7', 'E7', 'E7', 'A7', 'A7', 'E7', 'E7', 'B7', 'A7', 'E7', 'B7'],
      notes: 'Solo over the whole progression using E Minor Pentatonic Box 1.'
    },
    {
      id: 'blues_a',
      name: '12-Bar Blues in A',
      genre: 'Blues',
      key: 'A',
      bpm: 108,
      patternId: 'blues_shuffle',
      chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
      notes: 'The most jam-friendly blues progression on guitar.'
    },
    {
      id: 'classic_rock_d',
      name: 'Classic Rock Anthem (I–bVII–IV)',
      genre: 'Rock',
      key: 'D Mixolydian',
      bpm: 112,
      patternId: 'muted_rock',
      chords: ['D', 'C', 'G', 'D'],
      notes: 'Keep your ring finger anchored on B-string fret 3 between D and 4-finger G.'
    },
    {
      id: 'folk_cadd9',
      name: 'Modern Folk Anchors',
      genre: 'Folk',
      key: 'G Major',
      bpm: 88,
      patternId: 'folk_boom_chuck',
      chords: ['G', 'Cadd9', 'Em7', 'D'],
      notes: 'Switch to 4-finger G & Em7 voicings — your ring & pinky never leave fret 3.'
    },
    {
      id: 'minor_ballad',
      name: 'Emotional Minor Ballad',
      genre: 'Ballad',
      key: 'A Minor',
      bpm: 78,
      patternId: 'acoustic_ballad',
      chords: ['Am', 'Fmaj7', 'C', 'G'],
      notes: 'Fmaj7 slides smoothly to C with almost zero wrist motion.'
    },
    {
      id: 'jazz_ii_v_i',
      name: 'Smooth Jazz ii–V–I',
      genre: 'Jazz / Neo-Soul',
      key: 'C Major',
      bpm: 86,
      patternId: 'half_time',
      chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
      notes: 'Listen to how the b7 in Dm7 & G7 resolves warmly into Cmaj7.'
    },
    {
      id: 'fifties_doowop',
      name: 'Vintage 50s Progression (I–vi–IV–V)',
      genre: 'Classic Pop',
      key: 'G Major',
      bpm: 84,
      patternId: 'steady_8ths',
      chords: ['G', 'Em', 'C', 'D'],
      notes: 'G to Em keeps your index finger anchored on A-string fret 2.'
    },
    {
      id: 'punk_power',
      name: 'Power Chord Garage Riff',
      genre: 'Rock / Punk',
      key: 'E Minor',
      bpm: 132,
      patternId: 'steady_8ths',
      chords: ['E5', 'G5', 'A5', 'C5'],
      notes: 'Slide the exact same 3-finger shape across the neck cleanly.'
    },
    {
      id: 'indie_dream',
      name: 'Indie Lush 7ths',
      genre: 'Indie',
      key: 'C Major',
      bpm: 82,
      patternId: 'acoustic_ballad',
      chords: ['Cmaj7', 'Fmaj7', 'Am7', 'Gmaj7'],
      notes: 'Airy open-string major & minor 7th voicings that sound rich with light picking.'
    },
    {
      id: 'sus_groove',
      name: 'Sus Ornament Groove',
      genre: 'Acoustic',
      key: 'D Major',
      bpm: 94,
      patternId: 'old_faithful',
      chords: ['D', 'Dsus4', 'D', 'Dsus2'],
      notes: 'Classic acoustic embellishment: add pinky for Dsus4, lift middle finger for Dsus2.'
    }
  ];

  const CURRICULUM = [
    {
      stage: 1,
      title: 'Setup, Tuning & Clean Tone',
      goal: 'Get in tune quickly, fret close to the fret wire without buzzing, and pluck cleanly.',
      lessons: [
        {
          id: 's1_l1',
          title: '1.1 Standard Tuning & Ear Check',
          duration: '5 min',
          objective: 'Learn the 6 open string names (E-A-D-G-B-e) and tune accurately.',
          steps: [
            'Remember the mnemonic: Eddie Ate Dynamite, Good Bye Eddie (6th thickest to 1st thinnest).',
            'Pluck each string slowly with a relaxed pick or thumb while watching the Tuner.',
            'Always tune UP to pitch — if sharp, drop slightly flat first and tighten up so the tuning peg holds.'
          ],
          mistakeFix: 'Mistake: Tuning the wrong peg while looking at the gauge. Fix: Trace the string straight to its tuning post before turning.',
          launchLabel: 'Open Guitar Tuner',
          launchAction: { tab: 'tuner', params: { tuning: 'standard' } }
        },
        {
          id: 's1_l2',
          title: '1.2 Clean Fretting & Finger Placement',
          duration: '6 min',
          objective: 'Produce clear, buzz-free notes with minimum thumb pressure.',
          steps: [
            'Place your fingertip just behind the metal fret wire (closer to the body), not in the dead center of the wood.',
            'Curve your knuckle arches so neighboring open strings stay clear.',
            'Play the Em chord and pluck all 6 strings one at a time to audit every string.'
          ],
          mistakeFix: 'Mistake: Buzzing or muted adjacent strings. Fix: Bring your elbow slightly forward and rotate onto your very fingertips.',
          launchLabel: 'Audit Em Chord',
          launchAction: { tab: 'chords', params: { mode: 'library', chordId: 'Em' } }
        },
        {
          id: 's1_l3',
          title: '1.3 Tempo Control & Down-Up Picking',
          duration: '6 min',
          objective: 'Lock your strumming arm to a steady internal pulse at 70 BPM.',
          steps: [
            'Hold the pick loosely at a slight downward angle between thumb pad and curved index side.',
            'Set the metronome to 70 BPM and mute all strings lightly with your fretting hand.',
            'Count "1 & 2 & 3 & 4 &" out loud while keeping steady down-up strokes.'
          ],
          mistakeFix: 'Mistake: Tensing the wrist on upstrokes. Fix: Let the forearm rotate slightly like shaking water off your hand.',
          launchLabel: 'Launch 70 BPM Metronome',
          launchAction: { tab: 'tuner', params: { bpm: 70 } }
        }
      ]
    },
    {
      stage: 2,
      title: 'First Open Chords & Smooth Switches',
      goal: 'Build muscle memory for Em, A, D, and G and break the 30-changes-per-minute barrier.',
      lessons: [
        {
          id: 's2_l1',
          title: '2.1 Em & A Anchor Finger Switch',
          duration: '8 min',
          objective: 'Switch seamlessly between E Minor and A Major.',
          steps: [
            'Start on Em (middle & ring on A2 and D2).',
            'Slide down one string set and tuck index/middle/ring into fret 2 for A Major.',
            'Use the Switch Trainer at 60 BPM switching every 4 beats.'
          ],
          mistakeFix: 'Mistake: Lifting fingers high off the fretboard between chords. Fix: Hover 5 mm above the strings and move as one unit.',
          launchLabel: 'Practice Em ↔ A',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'Em', chordB: 'A', bpm: 60 } }
        },
        {
          id: 's2_l2',
          title: '2.2 D Major & G Major Pivot',
          duration: '8 min',
          objective: 'Use the 3rd-fret B-string ring finger anchor between D and 4-finger G.',
          steps: [
            'Hold D Major and notice your ring finger sits on the 2nd string, 3rd fret.',
            'Keep that ring finger glued down while moving index & middle to the bass strings for 4-finger G.',
            'Test the transition slowly 10 times before turning on the timer.'
          ],
          mistakeFix: 'Mistake: Picking up all fingers on every switch. Fix: Treat the B-string ring finger as a hinge.',
          launchLabel: 'Practice D ↔ G (4-Finger)',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'D', chordB: 'G', voicingB: 1, bpm: 65 } }
        },
        {
          id: 's2_l3',
          title: '2.3 1-Minute Chord Change Benchmark',
          duration: '5 min',
          objective: 'Log 30+ clean switches in 60 seconds between A and D.',
          steps: [
            'Start the 60-second timer in the Switch Trainer.',
            'Play a single clean strum on A, switch to D, strum, and tap Space/+1 Change.',
            'Aim for 30 changes cleanly now, then 60 changes as your fluency benchmark.'
          ],
          mistakeFix: 'Mistake: Rushing sloppy muted chords just for speed. Fix: Only count strums where all chord notes ring clearly.',
          launchLabel: 'Start A ↔ D 1-Min Drill',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'A', chordB: 'D' } }
        }
      ]
    },
    {
      stage: 3,
      title: 'Full Open Vocabulary & Strumming',
      goal: 'Master C, Am, Dm, and the Old Faithful strum to play complete 4-chord songs.',
      lessons: [
        {
          id: 's3_l1',
          title: '3.1 C Major & A Minor Two-Finger Anchor',
          duration: '7 min',
          objective: 'Switch between C and Am by moving just ONE finger.',
          steps: [
            'Form Am: index on B1, middle on D2, ring on G2.',
            'Leave index and middle completely anchored! Only lift your ring finger up to A-string fret 3 for C.',
            'Run 15 slow switches keeping index & middle motionless.'
          ],
          mistakeFix: 'Mistake: Breaking the C/Am hand angle when reaching for A3. Fix: Angle your wrist slightly toward the headstock.',
          launchLabel: 'Practice C ↔ Am Anchor',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'C', chordB: 'Am', bpm: 70 } }
        },
        {
          id: 's3_l2',
          title: '3.2 Mastering the Old Faithful Strum',
          duration: '8 min',
          objective: 'Internalize Down · Down-Up · Up-Down-Up without freezing your wrist.',
          steps: [
            'Loop just one chord first (Em or G) with the Old Faithful pattern.',
            'Notice that on the missed beat 3 ("·"), your hand MUST still swing downward past the strings without touching them.',
            'Once automatic at 80 BPM, introduce chord changes on beat 1.'
          ],
          mistakeFix: 'Mistake: Stopping the arm on beat 3, forcing an awkward double upstroke. Fix: Keep steady 8th-note arm motion nonstop.',
          launchLabel: 'Jam Old Faithful Pattern',
          launchAction: { tab: 'jam', params: { progressionId: 'pop_g', patternId: 'old_faithful', bpm: 82 } }
        },
        {
          id: 's3_l3',
          title: '3.3 Your First Full 4-Chord Song',
          duration: '10 min',
          objective: 'Play G - D - Em - C smoothly in loop without pausing between bars.',
          steps: [
            'Watch the "Up Next" chord preview card two beats before each bar ends.',
            'Keep strumming beat 4& cleanly even if your fretting hand starts lifting a split second early.',
            'Gradually increase BPM from 80 toward 96.'
          ],
          mistakeFix: 'Mistake: Pausing the rhythm hand while finding the next chord. Fix: Never stop the right hand — rhythm beats perfection.',
          launchLabel: 'Play G–D–Em–C Jam',
          launchAction: { tab: 'jam', params: { progressionId: 'pop_g', bpm: 84 } }
        }
      ]
    },
    {
      stage: 4,
      title: 'Blues, Rock & Dynamic Rhythm',
      goal: 'Add power chords, dominant 7th 12-bar blues, and sus/add9 acoustic sparkle.',
      lessons: [
        {
          id: 's4_l1',
          title: '4.1 Power Chords & String Muting',
          duration: '8 min',
          objective: 'Play movable 2-note/3-note power chords without ringing unwanted open strings.',
          steps: [
            'Shape G5 at fret 3 (root on 6th string) and rest your index finger softly across strings 1–3.',
            'Slide the rigid shape cleanly across E5 - G5 - A5 - C5.',
            'Try lightly resting your picking palm edge near the bridge saddles for tight palm muting.'
          ],
          mistakeFix: 'Mistake: Squeezing the power chord into a full barre by accident. Fix: Only press the fingertips on the 3 bass strings.',
          launchLabel: 'Jam Power Chord Riff',
          launchAction: { tab: 'jam', params: { progressionId: 'punk_power', bpm: 108 } }
        },
        {
          id: 's4_l2',
          title: '4.2 12-Bar Blues in E7, A7 & B7',
          duration: '10 min',
          objective: 'Track a full 12-bar form using classic dominant 7th voicings.',
          steps: [
            'Audit E7, A7, and B7 individually first so B7 feels comfortable.',
            'Follow the 12-bar Jam strip: 4 bars E7, 2 bars A7, 2 bars E7, then B7–A7–E7–B7 turnaround.',
            'Emphasize the bass string on beats 1 and 3.'
          ],
          mistakeFix: 'Mistake: Losing track during bars 1–4 of E7. Fix: Count bars out loud: "1-2-3-4, 2-2-3-4, 3-2-3-4, 4-2-3-4".',
          launchLabel: 'Play 12-Bar Blues in E',
          launchAction: { tab: 'jam', params: { progressionId: 'blues_e', bpm: 96 } }
        },
        {
          id: 's4_l3',
          title: '4.3 Sus2, Sus4 & Cadd9 Embellishments',
          duration: '7 min',
          objective: 'Turn static acoustic chords into expressive moving melodies.',
          steps: [
            'Play D - Dsus4 - D - Dsus2 using just your pinky and middle finger while leaving index & ring anchored.',
            'Try the Folk Cadd9 progression (G - Cadd9 - Em7 - D) for seamless modern acoustic tone.'
          ],
          mistakeFix: 'Mistake: Moving the whole hand for sus chords. Fix: Keep the base triad intact and toggle a single finger.',
          launchLabel: 'Jam Sus Ornament Groove',
          launchAction: { tab: 'jam', params: { progressionId: 'sus_groove', bpm: 88 } }
        }
      ]
    },
    {
      stage: 5,
      title: 'Fretboard Navigation & Soloing',
      goal: 'Unlock the neck beyond fret 3 with landmark notes and CAGED pentatonic boxes.',
      lessons: [
        {
          id: 's5_l1',
          title: '5.1 Mapping Low E & A String Notes',
          duration: '7 min',
          objective: 'Know every natural note on strings 6 & 5 to place any barre chord or scale instantly.',
          steps: [
            'Memorize the inlay dot landmarks on the 6th string: Fret 3 = G, Fret 5 = A, Fret 7 = B, Fret 8 = C, Fret 10 = D.',
            'Memorize the 5th string dots: Fret 2 = B, Fret 3 = C, Fret 5 = D, Fret 7 = E.',
            'Test yourself with the E & A Barre Roots fretboard quiz.'
          ],
          mistakeFix: 'Mistake: Counting up from open strings every time. Fix: Anchor on frets 3, 5, and 7 directly.',
          launchLabel: 'Drill E & A String Notes',
          launchAction: { tab: 'drills', params: { subMode: 'fretboard', scope: 'ea_roots' } }
        },
        {
          id: 's5_l2',
          title: '5.2 A Minor Pentatonic Box 1',
          duration: '9 min',
          objective: 'Play the most versatile guitar soloing box cleanly up and down.',
          steps: [
            'Place your index finger at fret 5 (A root on 6th string) and assign one finger per fret (5-6-7-8).',
            'Pluck upward and downward in Box 1, paying special attention to the highlighted orange Root notes (A).',
            'Listen to how resting phrases on a Root note sounds resolved.'
          ],
          mistakeFix: 'Mistake: Using only index and ring fingers for everything. Fix: Let your pinky grab the 8th fret on strings 6, 2, and 1.',
          launchLabel: 'Open A Minor Pentatonic',
          launchAction: { tab: 'fretboard', params: { root: 9, scaleId: 'minor_pentatonic', position: 1 } }
        },
        {
          id: 's5_l3',
          title: '5.3 Chord-Tone Targeting on the Fretboard',
          duration: '8 min',
          objective: 'See how chord shapes live inside your scale boxes.',
          steps: [
            'In Key of G Major (Full Neck or Box 1), turn on the "I · G" Chord Tone overlay.',
            'Notice how the ringed chord tones outline a playable G chord right inside the scale.',
            'Practice ending short 4-note licks on ringed chord tones.'
          ],
          mistakeFix: 'Mistake: Wandering up and down scale boxes robotically. Fix: Target chord tones on strong beats.',
          launchLabel: 'Explore G Major Chord Tones',
          launchAction: { tab: 'fretboard', params: { root: 7, scaleId: 'major', position: 1, overlayIdx: 0 } }
        }
      ]
    },
    {
      stage: 6,
      title: 'Barre Chords, 7ths & Ear Training',
      goal: 'Conquer full barre shapes, colorful jazz 7ths, and recognize sounds by ear.',
      lessons: [
        {
          id: 's6_l1',
          title: '6.1 Conquering F Major & Bm Barre Chords',
          duration: '10 min',
          objective: 'Build clean barre technique without thumb fatigue.',
          steps: [
            'Start with F Mini-Barre (4 strings) or Gm at fret 3 where string tension is gentler.',
            'Use the side edge of your index finger and pull slightly back with your strumming-side arm counterbalancing.',
            'Practice switching between C and F or G and Bm slowly.'
          ],
          mistakeFix: 'Mistake: Pressing flat fleshy finger pads straight down. Fix: Roll index 15 degrees toward the nut onto its firmer outer edge.',
          launchLabel: 'Inspect F Major Voicings',
          launchAction: { tab: 'chords', params: { mode: 'library', chordId: 'F', voicingIdx: 1 } }
        },
        {
          id: 's6_l2',
          title: '6.2 Expressive Major 7th & Minor 7th Colors',
          duration: '8 min',
          objective: 'Hear and play the lush neo-soul / jazz ii–V–I progression.',
          steps: [
            'Compare C Major with Cmaj7 (one finger lifted!) to hear the delicate 7th shimmer.',
            'Jam the Dm7 – G7 – Cmaj7 progression slowly at 80 BPM.'
          ],
          mistakeFix: 'Mistake: Strumming lush 7th chords too aggressively. Fix: Brush lightly or arpeggiate strings 5-4-3-2.',
          launchLabel: 'Jam Jazz ii–V–I',
          launchAction: { tab: 'jam', params: { progressionId: 'jazz_ii_v_i', bpm: 80 } }
        },
        {
          id: 's6_l3',
          title: '6.3 Hearing Chord Qualities & Intervals',
          duration: '6 min',
          objective: 'Identify Major, Minor, Dominant 7th, and Major 7th chords purely by ear.',
          steps: [
            'Open the Guitar Ear Trainer in Chord Qualities mode.',
            'Close your eyes while pressing Play Strum, then Play Arpeggio if you need to hear the 3rd or 7th clearly.',
            'Aim for a 10-answer streak.'
          ],
          mistakeFix: 'Mistake: Guessing immediately without hearing the arpeggio. Fix: Sing the lowest and middle notes to feel the major vs minor mood.',
          launchLabel: 'Start Ear Training Drill',
          launchAction: { tab: 'drills', params: { subMode: 'ear', earMode: 'chords' } }
        }
      ]
    }
  ];

  const PRACTICE_ROUTINES = [
    {
      id: 'quick_10',
      name: '10-Min Essential Daily',
      totalMinutes: 10,
      description: 'Ideal daily maintenance for tight timing and crisp chord transitions.',
      blocks: [
        { title: 'Tune Up & Ear Check', minutes: 1, action: { tab: 'tuner', params: { tuning: 'standard' } } },
        { title: '1-Minute Chord Switches (G ↔ C)', minutes: 3, action: { tab: 'chords', params: { mode: 'switch', chordA: 'G', chordB: 'C' } } },
        { title: 'Old Faithful Song Jam (G-D-Em-C)', minutes: 4, action: { tab: 'jam', params: { progressionId: 'pop_g' } } },
        { title: 'Fretboard Note Sprint', minutes: 2, action: { tab: 'drills', params: { subMode: 'fretboard', scope: 'open_5' } } }
      ]
    },
    {
      id: 'campfire_20',
      name: '20-Min Rhythm & Strumming',
      totalMinutes: 20,
      description: 'Locks in steady 8th-note groove, anchor chords, and 12-bar blues flow.',
      blocks: [
        { title: 'Tune & 80 BPM Rhythm Warmup', minutes: 3, action: { tab: 'tuner', params: { bpm: 80 } } },
        { title: 'Anchor Switch Ladder (C ↔ Am & D ↔ G)', minutes: 5, action: { tab: 'chords', params: { mode: 'switch', chordA: 'C', chordB: 'Am', bpm: 72 } } },
        { title: 'Modern Folk Jam (G-Cadd9-Em7-D)', minutes: 6, action: { tab: 'jam', params: { progressionId: 'folk_cadd9' } } },
        { title: '12-Bar Blues in E7', minutes: 6, action: { tab: 'jam', params: { progressionId: 'blues_e' } } }
      ]
    },
    {
      id: 'neck_15',
      name: '15-Min Fretboard & Ear Builder',
      totalMinutes: 15,
      description: 'Connects pentatonic boxes, neck fluency, and active ear recognition.',
      blocks: [
        { title: 'A Minor Pentatonic Box 1 & 2', minutes: 5, action: { tab: 'fretboard', params: { root: 9, scaleId: 'minor_pentatonic', position: 1 } } },
        { title: 'E & A String Landmark Quiz', minutes: 4, action: { tab: 'drills', params: { subMode: 'fretboard', scope: 'ea_roots' } } },
        { title: 'Chord Quality Ear Drill', minutes: 4, action: { tab: 'drills', params: { subMode: 'ear', earMode: 'chords' } } },
        { title: 'Free Improv over Blues in A', minutes: 2, action: { tab: 'jam', params: { progressionId: 'blues_a' } } }
      ]
    }
  ];

  const exported = {
    NOTE_NAMES_SHARP,
    NOTE_NAMES_FLAT,
    INTERVAL_LABELS,
    TUNINGS,
    CHORDS,
    SCALES,
    STRUM_PATTERNS,
    PROGRESSIONS,
    CURRICULUM,
    PRACTICE_ROUTINES,
    midiToFreq,
    getNoteName,
    midiToNoteName,
    getFretMidi,
    transposeChordSymbol,
    getChordById,
    analyzeChordTransition,
    getScaleById,
    getCagedWindow,
    getScaleNotesOnFretboard,
    getDiatonicTriads,
    getStrumPatternById
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftData = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
