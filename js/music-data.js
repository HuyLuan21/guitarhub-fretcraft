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
    },

    // Additional Barre Chords (Full 12-Key Coverage)
    {
      id: 'C#',
      symbol: 'C#',
      name: 'C# / Db Major',
      root: 1,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 4)',
          frets: [-1, 4, 6, 6, 6, 4],
          fingers: [0, 1, 2, 3, 4, 1],
          barre: { fret: 4, fromString: 1, toString: 5, finger: 1 },
          tip: 'Same A-shape barre as B moved up 2 frets.'
        }
      ]
    },
    {
      id: 'Eb',
      symbol: 'Eb',
      name: 'Eb / D# Major',
      root: 3,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Barre (Fret 6)',
          frets: [-1, 6, 8, 8, 8, 6],
          fingers: [0, 1, 2, 3, 4, 1],
          barre: { fret: 6, fromString: 1, toString: 5, finger: 1 },
          tip: 'Tip: Capo 1 + D shape or Capo 3 + C shape makes Eb songs effortless!'
        },
        {
          label: 'Easy 4-String (D-Shape +1)',
          frets: [-1, -1, 1, 3, 4, 3],
          fingers: [0, 0, 1, 2, 4, 3],
          tip: 'Compact 4-string voicing when you only need upper strings.'
        }
      ]
    },
    {
      id: 'F#',
      symbol: 'F#',
      name: 'F# / Gb Major',
      root: 6,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Barre (Fret 2)',
          frets: [2, 4, 4, 3, 2, 2],
          fingers: [1, 3, 4, 2, 1, 1],
          barre: { fret: 2, fromString: 0, toString: 5, finger: 1 },
          tip: 'Full F shape slid up 1 fret to fret 2.'
        }
      ]
    },
    {
      id: 'Ab',
      symbol: 'Ab',
      name: 'Ab / G# Major',
      root: 8,
      quality: 'Major',
      intervals: [0, 4, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Barre (Fret 4)',
          frets: [4, 6, 6, 5, 4, 4],
          fingers: [1, 3, 4, 2, 1, 1],
          barre: { fret: 4, fromString: 0, toString: 5, finger: 1 },
          tip: 'Often played with Capo 1 using open G shapes.'
        }
      ]
    },
    {
      id: 'Ebm',
      symbol: 'Ebm',
      name: 'Eb / D# Minor',
      root: 3,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Minor (Fret 6)',
          frets: [-1, 6, 8, 8, 7, 6],
          fingers: [0, 1, 3, 4, 2, 1],
          barre: { fret: 6, fromString: 1, toString: 5, finger: 1 },
          tip: 'Relative minor of Gb/F# Major; or Capo 1 + Dm.'
        },
        {
          label: 'Easy 4-String (Fret 1)',
          frets: [-1, -1, 1, 3, 4, 2],
          fingers: [0, 0, 1, 3, 4, 2],
          tip: 'Compact 4-string Dm shape moved up 1 fret.'
        }
      ]
    },
    {
      id: 'G#m',
      symbol: 'G#m',
      name: 'G# / Ab Minor',
      root: 8,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'E-Shape Minor (Fret 4)',
          frets: [4, 6, 6, 4, 4, 4],
          fingers: [1, 3, 4, 1, 1, 1],
          barre: { fret: 4, fromString: 0, toString: 5, finger: 1 },
          tip: 'Common iii chord in E Major and vi chord in B Major.'
        }
      ]
    },
    {
      id: 'Bbm',
      symbol: 'Bbm',
      name: 'Bb / A# Minor',
      root: 10,
      quality: 'Minor',
      intervals: [0, 3, 7],
      category: 'barre',
      difficulty: 3,
      voicings: [
        {
          label: 'A-Shape Minor (Fret 1)',
          frets: [-1, 1, 3, 3, 2, 1],
          fingers: [0, 1, 3, 4, 2, 1],
          barre: { fret: 1, fromString: 1, toString: 5, finger: 1 },
          tip: 'One fret lower than Bm; or Capo 1 + Am.'
        }
      ]
    },

    // Diminished Chords (Diatonic vii° / ii°)
    {
      id: 'Bdim',
      symbol: 'Bdim',
      name: 'B Diminished',
      root: 11,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: '4-String Standard',
          frets: [-1, 2, 3, 4, 3, -1],
          fingers: [0, 1, 2, 4, 3, 0],
          tip: 'Diatonic vii° chord in C Major (often resolves smoothly up to C or Am).'
        }
      ]
    },
    {
      id: 'C#dim',
      symbol: 'C#dim',
      name: 'C# Diminished',
      root: 1,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: '4-String Standard',
          frets: [-1, 4, 5, 6, 5, -1],
          fingers: [0, 1, 2, 4, 3, 0],
          tip: 'Diatonic vii° in D Major; great passing chord from D to Bm.'
        }
      ]
    },
    {
      id: 'Ddim',
      symbol: 'Ddim',
      name: 'D Diminished',
      root: 2,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: 'Open 4-String',
          frets: [-1, -1, 0, 1, 3, 1],
          fingers: [0, 0, 0, 1, 4, 2],
          tip: 'Diatonic vii° in Eb Major.'
        }
      ]
    },
    {
      id: 'Edim',
      symbol: 'Edim',
      name: 'E Diminished',
      root: 4,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: 'Low 4-String',
          frets: [0, 1, 2, 0, -1, -1],
          fingers: [0, 1, 2, 0, 0, 0],
          tip: 'Diatonic vii° in F Major and ii° in D Minor.'
        }
      ]
    },
    {
      id: 'F#dim',
      symbol: 'F#dim',
      name: 'F# Diminished',
      root: 6,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: 'Low 4-String',
          frets: [2, 3, 4, 2, -1, -1],
          fingers: [1, 2, 3, 1, 0, 0],
          tip: 'Diatonic vii° in G Major and ii° in E Minor.'
        }
      ]
    },
    {
      id: 'G#dim',
      symbol: 'G#dim',
      name: 'G# Diminished',
      root: 8,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: 'Low 4-String',
          frets: [4, 5, 6, 4, -1, -1],
          fingers: [1, 2, 3, 1, 0, 0],
          tip: 'Diatonic vii° in A Major.'
        }
      ]
    },
    {
      id: 'Adim',
      symbol: 'Adim',
      name: 'A Diminished',
      root: 9,
      quality: 'Diminished',
      intervals: [0, 3, 6],
      category: 'dim',
      difficulty: 2,
      voicings: [
        {
          label: 'Open 4-String',
          frets: [-1, 0, 1, 2, 1, -1],
          fingers: [0, 0, 1, 3, 2, 0],
          tip: 'Diatonic vii° in Bb Major and ii° in G Minor.'
        }
      ]
    },

    // Additional 7th Chords
    {
      id: 'F7',
      symbol: 'F7',
      name: 'F Dominant 7th',
      root: 5,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'E7-Shape Barre (Fret 1)',
          frets: [1, 3, 1, 2, 1, 1],
          fingers: [1, 3, 1, 2, 1, 1],
          barre: { fret: 1, fromString: 0, toString: 5, finger: 1 },
          tip: 'Lift pinky off full F barre to expose the b7 (Eb) on string 4.'
        }
      ]
    },
    {
      id: 'F#7',
      symbol: 'F#7',
      name: 'F# Dominant 7th',
      root: 6,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'E7-Shape Barre (Fret 2)',
          frets: [2, 4, 2, 3, 2, 2],
          fingers: [1, 3, 1, 2, 1, 1],
          barre: { fret: 2, fromString: 0, toString: 5, finger: 1 },
          tip: 'Common V7 chord leading back into Bm.'
        }
      ]
    },
    {
      id: 'Bb7',
      symbol: 'Bb7',
      name: 'Bb Dominant 7th',
      root: 10,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'A7-Shape Barre (Fret 1)',
          frets: [-1, 1, 3, 1, 3, 1],
          fingers: [0, 1, 3, 1, 4, 1],
          barre: { fret: 1, fromString: 1, toString: 5, finger: 1 },
          tip: 'Great V7 chord for Eb Major / C Minor progressions.'
        }
      ]
    },
    {
      id: 'Eb7',
      symbol: 'Eb7',
      name: 'Eb Dominant 7th',
      root: 3,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'A7-Shape Barre (Fret 6)',
          frets: [-1, 6, 8, 6, 8, 6],
          fingers: [0, 1, 3, 1, 4, 1],
          barre: { fret: 6, fromString: 1, toString: 5, finger: 1 },
          tip: 'V7 chord in the key of Ab Major.'
        }
      ]
    },
    {
      id: 'Ab7',
      symbol: 'Ab7',
      name: 'Ab Dominant 7th',
      root: 8,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'E7-Shape Barre (Fret 4)',
          frets: [4, 6, 4, 5, 4, 4],
          fingers: [1, 3, 1, 2, 1, 1],
          barre: { fret: 4, fromString: 0, toString: 5, finger: 1 },
          tip: 'V7 chord in Db Major.'
        }
      ]
    },
    {
      id: 'C#7',
      symbol: 'C#7',
      name: 'C# Dominant 7th',
      root: 1,
      quality: 'Dominant 7th',
      intervals: [0, 4, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'A7-Shape Barre (Fret 4)',
          frets: [-1, 4, 6, 4, 6, 4],
          fingers: [0, 1, 3, 1, 4, 1],
          barre: { fret: 4, fromString: 1, toString: 5, finger: 1 },
          tip: 'Common V7 chord resolving into F#m.'
        }
      ]
    },
    {
      id: 'Cm7',
      symbol: 'Cm7',
      name: 'C Minor 7th',
      root: 0,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'Am7-Shape Barre (Fret 3)',
          frets: [-1, 3, 5, 3, 4, 3],
          fingers: [0, 1, 3, 1, 2, 1],
          barre: { fret: 3, fromString: 1, toString: 5, finger: 1 },
          tip: 'Smooth neo-soul ii7 in Bb Major.'
        }
      ]
    },
    {
      id: 'Fm7',
      symbol: 'Fm7',
      name: 'F Minor 7th',
      root: 5,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'Em7-Shape Barre (Fret 1)',
          frets: [1, 3, 1, 1, 1, 1],
          fingers: [1, 3, 1, 1, 1, 1],
          barre: { fret: 1, fromString: 0, toString: 5, finger: 1 },
          tip: 'Often easier than full Fm because the pinky is lifted.'
        }
      ]
    },
    {
      id: 'Gm7',
      symbol: 'Gm7',
      name: 'G Minor 7th',
      root: 7,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'Em7-Shape Barre (Fret 3)',
          frets: [3, 5, 3, 3, 3, 3],
          fingers: [1, 3, 1, 1, 1, 1],
          barre: { fret: 3, fromString: 0, toString: 5, finger: 1 },
          tip: 'Warm ii7 chord in F Major.'
        }
      ]
    },
    {
      id: 'F#m7',
      symbol: 'F#m7',
      name: 'F# Minor 7th',
      root: 6,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'Em7-Shape Barre (Fret 2)',
          frets: [2, 4, 2, 2, 2, 2],
          fingers: [1, 3, 1, 1, 1, 1],
          barre: { fret: 2, fromString: 0, toString: 5, finger: 1 },
          tip: 'Smooth iii7 chord in D Major.'
        }
      ]
    },
    {
      id: 'C#m7',
      symbol: 'C#m7',
      name: 'C# Minor 7th',
      root: 1,
      quality: 'Minor 7th',
      intervals: [0, 3, 7, 10],
      category: 'seventh',
      difficulty: 3,
      voicings: [
        {
          label: 'Am7-Shape Barre (Fret 4)',
          frets: [-1, 4, 6, 4, 5, 4],
          fingers: [0, 1, 3, 1, 2, 1],
          barre: { fret: 4, fromString: 1, toString: 5, finger: 1 },
          tip: 'Essential vi7 chord in E Major.'
        }
      ]
    },
    {
      id: 'Amaj7',
      symbol: 'Amaj7',
      name: 'A Major 7th',
      root: 9,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 1,
      voicings: [
        {
          label: 'Open Standard',
          frets: [-1, 0, 2, 1, 2, 0],
          fingers: [0, 0, 2, 1, 3, 0],
          tip: 'Dreamy open-string major 7th chord; index sits between middle and ring.'
        }
      ]
    },
    {
      id: 'Emaj7',
      symbol: 'Emaj7',
      name: 'E Major 7th',
      root: 4,
      quality: 'Major 7th',
      intervals: [0, 4, 7, 11],
      category: 'seventh',
      difficulty: 2,
      voicings: [
        {
          label: 'Open Standard',
          frets: [0, 2, 1, 1, 0, 0],
          fingers: [0, 3, 1, 2, 0, 0],
          tip: 'Flat your D-string note 1 fret from E Major to reveal the lush D# major 7th.'
        }
      ]
    }
  ];

  const CHORD_MAP = {};
  CHORDS.forEach((c) => {
    CHORD_MAP[c.id] = c;
  });

  const ENHARMONIC_BASE_MAP = {
    Db: 'C#',
    'D#': 'Eb',
    Gb: 'F#',
    'G#': 'Ab',
    'A#': 'Bb',
    Cb: 'B',
    Fb: 'E',
    'E#': 'F',
    'B#': 'C'
  };

  const CHORD_QUALITY_SPECS = {
    '': { name: 'Major', intervals: [0, 4, 7], suffix: '' },
    m: { name: 'Minor', intervals: [0, 3, 7], suffix: 'm' },
    '7': { name: 'Dominant 7th', intervals: [0, 4, 7, 10], suffix: '7' },
    maj7: { name: 'Major 7th', intervals: [0, 4, 7, 11], suffix: 'maj7' },
    m7: { name: 'Minor 7th', intervals: [0, 3, 7, 10], suffix: 'm7' },
    dim: { name: 'Diminished', intervals: [0, 3, 6], suffix: 'dim' },
    aug: { name: 'Augmented', intervals: [0, 4, 8], suffix: 'aug' },
    sus2: { name: 'Sus 2', intervals: [0, 2, 7], suffix: 'sus2' },
    sus4: { name: 'Sus 4', intervals: [0, 5, 7], suffix: 'sus4' },
    add9: { name: 'Add 9', intervals: [0, 4, 7, 2], suffix: 'add9' },
    '5': { name: 'Power (5)', intervals: [0, 7], suffix: '5' }
  };

  function noteTokenToPc(token) {
    const m = /^([A-Ga-g])([#b]?)$/.exec(String(token || '').trim());
    if (!m) return -1;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
    let pc = base;
    if (m[2] === '#') pc += 1;
    if (m[2] === 'b') pc -= 1;
    return ((pc % 12) + 12) % 12;
  }

  function buildMovableChordVoicing(rootPc, qualitySuffix) {
    const pc = ((rootPc % 12) + 12) % 12;
    const spec = CHORD_QUALITY_SPECS[qualitySuffix] || CHORD_QUALITY_SPECS[''];
    // Choose root-6 (E-shape) if fret is compact (0..7), else root-5 (A-shape)
    const f6 = ((pc - 4) + 12) % 12; // Low E = 4
    const f5 = ((pc - 9) + 12) % 12; // Open A = 9
    const useRoot6 = f6 <= 5 || f5 > 7;
    const fret = useRoot6 ? f6 : f5;

    let frets;
    let fingers;
    let barre = null;

    if (spec.suffix === 'dim') {
      const f = f5 <= 7 ? f5 : f5;
      frets = [-1, f, f + 1, f + 2, f + 1, -1];
      fingers = [0, f === 0 ? 0 : 1, 2, 4, 3, 0];
    } else if (spec.suffix === 'aug') {
      const f = Math.min(f5 <= 6 ? f5 : f6, 7);
      if (f5 <= 6) {
        frets = [-1, f, f + 3, f + 2, f + 2, -1];
        fingers = [0, f === 0 ? 0 : 1, 4, 2, 3, 0];
      } else {
        frets = [f, f + 3, f + 2, f + 1, -1, -1];
        fingers = [f === 0 ? 0 : 1, 4, 3, 2, 0, 0];
      }
    } else if (spec.suffix === 'sus2') {
      const f = f5;
      frets = [-1, f, f + 2, f + 2, f, f];
      fingers = [0, f === 0 ? 0 : 1, 3, 4, f === 0 ? 0 : 1, f === 0 ? 0 : 1];
      if (f > 0) barre = { fret: f, fromString: 1, toString: 5, finger: 1 };
    } else if (spec.suffix === 'sus4') {
      if (useRoot6) {
        frets = [fret, fret + 2, fret + 2, fret + 2, fret, fret];
        fingers = [fret === 0 ? 0 : 1, 2, 3, 4, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1];
        if (fret > 0) barre = { fret, fromString: 0, toString: 5, finger: 1 };
      } else {
        frets = [-1, fret, fret + 2, fret + 2, fret + 3, fret];
        fingers = [0, fret === 0 ? 0 : 1, 2, 3, 4, fret === 0 ? 0 : 1];
        if (fret > 0) barre = { fret, fromString: 1, toString: 5, finger: 1 };
      }
    } else if (spec.suffix === 'add9') {
      const f = f5 <= 7 ? f5 : f6;
      if (f5 <= 7) {
        frets = [-1, f, f + 2, f + 4, f + 2, -1];
        fingers = [0, f === 0 ? 0 : 1, 2, 4, 3, 0];
      } else {
        frets = [f, f + 2, f + 4, f + 1, -1, -1];
        fingers = [f === 0 ? 0 : 1, 2, 4, 1, 0, 0];
      }
    } else if (spec.suffix === '5') {
      if (useRoot6) {
        frets = [fret, fret + 2, fret + 2, -1, -1, -1];
        fingers = [fret === 0 ? 0 : 1, 3, 4, 0, 0, 0];
      } else {
        frets = [-1, fret, fret + 2, fret + 2, -1, -1];
        fingers = [0, fret === 0 ? 0 : 1, 3, 4, 0, 0];
      }
    } else if (useRoot6) {
      if (spec.suffix === 'm') {
        frets = [fret, fret + 2, fret + 2, fret, fret, fret];
        fingers = [fret === 0 ? 0 : 1, 3, 4, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1];
      } else if (spec.suffix === '7') {
        frets = [fret, fret + 2, fret, fret + 1, fret, fret];
        fingers = [fret === 0 ? 0 : 1, 3, fret === 0 ? 0 : 1, 2, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1];
      } else if (spec.suffix === 'm7') {
        frets = [fret, fret + 2, fret, fret, fret, fret];
        fingers = [fret === 0 ? 0 : 1, 3, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1];
      } else if (spec.suffix === 'maj7') {
        frets = [fret, -1, fret + 1, fret + 1, fret, -1];
        fingers = [fret === 0 ? 0 : 1, 0, 3, 4, 2, 0];
      } else {
        frets = [fret, fret + 2, fret + 2, fret + 1, fret, fret];
        fingers = [fret === 0 ? 0 : 1, 3, 4, 2, fret === 0 ? 0 : 1, fret === 0 ? 0 : 1];
      }
      if (fret > 0 && spec.suffix !== 'maj7') {
        barre = { fret, fromString: 0, toString: 5, finger: 1 };
      }
    } else {
      if (spec.suffix === 'm') {
        frets = [-1, fret, fret + 2, fret + 2, fret + 1, fret];
        fingers = [0, fret === 0 ? 0 : 1, 3, 4, 2, fret === 0 ? 0 : 1];
      } else if (spec.suffix === '7') {
        frets = [-1, fret, fret + 2, fret, fret + 2, fret];
        fingers = [0, fret === 0 ? 0 : 1, 3, fret === 0 ? 0 : 1, 4, fret === 0 ? 0 : 1];
      } else if (spec.suffix === 'm7') {
        frets = [-1, fret, fret + 2, fret, fret + 1, fret];
        fingers = [0, fret === 0 ? 0 : 1, 3, fret === 0 ? 0 : 1, 2, fret === 0 ? 0 : 1];
      } else if (spec.suffix === 'maj7') {
        frets = [-1, fret, fret + 2, fret + 1, fret + 2, fret];
        fingers = [0, fret === 0 ? 0 : 1, 3, 2, 4, fret === 0 ? 0 : 1];
      } else {
        frets = [-1, fret, fret + 2, fret + 2, fret + 2, fret];
        fingers = [0, fret === 0 ? 0 : 1, 2, 3, 4, fret === 0 ? 0 : 1];
      }
      if (fret > 0) {
        barre = { fret, fromString: 1, toString: 5, finger: 1 };
      }
    }

    return {
      label: fret === 0 ? 'Open Movable' : `Movable Barre (Fret ${fret})`,
      frets,
      fingers,
      barre,
      tip: fret > 0 ? `Movable shape rooted at fret ${fret}.` : 'Open-position shape.'
    };
  }

  function resolveChordForSymbol(rawSymbol) {
    const clean = String(rawSymbol || '').trim();
    if (!clean) return CHORDS[0];
    if (CHORD_MAP[clean]) return CHORD_MAP[clean];

    // Strip slash bass e.g. C/G -> C
    const basePart = clean.split('/')[0].trim();
    if (CHORD_MAP[basePart]) return CHORD_MAP[basePart];

    const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(basePart);
    if (!m) return CHORDS[0];

    const rootToken = m[1].toUpperCase() + m[2];
    const enhRoot = ENHARMONIC_BASE_MAP[rootToken] || rootToken;
    const restRaw = (m[3] || '').trim();

    let suffix = '';
    if (/^(m|min|-)$/i.test(restRaw)) suffix = 'm';
    else if (/^(maj7|maj9|M7|Δ7?)$/i.test(restRaw)) suffix = 'maj7';
    else if (/^(m7|m9|min7|-7)$/i.test(restRaw)) suffix = 'm7';
    else if (/^(7|7sus4|11|13|dom7)$/i.test(restRaw)) suffix = '7';
    else if (/^(dim|dim7|°|o|m7b5)$/i.test(restRaw)) suffix = 'dim';
    else if (/^(aug|\+)$/i.test(restRaw)) suffix = 'aug';
    else if (/^sus2$/i.test(restRaw)) suffix = 'sus2';
    else if (/^(sus4|sus)$/i.test(restRaw)) suffix = 'sus4';
    else if (/^(add9|add2|9|6)$/i.test(restRaw)) suffix = 'add9';
    else if (/^5$/.test(restRaw)) suffix = '5';
    else if (/^m/i.test(restRaw)) suffix = 'm';

    if (CHORD_MAP[rootToken + suffix]) return CHORD_MAP[rootToken + suffix];
    if (CHORD_MAP[enhRoot + suffix]) return CHORD_MAP[enhRoot + suffix];

    const pc = noteTokenToPc(rootToken);
    if (pc < 0) return CHORDS[0];
    const sharpKey = NOTE_NAMES_SHARP[pc] + suffix;
    const flatKey = NOTE_NAMES_FLAT[pc] + suffix;
    if (CHORD_MAP[sharpKey]) return CHORD_MAP[sharpKey];
    if (CHORD_MAP[flatKey]) return CHORD_MAP[flatKey];

    const spec = CHORD_QUALITY_SPECS[suffix] || CHORD_QUALITY_SPECS[''];
    const voicing = buildMovableChordVoicing(pc, suffix);
    const sym = rootToken + spec.suffix;

    return {
      id: sym,
      symbol: sym,
      name: `${rootToken} ${spec.name}`,
      root: pc,
      quality: spec.name,
      intervals: spec.intervals.slice(),
      category: 'derived',
      difficulty: 3,
      voicings: [voicing]
    };
  }

  function getChordById(id) {
    return CHORD_MAP[id] || resolveChordForSymbol(id);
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

  // Strumming & Fingerpicking Patterns:
  // 'D' = down, 'U' = up, 'x' = percussive mute, 'B' = bass pluck,
  // '3'/'2'/'1' = pluck treble strings G/B/e, 'P' = pinch/chát, '-' = ring/rest
  const STRUM_PATTERNS = [
    {
      id: 'old_faithful',
      name: 'Old Faithful',
      nameVi: 'Quạt Acoustic Cổ Điển (D · D U · U D U)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'],
      accents: [1, 0, 0.8, 0.5, 0, 0.6, 0.8, 0.5],
      feel: 'The iconic acoustic campfire groove (D · D U · U D U).',
      feelVi: 'Điệu quạt Acoustic kinh điển cho hàng trăm bài Pop/Ballad (Xuống · Xuống Lên · Lên Xuống Lên).'
    },
    {
      id: 'fingerpick_ballad',
      name: 'Ballad Fingerpicking (p-i-m-a)',
      nameVi: 'Rải Ballad 4/4 (Bass–3–2–3–1–3–2–3)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '3', '2', '3', '1', '3', '2', '3'],
      accents: [1, 0.55, 0.65, 0.5, 0.8, 0.5, 0.65, 0.5],
      feel: 'Flowing 8-note fingerstyle arpeggio (Bass - 3 - 2 - 3 - 1 - 3 - 2 - 3).',
      feelVi: 'Điệu rải Ballad mượt mà: ngón cái gảy dây Bass, các ngón trỏ/giữa/áp út rải đều dây 3-2-1.'
    },
    {
      id: 'bolero_classic',
      name: 'Bolero Classic (Boom-Chat)',
      nameVi: 'Điệu Bolero Cổ Điển (Bùm – Chát)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '-', 'P', '3', 'B', 'P', 'B', 'P'],
      accents: [1, 0, 0.75, 0.45, 0.88, 0.72, 0.85, 0.72],
      feel: 'Warm Bolero groove: deep Bass anchor on beat 1 followed by crisp treble pinch.',
      feelVi: 'Điệu Bolero truyền cảm: Bùm (Bass) nhấn phách 1, rải nhẹ rồi Bùm–Chát dìu dặt cuối ô nhịp.'
    },
    {
      id: 'slow_rock_6_8',
      name: 'Slow Rock Arpeggio (6/8)',
      nameVi: 'Điệu Slow Rock / Rải 6/8',
      timeSig: '6/8',
      subdivision: 2,
      slots: ['B', '3', '2', '1', '2', '3'],
      accents: [1, 0.55, 0.65, 0.82, 0.65, 0.55],
      feel: 'Classic 6/8 sweeping arpeggio: Bass → 3 → 2 → 1 → 2 → 3.',
      feelVi: 'Nhịp 6/8 dạt dào: rải đều 6 phách Bass → Dây 3 → Dây 2 → Dây 1 → Dây 2 → Dây 3.'
    },
    {
      id: 'steady_8ths',
      name: 'Steady 8ths',
      nameVi: 'Quạt Đều Nhịp 8 (Xuống–Lên Liên Tục)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'],
      accents: [1, 0.45, 0.75, 0.45, 0.9, 0.45, 0.75, 0.45],
      feel: 'Keep your strumming hand moving like a continuous pendulum.',
      feelVi: 'Giữ cổ tay quạt lên xuống đều như con lắc, nhấn nhẹ phách 1 và 3.'
    },
    {
      id: 'folk_boom_chuck',
      name: 'Folk Boom-Chuck',
      nameVi: 'Điệu Folk / Country (Bass – Quạt)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '-', 'D', 'U', 'B', '-', 'D', 'U'],
      accents: [1, 0, 0.75, 0.5, 0.9, 0, 0.75, 0.5],
      feel: 'Bass note on beats 1 & 3 followed by crisp upper-string brush on 2 & 4.',
      feelVi: 'Gảy nốt Bass chắc nhịp 1 & 3, xen kẽ quạt nhẹ các dây treble ở nhịp 2 & 4.'
    },
    {
      id: 'acoustic_ballad',
      name: 'Acoustic Ballad',
      nameVi: 'Quạt Ballad Mềm Mại (4/4)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', 'D', '-', 'D', 'U', 'D', 'U'],
      accents: [1, 0, 0.75, 0, 0.85, 0.5, 0.75, 0.5],
      feel: 'Open ringing downstrokes early in the bar into a flowing finish.',
      feelVi: 'Hai phách đầu ngân vang thoáng đãng, chuyển mượt sang Xuống-Lên-Xuống-Lên ở cuối ô.'
    },
    {
      id: 'muted_rock',
      name: 'Muted Percussive Groove',
      nameVi: 'Quạt Đập Nhịp Disco / Funk (x)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', 'x', 'D', 'U', 'x', 'U', 'D', 'U'],
      accents: [1, 0.7, 0.8, 0.55, 0.75, 0.55, 0.8, 0.5],
      feel: 'Rest the palm edge across strings on slots 2 & 5 for crisp rhythmic snap.',
      feelVi: 'Chặn nhẹ cạnh lòng bàn tay ở ô 2 & 5 để tạo tiếng "Chát" nảy rất bắt tai.'
    },
    {
      id: 'blues_shuffle',
      name: 'Blues Driving Groove',
      nameVi: 'Điệu Blues Nhịp Nhấn Bass',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['B', '-', 'D', '-', 'B', '-', 'D', 'U'],
      accents: [1, 0, 0.8, 0, 0.95, 0, 0.8, 0.55],
      feel: 'Heavy bass pulse anchored on 1 and 3 with quick turnaround pickup.',
      feelVi: 'Giữ nhịp Bass chắc nịch trên phách 1 và 3, lướt nhẹ dây treble ở cuối ô.'
    },
    {
      id: 'waltz_3_4',
      name: 'Acoustic Waltz (3/4)',
      nameVi: 'Điệu Valse / Waltz (3/4)',
      timeSig: '3/4',
      subdivision: 2,
      slots: ['B', '-', 'D', '-', 'D', '-'],
      accents: [1, 0, 0.7, 0, 0.65, 0],
      feel: 'Classic three-beat lilt: ONE-two-three, bass-brush-brush.',
      feelVi: 'Nhịp 3/4 bồng bềnh: Bùm – Chát – Chát, Bass phách 1 rồi quạt nhẹ phách 2 & 3.'
    },
    {
      id: 'half_time',
      name: 'Sparse Half-Time',
      nameVi: 'Rải Chậm Lắng Đọng (Half-Time)',
      timeSig: '4/4',
      subdivision: 2,
      slots: ['D', '-', '-', '-', 'D', 'U', '-', 'U'],
      accents: [1, 0, 0, 0, 0.85, 0.55, 0, 0.55],
      feel: 'Lots of breathing room for slow singer-songwriter phrasing.',
      feelVi: 'Nhiều khoảng trống ngân vang, hợp cho các đoạn vào bài chậm rãi đầy tự sự.'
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
      nameVi: 'Vòng Pop Quốc Dân (G–D–Em–C)',
      genre: 'Pop / Acoustic',
      key: 'G Major',
      bpm: 96,
      patternId: 'old_faithful',
      chords: ['G', 'D', 'Em', 'C'],
      notes: 'Heard in hundreds of hit songs. Keep your strum hand moving nonstop.',
      notesVi: 'Vòng hòa âm kinh điển của hàng trăm bài hit. Giữ tay phải lắc đều không ngừng.'
    },
    {
      id: 'vpop_canon_c',
      name: 'V-Pop Canon Ballad (I–V–vi–iii–IV–I–ii–V)',
      nameVi: 'Vòng Canon Ballad Việt (C–G–Am–Em–F–C–Dm–G)',
      genre: 'V-Pop / Ballad',
      key: 'C Major',
      bpm: 78,
      patternId: 'fingerpick_ballad',
      chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G'],
      notes: 'Smooth descending bass progression featured across classic V-Pop & Pachelbel Canon ballads.',
      notesVi: 'Vòng Canon mượt mà đi từ C xuống G, dùng rải dây Bass–3–2–3–1–3–2–3 rất nịnh tai.'
    },
    {
      id: 'bolero_dm',
      name: 'Vietnamese Bolero Classic (Dm)',
      nameVi: 'Điệu Bolero Trữ Tình (Dm–Gm–C–F–Bb–Gm–A7–Dm)',
      genre: 'Bolero',
      key: 'D Minor',
      bpm: 72,
      patternId: 'bolero_classic',
      chords: ['Dm', 'Gm', 'C', 'F', 'Bb', 'Gm', 'A7', 'Dm'],
      notes: 'Authentic Vietnamese Bolero turnaround with harmonic dominant A7 resolving cleanly into Dm.',
      notesVi: 'Vòng Bolero kinh điển với hợp âm A7 hút mạnh về chủ âm Dm cực kỳ mùi mẫn.'
    },
    {
      id: 'ballad_am',
      name: 'Romantic Minor Ballad (Am)',
      nameVi: 'Ballad Thứ Sâu Lắng (Am–F–C–G–Dm–Am–E7–Am)',
      genre: 'Ballad',
      key: 'A Minor',
      bpm: 76,
      patternId: 'fingerpick_ballad',
      chords: ['Am', 'F', 'C', 'G', 'Dm', 'Am', 'E7', 'Am'],
      notes: 'Pair soft fingerpicking on the verses with open strumming on the chorus.',
      notesVi: 'Rải nhẹ theo nhịp 4/4 ở đoạn đầu, chuyển sang quạt Acoustic khi vào điệp khúc.'
    },
    {
      id: 'slow_rock_em',
      name: 'Slow Rock 6/8 Ballad (Em)',
      nameVi: 'Điệu Slow Rock 6/8 (Em–C–G–D–Em–Am–B7–Em)',
      genre: 'Slow Rock 6/8',
      key: 'E Minor',
      bpm: 82,
      patternId: 'slow_rock_6_8',
      chords: ['Em', 'C', 'G', 'D', 'Em', 'Am', 'B7', 'Em'],
      notes: 'Lush 6/8 arpeggiation anchored on low E minor open resonance.',
      notesVi: 'Vòng Slow Rock 6/8 ngân vang trên dây trầm Mi thứ, tạo cảm giác dạt dào rất dễ hát.'
    },
    {
      id: 'campfire_c',
      name: 'Classic Campfire (I–V–vi–IV in C)',
      nameVi: 'Đệm Hát Cơ Bản Tone Đô (C–G–Am–F)',
      genre: 'Acoustic',
      key: 'C Major',
      bpm: 92,
      patternId: 'old_faithful',
      chords: ['C', 'G', 'Am', 'F'],
      notes: 'Try the F Mini-Barre voicing if full F feels stiff at first.',
      notesVi: 'Nếu chưa quen bấm F chặn 6 dây, bạn có thể bấm thế F rút gọn 4 dây cho nhẹ tay.'
    },
    {
      id: 'blues_e',
      name: '12-Bar Blues in E',
      nameVi: 'Blues 12 Ô Nhịp Tone Mi (E7–A7–B7)',
      genre: 'Blues',
      key: 'E',
      bpm: 104,
      patternId: 'blues_shuffle',
      chords: ['E7', 'E7', 'E7', 'E7', 'A7', 'A7', 'E7', 'E7', 'B7', 'A7', 'E7', 'B7'],
      notes: 'Solo over the whole progression using E Minor Pentatonic Box 1.',
      notesVi: 'Có thể chạy solo ngẫu hứng bên trên bằng âm giai Ngũ Cung Mi Thứ (Box 1).'
    },
    {
      id: 'blues_a',
      name: '12-Bar Blues in A',
      nameVi: 'Blues 12 Ô Nhịp Tone La (A7–D7–E7)',
      genre: 'Blues',
      key: 'A',
      bpm: 108,
      patternId: 'blues_shuffle',
      chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
      notes: 'The most jam-friendly blues progression on guitar.',
      notesVi: 'Vòng Blues dễ ngẫu hứng nhất trên guitar acoustic lẫn guitar điện.'
    },
    {
      id: 'classic_rock_d',
      name: 'Classic Rock Anthem (I–bVII–IV)',
      nameVi: 'Acoustic Rock (D–C–G–D)',
      genre: 'Rock',
      key: 'D Mixolydian',
      bpm: 112,
      patternId: 'muted_rock',
      chords: ['D', 'C', 'G', 'D'],
      notes: 'Keep your ring finger anchored on B-string fret 3 between D and 4-finger G.',
      notesVi: 'Giữ ngón áp út neo tại ngăn 3 dây 2 khi chuyển từ D sang G để đổi hợp âm cực nhanh.'
    },
    {
      id: 'folk_cadd9',
      name: 'Modern Folk Anchors',
      nameVi: 'Đệm Folk Neo Ngón Hiện Đại (G–Cadd9–Em7–D)',
      genre: 'Folk',
      key: 'G Major',
      bpm: 88,
      patternId: 'folk_boom_chuck',
      chords: ['G', 'Cadd9', 'Em7', 'D'],
      notes: 'Switch to 4-finger G & Em7 voicings — your ring & pinky never leave fret 3.',
      notesVi: 'Bộ hợp âm G–Cadd9–Em7 giữ cố định ngón áp út & út ở ngăn 3, tiếng sáng và rất êm.'
    },
    {
      id: 'minor_ballad',
      name: 'Emotional Minor Ballad',
      nameVi: 'Ballad Trữ Tình Nhẹ (Am–Fmaj7–C–G)',
      genre: 'Ballad',
      key: 'A Minor',
      bpm: 78,
      patternId: 'acoustic_ballad',
      chords: ['Am', 'Fmaj7', 'C', 'G'],
      notes: 'Fmaj7 slides smoothly to C with almost zero wrist motion.',
      notesVi: 'Chuyển từ Am sang Fmaj7 và C chỉ cần nhấc nhẹ 1–2 ngón, không cần dùng thế chặn.'
    },
    {
      id: 'jazz_ii_v_i',
      name: 'Smooth Jazz ii–V–I',
      nameVi: 'Jazz / Neo-Soul Êm Ái (Dm7–G7–Cmaj7)',
      genre: 'Jazz / Neo-Soul',
      key: 'C Major',
      bpm: 86,
      patternId: 'half_time',
      chords: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
      notes: 'Listen to how the b7 in Dm7 & G7 resolves warmly into Cmaj7.',
      notesVi: 'Nghe độ hút rất sang của hợp âm bậc 7 khi giải tỏa êm về Cmaj7.'
    },
    {
      id: 'fifties_doowop',
      name: 'Vintage 50s Progression (I–vi–IV–V)',
      nameVi: 'Vòng Hoài Cổ 50s (G–Em–C–D)',
      genre: 'Classic Pop',
      key: 'G Major',
      bpm: 84,
      patternId: 'steady_8ths',
      chords: ['G', 'Em', 'C', 'D'],
      notes: 'G to Em keeps your index finger anchored on A-string fret 2.',
      notesVi: 'Chuyển G sang Em giữ nguyên ngón trỏ tại ngăn 2 dây 5, rất dễ cho người mới.'
    },
    {
      id: 'punk_power',
      name: 'Power Chord Garage Riff',
      nameVi: 'Power Chord Rock (E5–G5–A5–C5)',
      genre: 'Rock / Punk',
      key: 'E Minor',
      bpm: 132,
      patternId: 'steady_8ths',
      chords: ['E5', 'G5', 'A5', 'C5'],
      notes: 'Slide the exact same 3-finger shape across the neck cleanly.',
      notesVi: 'Trượt nguyên một dáng tay 2–3 ngón dọc theo dây trầm cực kỳ gọn gàng.'
    },
    {
      id: 'indie_dream',
      name: 'Indie Lush 7ths',
      nameVi: 'Hợp Âm Màu Indie (Cmaj7–Fmaj7–Am7–Gmaj7)',
      genre: 'Indie',
      key: 'C Major',
      bpm: 82,
      patternId: 'acoustic_ballad',
      chords: ['Cmaj7', 'Fmaj7', 'Am7', 'Gmaj7'],
      notes: 'Airy open-string major & minor 7th voicings that sound rich with light picking.',
      notesVi: 'Các thế tay mở chứa dây buông tạo độ bay bổng, nghe nhẹ tai khi tập buổi tối.'
    },
    {
      id: 'sus_groove',
      name: 'Sus Ornament Groove',
      nameVi: 'Điền Nốt Hoa Mỹ Sus (D–Dsus4–D–Dsus2)',
      genre: 'Acoustic',
      key: 'D Major',
      bpm: 94,
      patternId: 'old_faithful',
      chords: ['D', 'Dsus4', 'D', 'Dsus2'],
      notes: 'Classic acoustic embellishment: add pinky for Dsus4, lift middle finger for Dsus2.',
      notesVi: 'Thêm ngón út để thành Dsus4 rồi nhấc ngón giữa thành Dsus2 giúp điệu đệm sinh động.'
    }
  ];

  const CURRICULUM = [
    {
      stage: 1,
      title: 'Setup, Tuning & Clean Tone',
      titleVi: 'Làm Quen Đàn, Lên Dây & Bấm Sạch Tiếng',
      goal: 'Get in tune quickly, fret close to the fret wire without buzzing, and pluck cleanly.',
      goalVi: 'Lên dây chuẩn nhanh, bấm sát thanh phím không rè tiếng và giữ nhịp tay phải thật đều.',
      lessons: [
        {
          id: 's1_l1',
          title: '1.1 Standard Tuning & Ear Check',
          titleVi: '1.1 Lên Dây Chuẩn (E-A-D-G-B-e) & Luyện Tai',
          duration: '5 min',
          durationVi: '5 phút',
          objective: 'Learn the 6 open string names (E-A-D-G-B-e) and tune accurately.',
          objectiveVi: 'Thuộc tên 6 dây buông (Mi-La-Rê-Sol-Si-Mi) và tự chỉnh đúng cao độ chuẩn.',
          steps: [
            'Remember the mnemonic: Eddie Ate Dynamite, Good Bye Eddie (6th thickest to 1st thinnest).',
            'Pluck each string slowly with a relaxed pick or thumb while watching the Tuner.',
            'Always tune UP to pitch — if sharp, drop slightly flat first and tighten up so the tuning peg holds.'
          ],
          stepsVi: [
            'Nhớ thứ tự từ dây dày nhất (dây 6) đến dây mảnh nhất (dây 1): E6 – A5 – D4 – G3 – B2 – e1 (Mi – La – Rê – Sol – Si – Mi).',
            'Gảy từng dây buông chậm rãi bằng ngón cái hoặc phím, đồng thời theo dõi kim máy lên dây.',
            'Luôn vặn TĂNG lên đúng nốt chuẩn — nếu hơi cao (Sharp), hãy vặn chùng xuống thấp hơn rồi siết lên lại để khóa giữ dây chắc.'
          ],
          mistakeFix: 'Mistake: Tuning the wrong peg while looking at the gauge. Fix: Trace the string straight to its tuning post before turning.',
          mistakeFixVi: 'Lỗi hay gặp: Vặn nhầm khóa đàn khi mắt đang nhìn màn hình. Cách sửa: Lần tay dọc theo dây lên tận chốt khóa rồi mới xoay.',
          launchLabel: 'Open Guitar Tuner',
          launchLabelVi: 'Mở Máy Lên Dây',
          launchAction: { tab: 'tuner', params: { tuning: 'standard' } }
        },
        {
          id: 's1_l2',
          title: '1.2 Clean Fretting & Finger Placement',
          titleVi: '1.2 Đặt Ngón Bấm Chuẩn Không Rè Dây',
          duration: '6 min',
          durationVi: '6 phút',
          objective: 'Produce clear, buzz-free notes with minimum thumb pressure.',
          objectiveVi: 'Tạo tiếng đàn tròn rõ, ngân vang với lực bấm nhẹ nhàng không bị rè hay tịt.',
          steps: [
            'Place your fingertip just behind the metal fret wire (closer to the body), not in the dead center of the wood.',
            'Curve your knuckle arches so neighboring open strings stay clear.',
            'Play the Em chord and pluck all 6 strings one at a time to audit every string.'
          ],
          stepsVi: [
            'Đặt đầu ngón tay sát ngay sau thanh sắt chia ngăn (về phía thùng đàn), không đặt ở phần gỗ chính giữa quá xa thanh phím.',
            'Uốn cong tròn các đốt ngón tay để phần thịt không chạm làm tịt các dây buông bên dưới.',
            'Bấm thử hợp âm Em rồi gảy từng dây một từ dây 6 xuống dây 1 để kiểm tra từng dây kêu tròn tiếng.'
          ],
          mistakeFix: 'Mistake: Buzzing or muted adjacent strings. Fix: Bring your elbow slightly forward and rotate onto your very fingertips.',
          mistakeFixVi: 'Lỗi hay gặp: Dây bị rè hoặc tịt do thịt ngón chạm vào dây kế bên. Cách sửa: Đẩy nhẹ khuỷu tay trái ra trước và dựng thẳng đốt ngón.',
          launchLabel: 'Audit Em Chord',
          launchLabelVi: 'Kiểm Tra Hợp Âm Em',
          launchAction: { tab: 'chords', params: { mode: 'library', chordId: 'Em' } }
        },
        {
          id: 's1_l3',
          title: '1.3 Tempo Control & Down-Up Picking',
          titleVi: '1.3 Giữ Nhịp Ổn Định & Gảy Xuống – Lên',
          duration: '6 min',
          durationVi: '6 phút',
          objective: 'Lock your strumming arm to a steady internal pulse at 70 BPM.',
          objectiveVi: 'Khóa cổ tay phải đi đều theo máy đếm nhịp ở tốc độ chậm 70 BPM.',
          steps: [
            'Hold the pick loosely at a slight downward angle between thumb pad and curved index side.',
            'Set the metronome to 70 BPM and mute all strings lightly with your fretting hand.',
            'Count "1 & 2 & 3 & 4 &" out loud while keeping steady down-up strokes.'
          ],
          stepsVi: [
            'Thả lỏng cổ tay khi gảy (nếu dùng ngón tay, dùng thịt ngón cái gảy bass và đầu ngón trỏ quạt nhẹ).',
            'Bật máy đếm nhịp ở tốc độ 70 BPM và chạm hờ tay trái lên dây để tập nhịp êm tai.',
            'Đếm đều "1 và 2 và 3 và 4 và" theo từng cú vẩy xuống – lên liên tục không khựng lại.'
          ],
          mistakeFix: 'Mistake: Tensing the wrist on upstrokes. Fix: Let the forearm rotate slightly like shaking water off your hand.',
          mistakeFixVi: 'Lỗi hay gặp: Gồng cứng cổ tay ở nhịp đánh lên. Cách sửa: Thả lỏng cẳng tay xoay nhẹ như động tác vẩy nước.',
          launchLabel: 'Launch 70 BPM Metronome',
          launchLabelVi: 'Mở Máy Đếm Nhịp 70 BPM',
          launchAction: { tab: 'tuner', params: { bpm: 70 } }
        }
      ]
    },
    {
      stage: 2,
      title: 'First Open Chords & Smooth Switches',
      titleVi: 'Hợp Âm Mở Đầu Tiên & Chuyển Thế Tay Mượt',
      goal: 'Build muscle memory for Em, A, D, and G and break the 30-changes-per-minute barrier.',
      goalVi: 'Ghi nhớ cơ bắp cho Em, A, D, G và vượt mốc 30 lần chuyển sạch tiếng mỗi phút.',
      lessons: [
        {
          id: 's2_l1',
          title: '2.1 Em & A Anchor Finger Switch',
          titleVi: '2.1 Chuyển Nhanh Giữa Em và A',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Switch seamlessly between E Minor and A Major.',
          objectiveVi: 'Chuyển mượt từ Mi Thứ (Em) sang La Trưởng (A) không khựng nhịp.',
          steps: [
            'Start on Em (middle & ring on A2 and D2).',
            'Slide down one string set and tuck index/middle/ring into fret 2 for A Major.',
            'Use the Switch Trainer at 60 BPM switching every 4 beats.'
          ],
          stepsVi: [
            'Bắt đầu ở thế bấm Em (ngón giữa ngăn 2 dây A, áp út ngăn 2 dây D).',
            'Trượt cả cụm xuống 1 dây rồi xếp gọn 3 ngón vào ngăn 2 thành thế bấm A Trưởng.',
            'Bật công cụ Tập Chuyển Hợp Âm ở tốc độ 60 BPM, đổi hợp âm sau mỗi 4 phách.'
          ],
          mistakeFix: 'Mistake: Lifting fingers high off the fretboard between chords. Fix: Hover 5 mm above the strings and move as one unit.',
          mistakeFixVi: 'Lỗi hay gặp: Nhấc các ngón lên quá cao khỏi mặt phím khi đổi thế. Cách sửa: Chỉ nhấc hờ cách dây 5 mm và thả xuống cùng lúc.',
          launchLabel: 'Practice Em ↔ A',
          launchLabelVi: 'Tập Chuyển Em ↔ A',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'Em', chordB: 'A', bpm: 60 } }
        },
        {
          id: 's2_l2',
          title: '2.2 D Major & G Major Pivot',
          titleVi: '2.2 Dùng Ngón Neo Giữa D và G (4 Ngón)',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Use the 3rd-fret B-string ring finger anchor between D and 4-finger G.',
          objectiveVi: 'Giữ ngón áp út làm trục xoay tại ngăn 3 dây 2 khi đổi giữa D và G.',
          steps: [
            'Hold D Major and notice your ring finger sits on the 2nd string, 3rd fret.',
            'Keep that ring finger glued down while moving index & middle to the bass strings for 4-finger G.',
            'Test the transition slowly 10 times before turning on the timer.'
          ],
          stepsVi: [
            'Bấm hợp âm D Trưởng và để ý ngón áp út đang nằm ở ngăn 3 dây 2 (dây B).',
            'Giữ nguyên ngón áp út dính trên phím làm điểm tựa, chỉ đưa ngón trỏ và giữa lên dây Bass để bấm G 4 ngón.',
            'Tập chuyển chậm 10 lần giữ nguyên ngón neo trước khi bật nhịp tự động.'
          ],
          mistakeFix: 'Mistake: Picking up all fingers on every switch. Fix: Treat the B-string ring finger as a hinge.',
          mistakeFixVi: 'Lỗi hay gặp: Nhấc hết cả 3–4 ngón lên mỗi lần đổi. Cách sửa: Coi ngón áp út như bản lề giữ thăng bằng cho cả bàn tay.',
          launchLabel: 'Practice D ↔ G (4-Finger)',
          launchLabelVi: 'Tập D ↔ G Có Ngón Neo',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'D', chordB: 'G', voicingB: 1, bpm: 65 } }
        },
        {
          id: 's2_l3',
          title: '2.3 1-Minute Chord Change Benchmark',
          titleVi: '2.3 Bài Kiểm Tra Tốc Độ Chuyển 1 Phút',
          duration: '5 min',
          durationVi: '5 phút',
          objective: 'Log 30+ clean switches in 60 seconds between A and D.',
          objectiveVi: 'Đạt từ 30 lần chuyển sạch sẽ trở lên trong 60 giây giữa hai hợp âm A và D.',
          steps: [
            'Start the 60-second timer in the Switch Trainer.',
            'Play a single clean strum on A, switch to D, strum, and tap Space/+1 Change.',
            'Aim for 30 changes cleanly now, then 60 changes as your fluency benchmark.'
          ],
          stepsVi: [
            'Nhấn Bắt Đầu 60s trong mục Tập Chuyển Hợp Âm.',
            'Quạt 1 cái rõ tiếng trên hợp âm A, đổi sang D rồi bấm phím Space (+1 Lần Chuyển).',
            'Mục tiêu đầu tiên là 30 lần sạch tiếng trong 1 phút, sau đó nâng lên 60 lần khi thành thạo.'
          ],
          mistakeFix: 'Mistake: Rushing sloppy muted chords just for speed. Fix: Only count strums where all chord notes ring clearly.',
          mistakeFixVi: 'Lỗi hay gặp: Đánh nhanh nhưng dây kêu tịt để lấy thành tích. Cách sửa: Chỉ tính điểm khi tất cả các nốt đều vang rõ.',
          launchLabel: 'Start A ↔ D 1-Min Drill',
          launchLabelVi: 'Chạy Thử Thách A ↔ D 60s',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'A', chordB: 'D' } }
        }
      ]
    },
    {
      stage: 3,
      title: 'Full Open Vocabulary & Strumming',
      titleVi: 'Mở Rộng Bộ Hợp Âm C–Am–F & Quạt Chả',
      goal: 'Master C, Am, Dm, and the Old Faithful strum to play complete 4-chord songs.',
      goalVi: 'Làm chủ C, Am, Dm và các điệu rải/quạt cơ bản để đệm hoàn chỉnh một ca khúc.',
      lessons: [
        {
          id: 's3_l1',
          title: '3.1 C Major & A Minor Two-Finger Anchor',
          titleVi: '3.1 Cặp Đô Trưởng (C) & La Thứ (Am) 2 Ngón Neo',
          duration: '7 min',
          durationVi: '7 phút',
          objective: 'Switch between C and Am by moving just ONE finger.',
          objectiveVi: 'Đổi giữa C và Am cực nhanh bằng cách chỉ di chuyển đúng 1 ngón tay.',
          steps: [
            'Form Am: index on B1, middle on D2, ring on G2.',
            'Leave index and middle completely anchored! Only lift your ring finger up to A-string fret 3 for C.',
            'Run 15 slow switches keeping index & middle motionless.'
          ],
          stepsVi: [
            'Bấm hợp âm Am: trỏ ở B1, giữa ở D2, áp út ở G2.',
            'Giữ nguyên bất động ngón trỏ và ngón giữa! Chỉ nhấc mỗi ngón áp út đưa lên ngăn 3 dây 5 để thành C.',
            'Tập chuyển chậm 15 lần với quy tắc 2 ngón trỏ & giữa hoàn toàn đứng yên.'
          ],
          mistakeFix: 'Mistake: Breaking the C/Am hand angle when reaching for A3. Fix: Angle your wrist slightly toward the headstock.',
          mistakeFixVi: 'Lỗi hay gặp: Xoay lệch cổ tay khi với ngón áp út lên ngăn 3. Cách sửa: Hơi nghiêng nhẹ mu bàn tay hướng về đầu đàn.',
          launchLabel: 'Practice C ↔ Am Anchor',
          launchLabelVi: 'Tập C ↔ Am (2 Ngón Neo)',
          launchAction: { tab: 'chords', params: { mode: 'switch', chordA: 'C', chordB: 'Am', bpm: 70 } }
        },
        {
          id: 's3_l2',
          title: '3.2 Mastering the Old Faithful Strum',
          titleVi: '3.2 Làm Chủ Điệu Quạt Acoustic & Rải Ballad',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Internalize Down · Down-Up · Up-Down-Up without freezing your wrist.',
          objectiveVi: 'Quạt mượt điệu Xuống · Xuống-Lên · Lên-Xuống-Lên và rải Ballad không bị khựng cổ tay.',
          steps: [
            'Loop just one chord first (Em or G) with the Old Faithful pattern.',
            'Notice that on the missed beat 3 ("·"), your hand MUST still swing downward past the strings without touching them.',
            'Once automatic at 80 BPM, introduce chord changes on beat 1.'
          ],
          stepsVi: [
            'Tập chạy lặp lại một hợp âm trước (Em hoặc G) để tay phải quen tiết tấu.',
            'Chú ý ở nhịp đánh hụt ("·"), bàn tay VẪN phải vung qua dây theo nhịp nhưng không chạm dây.',
            'Khi đã quen ở 80 BPM, bắt đầu ghép vòng 4 hợp âm G–D–Em–C.'
          ],
          mistakeFix: 'Mistake: Stopping the arm on beat 3, forcing an awkward double upstroke. Fix: Keep steady 8th-note arm motion nonstop.',
          mistakeFixVi: 'Lỗi hay gặp: Dừng tay ở phách 3 khiến hai lần móc lên bị gượng. Cách sửa: Giữ tay quạt lên xuống liên tục như đồng hồ.',
          launchLabel: 'Jam Old Faithful Pattern',
          launchLabelVi: 'Mở Đệm Hát G–D–Em–C',
          launchAction: { tab: 'jam', params: { progressionId: 'pop_g', patternId: 'old_faithful', bpm: 82 } }
        },
        {
          id: 's3_l3',
          title: '3.3 Your First Full 4-Chord Song',
          titleVi: '3.3 Đệm Hoàn Chỉnh Ca Khúc Ballad / Pop 4 Hợp Âm',
          duration: '10 min',
          durationVi: '10 phút',
          objective: 'Play G - D - Em - C smoothly in loop without pausing between bars.',
          objectiveVi: 'Đệm liền mạch vòng G–D–Em–C hoặc rải Ballad Việt C–G–Am–Em không bị trễ phách đầu ô.',
          steps: [
            'Watch the "Up Next" chord preview card two beats before each bar ends.',
            'Keep strumming beat 4& cleanly even if your fretting hand starts lifting a split second early.',
            'Gradually increase BPM from 80 toward 96.'
          ],
          stepsVi: [
            'Liếc mắt xem ô hợp âm "Sắp Tới" trước khi kết thúc ô nhịp hiện tại 1–2 phách.',
            'Tiếp tục quạt đều phách cuối dù tay trái chuẩn bị nhấc sang thế mới.',
            'Tăng tốc độ dần từ 76 BPM lên 92–96 BPM khi đã vững nhịp.'
          ],
          mistakeFix: 'Mistake: Pausing the rhythm hand while finding the next chord. Fix: Never stop the right hand — rhythm beats perfection.',
          mistakeFixVi: 'Lỗi hay gặp: Dừng hẳn tay phải để dò bấm tay trái. Cách sửa: Không bao giờ dừng tay nhịp — giữ đúng nhịp quan trọng hơn hoàn hảo.',
          launchLabel: 'Play G–D–Em–C Jam',
          launchLabelVi: 'Chơi Vòng Đệm G–D–Em–C',
          launchAction: { tab: 'jam', params: { progressionId: 'pop_g', bpm: 84 } }
        }
      ]
    },
    {
      stage: 4,
      title: 'Blues, Rock & Dynamic Rhythm',
      titleVi: 'Tiết Tấu Bolero, Blues & Hợp Âm Màu Sắc',
      goal: 'Add power chords, dominant 7th 12-bar blues, and sus/add9 acoustic sparkle.',
      goalVi: 'Chinh phục hợp âm chặn Power, Blues 7, điệu Bolero Bùm-Chát và màu Sus2/Sus4.',
      lessons: [
        {
          id: 's4_l1',
          title: '4.1 Power Chords & String Muting',
          titleVi: '4.1 Power Chord & Kỹ Thuật Chặn Dây Thừa',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Play movable 2-note/3-note power chords without ringing unwanted open strings.',
          objectiveVi: 'Trượt các thế tay Power Chord di động gọn tiếng mà không bị vang lẫn dây buông.',
          steps: [
            'Shape G5 at fret 3 (root on 6th string) and rest your index finger softly across strings 1–3.',
            'Slide the rigid shape cleanly across E5 - G5 - A5 - C5.',
            'Try lightly resting your picking palm edge near the bridge saddles for tight palm muting.'
          ],
          stepsVi: [
            'Đặt thế G5 tại ngăn 3 (gốc trên dây 6) và thả lỏng phần thân ngón trỏ chạm hờ bịt nhẹ 3 dây dưới.',
            'Giữ nguyên khung ngón tay, trượt gọn dọc cần đàn qua E5 – G5 – A5 – C5.',
            'Thử tỳ nhẹ cạnh lòng bàn tay phải sát ngựa đàn để tạo tiếng đệm Palm Mute gọn chắc.'
          ],
          mistakeFix: 'Mistake: Squeezing the power chord into a full barre by accident. Fix: Only press the fingertips on the 3 bass strings.',
          mistakeFixVi: 'Lỗi hay gặp: Bấm chặt nhầm cả 6 dây làm mất lực ở ngón trỏ. Cách sửa: Chỉ dồn lực đầu ngón vào 2–3 dây trầm.',
          launchLabel: 'Jam Power Chord Riff',
          launchLabelVi: 'Mở Đệm Power Chord',
          launchAction: { tab: 'jam', params: { progressionId: 'punk_power', bpm: 108 } }
        },
        {
          id: 's4_l2',
          title: '4.2 12-Bar Blues in E7, A7 & B7',
          titleVi: '4.2 Vòng Blues 12 Ô Nhịp & Điệu Bolero Bùm–Chát',
          duration: '10 min',
          durationVi: '10 phút',
          objective: 'Track a full 12-bar form using classic dominant 7th voicings.',
          objectiveVi: 'Theo sát cấu trúc 12 ô nhịp với các hợp âm 7 (E7, A7, B7) và nhấn Bass rõ nhịp.',
          steps: [
            'Audit E7, A7, and B7 individually first so B7 feels comfortable.',
            'Follow the 12-bar Jam strip: 4 bars E7, 2 bars A7, 2 bars E7, then B7–A7–E7–B7 turnaround.',
            'Emphasize the bass string on beats 1 and 3.'
          ],
          stepsVi: [
            'Làm quen lần lượt E7, A7 và B7 sao cho ngón tay quen cấu trúc 12 ô.',
            'Nhìn thanh ô nhịp trong tab Đệm Hát: 4 ô E7, 2 ô A7, 2 ô E7 rồi chuyển B7–A7–E7–B7.',
            'Nhấn rõ tiếng Bass ở phách 1 và 3 để tạo cảm giác rộn ràng đúng chất Blues/Bolero.'
          ],
          mistakeFix: 'Mistake: Losing track during bars 1–4 of E7. Fix: Count bars out loud: "1-2-3-4, 2-2-3-4, 3-2-3-4, 4-2-3-4".',
          mistakeFixVi: 'Lỗi hay gặp: Quên số ô ở 4 ô đầu E7. Cách sửa: Đếm thầm số ô ở đầu mỗi phách 1: "1-2-3-4, 2-2-3-4...".',
          launchLabel: 'Play 12-Bar Blues in E',
          launchLabelVi: 'Chơi Vòng Blues 12 Ô',
          launchAction: { tab: 'jam', params: { progressionId: 'blues_e', bpm: 96 } }
        },
        {
          id: 's4_l3',
          title: '4.3 Sus2, Sus4 & Cadd9 Embellishments',
          titleVi: '4.3 Luyến Láyy Với Sus2, Sus4 & Cadd9',
          duration: '7 min',
          durationVi: '7 phút',
          objective: 'Turn static acoustic chords into expressive moving melodies.',
          objectiveVi: 'Tạo giai điệu chuyển động mượt mà ngay bên trong hợp âm Acoustic quen thuộc.',
          steps: [
            'Play D - Dsus4 - D - Dsus2 using just your pinky and middle finger while leaving index & ring anchored.',
            'Try the Folk Cadd9 progression (G - Cadd9 - Em7 - D) for seamless modern acoustic tone.'
          ],
          stepsVi: [
            'Đánh chuỗi D – Dsus4 – D – Dsus2 bằng cách thêm ngón út rồi nhấc ngón giữa trong khi vẫn giữ ngón neo.',
            'Thử vòng Folk G – Cadd9 – Em7 – D để nghe âm thanh trong trẻo hiện đại.'
          ],
          mistakeFix: 'Mistake: Moving the whole hand for sus chords. Fix: Keep the base triad intact and toggle a single finger.',
          mistakeFixVi: 'Lỗi hay gặp: Nhấc cả bàn tay khi gặp hợp âm sus. Cách sửa: Giữ nguyên khung hợp âm gốc và chỉ bật/tắt 1 ngón.',
          launchLabel: 'Jam Sus Ornament Groove',
          launchLabelVi: 'Tập Đệm Hợp Âm Sus',
          launchAction: { tab: 'jam', params: { progressionId: 'sus_groove', bpm: 88 } }
        }
      ]
    },
    {
      stage: 5,
      title: 'Fretboard Navigation & Soloing',
      titleVi: 'Thuộc Nốt Trên Cần Đàn & Solo Ngũ Cung',
      goal: 'Unlock the neck beyond fret 3 with landmark notes and CAGED pentatonic boxes.',
      goalVi: 'Làm chủ tên nốt ngoài ngăn 3 với các chấm mốc và 5 hộp âm giai Ngũ Cung (CAGED).',
      lessons: [
        {
          id: 's5_l1',
          title: '5.1 Mapping Low E & A String Notes',
          titleVi: '5.1 Ghi Nhớ Nốt Chủ Âm Trên Dây 6 & Dây 5',
          duration: '7 min',
          durationVi: '7 phút',
          objective: 'Know every natural note on strings 6 & 5 to place any barre chord or scale instantly.',
          objectiveVi: 'Nhận diện nhanh các nốt trên dây E (6) và A (5) để dịch hợp âm chặn hay tìm tông tức thì.',
          steps: [
            'Memorize the inlay dot landmarks on the 6th string: Fret 3 = G, Fret 5 = A, Fret 7 = B, Fret 8 = C, Fret 10 = D.',
            'Memorize the 5th string dots: Fret 2 = B, Fret 3 = C, Fret 5 = D, Fret 7 = E.',
            'Test yourself with the E & A Barre Roots fretboard quiz.'
          ],
          stepsVi: [
            'Nhớ các chấm mốc trên dây 6: Ngăn 3 = G, Ngăn 5 = A, Ngăn 7 = B, Ngăn 8 = C, Ngăn 10 = D.',
            'Nhớ các chấm mốc trên dây 5: Ngăn 2 = B, Ngăn 3 = C, Ngăn 5 = D, Ngăn 7 = E.',
            'Kiểm tra phản xạ bằng bài tập đoán nốt dây 6 & dây 5.'
          ],
          mistakeFix: 'Mistake: Counting up from open strings every time. Fix: Anchor on frets 3, 5, and 7 directly.',
          mistakeFixVi: 'Lỗi hay gặp: Lúc nào cũng phải đếm từ ngăn 0 lên. Cách sửa: Thuộc thẳng mốc ngăn 3, 5, 7 rồi suy ra ngăn bên cạnh.',
          launchLabel: 'Drill E & A String Notes',
          launchLabelVi: 'Luyện Nốt Dây 6 & Dây 5',
          launchAction: { tab: 'drills', params: { subMode: 'fretboard', scope: 'ea_roots' } }
        },
        {
          id: 's5_l2',
          title: '5.2 A Minor Pentatonic Box 1',
          titleVi: '5.2 Âm Giai Ngũ Cung La Thứ (Box 1)',
          duration: '9 min',
          durationVi: '9 phút',
          objective: 'Play the most versatile guitar soloing box cleanly up and down.',
          objectiveVi: 'Chạy mượt mà hộp thế Ngũ Cung đa năng nhất trên cần đàn ở ngăn 5.',
          steps: [
            'Place your index finger at fret 5 (A root on 6th string) and assign one finger per fret (5-6-7-8).',
            'Pluck upward and downward in Box 1, paying special attention to the highlighted orange Root notes (A).',
            'Listen to how resting phrases on a Root note sounds resolved.'
          ],
          stepsVi: [
            'Đặt ngón trỏ tại ngăn 5 (nốt gốc A trên dây 6), mỗi ngón phụ trách đúng 1 ngăn từ 5–8.',
            'Chạy lên rồi xuống hộp Box 1, chú ý vị trí các nốt Chủ âm (Root) tô màu cam.',
            'Lắng nghe cảm giác câu solo dừng nghỉ đúng nốt Chủ âm nghe êm ái và trọn vẹn.'
          ],
          mistakeFix: 'Mistake: Using only index and ring fingers for everything. Fix: Let your pinky grab the 8th fret on strings 6, 2, and 1.',
          mistakeFixVi: 'Lỗi hay gặp: Chỉ dùng 2 ngón trỏ & áp út để chạy nốt. Cách sửa: Tập cho ngón út bấm ngăn 8 trên dây 6, 2 và 1.',
          launchLabel: 'Open A Minor Pentatonic',
          launchLabelVi: 'Mở Âm Giai Am Pentatonic',
          launchAction: { tab: 'fretboard', params: { root: 9, scaleId: 'minor_pentatonic', position: 1 } }
        },
        {
          id: 's5_l3',
          title: '5.3 Chord-Tone Targeting on the Fretboard',
          titleVi: '5.3 Nhắm Nốt Hợp Âm Khi Solo (Chord-Tone)',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'See how chord shapes live inside your scale boxes.',
          objectiveVi: 'Nhìn thấy dáng hợp âm nằm ẩn ngay bên trong thế bấm âm giai để solo ăn khớp nền nhạc.',
          steps: [
            'In Key of G Major (Full Neck or Box 1), turn on the "I · G" Chord Tone overlay.',
            'Notice how the ringed chord tones outline a playable G chord right inside the scale.',
            'Practice ending short 4-note licks on ringed chord tones.'
          ],
          stepsVi: [
            'Chọn Tone Sol Trưởng (G Major) trên Cần Đàn, bật lớp phủ hợp âm "I · G".',
            'Quan sát các nốt có viền nổi bật xếp đúng thành hình hợp âm G bên trong âm giai.',
            'Tập kết thúc câu solo 4 nốt rơi trúng vào các nốt có viền để câu đàn có hồn.'
          ],
          mistakeFix: 'Mistake: Wandering up and down scale boxes robotically. Fix: Target chord tones on strong beats.',
          mistakeFixVi: 'Lỗi hay gặp: Chạy lên xuống thang âm đều tăm tắp như máy. Cách sửa: Nhắm thẳng nốt hợp âm vào phách mạnh.',
          launchLabel: 'Explore G Major Chord Tones',
          launchLabelVi: 'Xem Nốt Hợp Âm Trên Cần Đàn',
          launchAction: { tab: 'fretboard', params: { root: 7, scaleId: 'major', position: 1, overlayIdx: 0 } }
        }
      ]
    },
    {
      stage: 6,
      title: 'Barre Chords, 7ths & Ear Training',
      titleVi: 'Hợp Âm Chặn (Barre), Bậc 7 & Luyện Tai',
      goal: 'Conquer full barre shapes, colorful jazz 7ths, and recognize sounds by ear.',
      goalVi: 'Chinh phục thế chặn F/Bm nhẹ tay, hợp âm Jazz 7th và nhận diện màu hợp âm bằng tai.',
      lessons: [
        {
          id: 's6_l1',
          title: '6.1 Conquering F Major & Bm Barre Chords',
          titleVi: '6.1 Chinh Phục Hợp Âm Chặn F & Bm Không Mỏi Tay',
          duration: '10 min',
          durationVi: '10 phút',
          objective: 'Build clean barre technique without thumb fatigue.',
          objectiveVi: 'Bấm thế chặn sạch 6 dây bằng đòn bẩy cánh tay thay vì bóp cứng ngón cái.',
          steps: [
            'Start with F Mini-Barre (4 strings) or Gm at fret 3 where string tension is gentler.',
            'Use the side edge of your index finger and pull slightly back with your strumming-side arm counterbalancing.',
            'Practice switching between C and F or G and Bm slowly.'
          ],
          stepsVi: [
            'Bắt đầu từ thế F rút gọn (4 dây) hoặc Gm tại ngăn 3 nơi lực căng dây nhẹ hơn ngăn 1.',
            'Dùng cạnh ngoài hơi cứng của ngón trỏ xoay nhẹ 15° về phía lược đàn thay vì ép phần thịt mềm.',
            'Tập chuyển chậm C ↔ F và G ↔ Bm cho đến khi từng dây vang rõ.'
          ],
          mistakeFix: 'Mistake: Pressing flat fleshy finger pads straight down. Fix: Roll index 15 degrees toward the nut onto its firmer outer edge.',
          mistakeFixVi: 'Lỗi hay gặp: Úp thẳng phần thịt mềm mặt dưới ngón trỏ lên dây. Cách sửa: Lăn nhẹ ngón trỏ 15° sang cạnh ngoài sát thanh phím.',
          launchLabel: 'Inspect F Major Voicings',
          launchLabelVi: 'Xem Các Thế Tay Hợp Âm F',
          launchAction: { tab: 'chords', params: { mode: 'library', chordId: 'F', voicingIdx: 1 } }
        },
        {
          id: 's6_l2',
          title: '6.2 Expressive Major 7th & Minor 7th Colors',
          titleVi: '6.2 Sắc Thái Hợp Âm Maj7 & Min7 Sang Trọng',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Hear and play the lush neo-soul / jazz ii–V–I progression.',
          objectiveVi: 'Cảm nhận màu sắc bay bổng của vòng hòa âm Jazz/Ballad ii–V–I (Dm7 – G7 – Cmaj7).',
          steps: [
            'Compare C Major with Cmaj7 (one finger lifted!) to hear the delicate 7th shimmer.',
            'Jam the Dm7 – G7 – Cmaj7 progression slowly at 80 BPM.'
          ],
          stepsVi: [
            'So sánh tiếng C Trưởng với Cmaj7 (chỉ cần nhấc 1 ngón trỏ!) để nghe độ ngân rất tình.',
            'Chơi thử vòng Dm7 – G7 – Cmaj7 chậm rãi ở 80 BPM.'
          ],
          mistakeFix: 'Mistake: Strumming lush 7th chords too aggressively. Fix: Brush lightly or arpeggiate strings 5-4-3-2.',
          mistakeFixVi: 'Lỗi hay gặp: Quạt quá mạnh làm nhòe màu nốt bậc 7. Cách sửa: Quạt thật nhẹ hoặc rải êm dây 5-4-3-2.',
          launchLabel: 'Jam Jazz ii–V–I',
          launchLabelVi: 'Đệm Vòng Jazz ii–V–I',
          launchAction: { tab: 'jam', params: { progressionId: 'jazz_ii_v_i', bpm: 80 } }
        },
        {
          id: 's6_l3',
          title: '6.3 Hearing Chord Qualities & Intervals',
          titleVi: '6.3 Luyện Tai Phân Biệt Hợp Âm & Quãng',
          duration: '6 min',
          durationVi: '6 phút',
          objective: 'Identify Major, Minor, Dominant 7th, and Major 7th chords purely by ear.',
          objectiveVi: 'Nhận diện tính chất Trưởng, Thứ, 7, Maj7 thuần túy bằng thính giác.',
          steps: [
            'Open the Guitar Ear Trainer in Chord Qualities mode.',
            'Close your eyes while pressing Play Strum, then Play Arpeggio if you need to hear the 3rd or 7th clearly.',
            'Aim for a 10-answer streak.'
          ],
          stepsVi: [
            'Mở tab Luyện Tập → Luyện Tai Cảm Âm ở chế độ Hợp Âm.',
            'Nhắm mắt bấm Nghe Quạt Hợp Âm, nếu chưa rõ hãy bấm Nghe Rải Từng Nốt để nghe bậc 3 & bậc 7.',
            'Thử đạt chuỗi 10 câu đúng liên tiếp!'
          ],
          mistakeFix: 'Mistake: Guessing immediately without hearing the arpeggio. Fix: Sing the lowest and middle notes to feel the major vs minor mood.',
          mistakeFixVi: 'Lỗi hay gặp: Chọn vội khi chưa nghe kỹ màu sắc vui/buồn. Cách sửa: Ngân nga nốt giữa để cảm nhận rõ quãng 3 trưởng vs thứ.',
          launchLabel: 'Start Ear Training Drill',
          launchLabelVi: 'Bắt Đầu Luyện Tai',
          launchAction: { tab: 'drills', params: { subMode: 'ear', earMode: 'chords' } }
        }
      ]
    },
    {
      stage: 7,
      title: 'Nhạc Lý Thực Hành & Dò Tone Bài Hát',
      titleEn: 'Practical Music Theory & Song Key Detection',
      titleVi: 'Nhạc Lý Thực Hành & Dò Tone Bài Hát',
      goal: 'Nắm vững Vòng Bậc 5, bộ 7 hợp âm theo giọng, cấu tạo hợp âm và kỹ năng tự dò tone + kẹp Capo cho mọi ca khúc.',
      goalEn: 'Master the Circle of Fifths, 7 diatonic chords in any key, chord formulas, and song key/Capo detection.',
      goalVi: 'Nắm vững Vòng Bậc 5, bộ 7 hợp âm theo giọng, cấu tạo hợp âm và kỹ năng tự dò tone + kẹp Capo cho mọi ca khúc.',
      lessons: [
        {
          id: 's7_l1',
          title: '7.1 Vòng Bậc 5 & Bộ Hợp Âm Trong Giọng',
          titleEn: '7.1 Circle of Fifths & Diatonic Key Family',
          titleVi: '7.1 Vòng Bậc 5 & Bộ Hợp Âm Trong Giọng',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Hiểu quy luật I–ii–iii–IV–V–vi–vii° và lý do 6 hợp âm hàng xóm luôn hòa hợp với nhau.',
          objectiveEn: 'Understand I–ii–iii–IV–V–vi–vii° and why the 6 neighboring chords naturally belong together.',
          objectiveVi: 'Hiểu quy luật I–ii–iii–IV–V–vi–vii° và lý do 6 hợp âm hàng xóm luôn hòa hợp với nhau.',
          steps: [
            'Mở tab Nhạc Lý (Music Theory) và bấm vào giọng G Major trên Vòng Bậc 5.',
            'Quan sát 6 hợp âm sáng lên xung quanh G: I (G), IV (C), V (D) và 3 hợp âm thứ song song Em, Am, Bm.',
            'Thử chuyển sang giọng Song Song (Relative Minor) Em và nghe sự thay đổi màu sắc chủ âm.'
          ],
          stepsEn: [
            'Open the Music Theory tab and click G Major on the Circle of Fifths.',
            'Observe the 6 illuminated neighbors: I (G), IV (C), V (D) plus relative minors Em, Am, Bm.',
            'Switch to Relative Minor Em to hear how tonal gravity shifts.'
          ],
          stepsVi: [
            'Mở tab Nhạc Lý và bấm vào giọng G Major trên Vòng Bậc 5.',
            'Quan sát 6 hợp âm sáng lên xung quanh G: I (G), IV (C), V (D) và 3 hợp âm thứ song song Em, Am, Bm.',
            'Thử chuyển sang giọng Song Song Em và nghe sự thay đổi màu sắc chủ âm.'
          ],
          mistakeFix: 'Lỗi thường gặp: Học vẹt hợp âm từng bài mà không biết chúng cùng một giọng. Cách sửa: Luôn quy về bậc I–IV–V–vi để nhớ bài nhanh gấp 5 lần.',
          mistakeFixEn: 'Mistake: Memorizing isolated chord lists blindly. Fix: Map songs back to I–IV–V–vi Roman numerals.',
          mistakeFixVi: 'Lỗi thường gặp: Học vẹt hợp âm từng bài mà không biết chúng cùng một giọng. Cách sửa: Luôn quy về bậc I–IV–V–vi để nhớ bài nhanh gấp 5 lần.',
          launchLabel: 'Mở Vòng Bậc 5',
          launchLabelEn: 'Open Circle of Fifths',
          launchLabelVi: 'Mở Vòng Bậc 5',
          launchAction: { tab: 'theory', params: { subMode: 'cof', root: 7, mode: 'major' } }
        },
        {
          id: 's7_l2',
          title: '7.2 Cấu Tạo Hợp Âm & Quãng Trên Cần Đàn',
          titleEn: '7.2 Chord Construction & Fretboard Intervals',
          titleVi: '7.2 Cấu Tạo Hợp Âm & Quãng Trên Cần Đàn',
          duration: '8 min',
          durationVi: '8 phút',
          objective: 'Phân biệt hợp âm Trưởng (1-3-5), Thứ (1-b3-5), 7 (1-3-5-b7), Maj7 (1-3-5-7) và Sus từ công thức quãng.',
          objectiveEn: 'Distinguish Major, Minor, Dominant 7th, Maj7, and Sus chords from interval formulas.',
          objectiveVi: 'Phân biệt hợp âm Trưởng (1-3-5), Thứ (1-b3-5), 7 (1-3-5-b7), Maj7 (1-3-5-7) và Sus từ công thức quãng.',
          steps: [
            'Vào mục Ghép Hợp Âm & Quãng, chọn gốc C rồi đổi lần lượt Major → Minor → Maj7 → 7 → Sus4.',
            'Nghe sự khác biệt chỉ bằng 1 nốt thay đổi (b3 tạo buồn, b7 tạo màu blues/hút về chủ âm).',
            'Bấm nghe các quãng cơ bản từ Quãng 3 thứ đến Quãng 8 để luyện tai.'
          ],
          stepsEn: [
            'Open Chord Builder & Intervals, select root C, and cycle Major → Minor → Maj7 → 7 → Sus4.',
            'Hear how shifting one interval transforms mood (b3 brings warmth/sadness, b7 adds dominant pull).',
            'Click through the 13 interval buttons to train ear recognition.'
          ],
          stepsVi: [
            'Vào mục Ghép Hợp Âm & Quãng, chọn gốc C rồi đổi lần lượt Major → Minor → Maj7 → 7 → Sus4.',
            'Nghe sự khác biệt chỉ bằng 1 nốt thay đổi (b3 tạo buồn, b7 tạo màu blues/hút về chủ âm).',
            'Bấm nghe các quãng cơ bản từ Quãng 3 thứ đến Quãng 8 để luyện tai.'
          ],
          mistakeFix: 'Lỗi thường gặp: Nhầm lẫn giữa C7 (át, căng) và Cmaj7 (êm, bay bổng). Cách sửa: Nghe nốt bậc 7 cách quãng 8 1 cung (b7) hay nửa cung (7 trưởng).',
          mistakeFixEn: 'Mistake: Confusing Dominant 7th (C7) with Major 7th (Cmaj7). Fix: Compare the b7 blues pull vs the dreamy natural 7th.',
          mistakeFixVi: 'Lỗi thường gặp: Nhầm lẫn giữa C7 (át, căng) và Cmaj7 (êm, bay bổng). Cách sửa: Nghe nốt bậc 7 cách quãng 8 1 cung (b7) hay nửa cung (7 trưởng).',
          launchLabel: 'Mở Ghép Hợp Âm',
          launchLabelEn: 'Open Chord Builder',
          launchLabelVi: 'Mở Ghép Hợp Âm',
          launchAction: { tab: 'theory', params: { subMode: 'builder' } }
        },
        {
          id: 's7_l3',
          title: '7.3 Dò Tone Bài Hát & Chọn Thế Tay Capo',
          titleEn: '7.3 Song Key Detection & Smart Capo Shapes',
          titleVi: '7.3 Dò Tone Bài Hát & Chọn Thế Tay Capo',
          duration: '10 min',
          durationVi: '10 phút',
          objective: 'Xác định tone gốc từ file nhạc hoặc danh sách hợp âm và kẹp Capo chuyển về thế bấm dễ.',
          objectiveEn: 'Detect the tonal key from audio files, YouTube, or HopAmChuan sheets and pick easy Capo shapes.',
          objectiveVi: 'Xác định tone gốc từ file nhạc hoặc danh sách hợp âm và kẹp Capo chuyển về thế bấm dễ.',
          steps: [
            'Mở tab Dò Tone & Hợp Âm, chạy thử bài mẫu Eb Major hoặc dán hợp âm một bài hát bạn thích.',
            'Xem các giọng ứng viên, bậc La Mã (I–V–vi–IV) và những hợp âm vay mượn ngoài giọng.',
            'Thử gợi ý Capo 1 (+D) hoặc Capo 3 (+C) để chơi ca khúc tone Eb mà không cần bấm hợp âm chặn.'
          ],
          stepsEn: [
            'Open Song Key Finder, analyze the Eb Major demo track or paste chords from your favorite song.',
            'Inspect top candidate keys, Roman numeral degrees, and any borrowed chords.',
            'Apply Capo 1 (+D shapes) or Capo 3 (+C shapes) to play Eb smoothly with open chords.'
          ],
          stepsVi: [
            'Mở tab Dò Tone & Hợp Âm, chạy thử bài mẫu Eb Major hoặc dán hợp âm một bài hát bạn thích.',
            'Xem các giọng ứng viên, bậc La Mã (I–V–vi–IV) và những hợp âm vay mượn ngoài giọng.',
            'Thử gợi ý Capo 1 (+D) hoặc Capo 3 (+C) để chơi ca khúc tone Eb mà không cần bấm hợp âm chặn.'
          ],
          mistakeFix: 'Lỗi thường gặp: Đánh nguyên tone gốc nhiều dấu giáng/thăng khiến tay mỏi. Cách sửa: Dùng bảng Capo để giữ nguyên cao độ ca sĩ mà vẫn bấm thế mở C hoặc G.',
          mistakeFixEn: 'Mistake: Struggling with dense flat/sharp barre keys. Fix: Use the Capo recommender to unlock open C or G shapes at original pitch.',
          mistakeFixVi: 'Lỗi thường gặp: Đánh nguyên tone gốc nhiều dấu giáng/thăng khiến tay mỏi. Cách sửa: Dùng bảng Capo để giữ nguyên cao độ ca sĩ mà vẫn bấm thế mở C hoặc G.',
          launchLabel: 'Mở Công Cụ Dò Tone',
          launchLabelEn: 'Open Song Key Finder',
          launchLabelVi: 'Mở Công Cụ Dò Tone',
          launchAction: { tab: 'analyzer', params: { subMode: 'audio' } }
        }
      ]
    }
  ];

  const PRACTICE_ROUTINES = [
    {
      id: 'quick_10',
      name: '10-Min Essential Daily',
      nameVi: '10 Phút Khởi Động Hàng Ngày',
      totalMinutes: 10,
      description: 'Ideal daily maintenance for tight timing and crisp chord transitions.',
      descriptionVi: 'Bài tập ngắn giữ cảm giác nhịp, lên dây chuẩn và chuyển hợp âm mượt mỗi ngày.',
      blocks: [
        { title: 'Tune Up & Ear Check', titleVi: 'Lên Dây & Kiểm Tra Cao Độ', minutes: 1, action: { tab: 'tuner', params: { tuning: 'standard' } } },
        { title: '1-Minute Chord Switches (G ↔ C)', titleVi: 'Chuyển Nhanh 1 Phút (G ↔ C)', minutes: 3, action: { tab: 'chords', params: { mode: 'switch', chordA: 'G', chordB: 'C' } } },
        { title: 'Old Faithful Song Jam (G-D-Em-C)', titleVi: 'Đệm Nhịp Vòng G–D–Em–C', minutes: 4, action: { tab: 'jam', params: { progressionId: 'pop_g' } } },
        { title: 'Fretboard Note Sprint', titleVi: 'Ôn Tên Nốt Cần Đàn', minutes: 2, action: { tab: 'drills', params: { subMode: 'fretboard', scope: 'open_5' } } }
      ]
    },
    {
      id: 'campfire_20',
      name: '20-Min Rhythm & Strumming',
      nameVi: '20 Phút Rải Ballad, Bolero & Quạt Chả',
      totalMinutes: 20,
      description: 'Locks in steady 8th-note groove, anchor chords, and 12-bar blues flow.',
      descriptionVi: 'Luyện rải ngón Ballad Việt, điệu Bolero Bùm-Chát, ngón neo và giữ nhịp chắc chắn.',
      blocks: [
        { title: 'Tune & 80 BPM Rhythm Warmup', titleVi: 'Lên Dây & Tập Nhịp 80 BPM', minutes: 3, action: { tab: 'tuner', params: { bpm: 80 } } },
        { title: 'Anchor Switch Ladder (C ↔ Am & D ↔ G)', titleVi: 'Luyện Ngón Neo (C ↔ Am)', minutes: 5, action: { tab: 'chords', params: { mode: 'switch', chordA: 'C', chordB: 'Am', bpm: 72 } } },
        { title: 'V-Pop Canon Fingerpicking (C–G–Am–Em)', titleVi: 'Rải Ballad Canon Việt (C–G–Am–Em)', minutes: 6, action: { tab: 'jam', params: { progressionId: 'vpop_canon_c' } } },
        { title: 'Bolero Classic Turnaround (Dm)', titleVi: 'Đệm Điệu Bolero Cổ Điển (Dm)', minutes: 6, action: { tab: 'jam', params: { progressionId: 'bolero_dm' } } }
      ]
    },
    {
      id: 'neck_15',
      name: '15-Min Fretboard & Ear Builder',
      nameVi: '15 Phút Cần Đàn & Luyện Tai Cảm Âm',
      totalMinutes: 15,
      description: 'Connects pentatonic boxes, neck fluency, and active ear recognition.',
      descriptionVi: 'Kết nối thế bấm âm giai Ngũ Cung, định vị nốt dây trầm và luyện tai nghe hợp âm.',
      blocks: [
        { title: 'A Minor Pentatonic Box 1 & 2', titleVi: 'Âm Giai Am Ngũ Cung Box 1', minutes: 5, action: { tab: 'fretboard', params: { root: 9, scaleId: 'minor_pentatonic', position: 1 } } },
        { title: 'E & A String Landmark Quiz', titleVi: 'Đoán Nốt Mốc Dây 6 & Dây 5', minutes: 4, action: { tab: 'drills', params: { subMode: 'fretboard', scope: 'ea_roots' } } },
        { title: 'Chord Quality Ear Drill', titleVi: 'Luyện Tai Nghe Chất Hợp Âm', minutes: 4, action: { tab: 'drills', params: { subMode: 'ear', earMode: 'chords' } } },
        { title: 'Free Improv over Blues in A', titleVi: 'Ngẫu Hứng Trên Nền Blues La', minutes: 2, action: { tab: 'jam', params: { progressionId: 'blues_a' } } }
      ]
    },
    {
      id: 'theory_tone_15',
      name: '15-Min Music Theory & Tone Detective',
      nameVi: '15 Phút Nhạc Lý & Dò Tone Bài Hát',
      totalMinutes: 15,
      description: 'Master diatonic chords, Capo transposition, and song key detection.',
      descriptionVi: 'Thực hành bộ hợp âm theo giọng, dò tone từ audio/HopAmChuan và chọn Capo thông minh.',
      blocks: [
        { title: 'Circle of Fifths: G & Am Harmony', titleVi: 'Vòng Bậc 5: Bộ Hợp Âm Giọng Sol', minutes: 4, action: { tab: 'theory', params: { subMode: 'cof', root: 7, mode: 'major' } } },
        { title: 'Analyze Song Audio & Track Chords', titleVi: 'Dò Tone & Hợp Âm Từ Audio', minutes: 5, action: { tab: 'analyzer', params: { subMode: 'audio' } } },
        { title: 'Capo Transposition & Chord Sheet', titleVi: 'Phân Tích Sheet Hợp Âm & Capo', minutes: 3, action: { tab: 'analyzer', params: { subMode: 'text' } } },
        { title: 'Song Key & Function Quiz', titleVi: 'Trắc Nghiệm Dò Tone & Bậc', minutes: 3, action: { tab: 'drills', params: { subMode: 'theory' } } }
      ]
    }
  ];

  // ==================== MUSIC THEORY DATASETS & HELPERS ====================
  const CIRCLE_OF_FIFTHS = [
    { pos: 0, majorPc: 0, minorPc: 9, majorLabel: 'C', minorLabel: 'Am', accidentals: '0', accidentalNotes: 'Natural', preferFlats: false },
    { pos: 1, majorPc: 7, minorPc: 4, majorLabel: 'G', minorLabel: 'Em', accidentals: '1♯', accidentalNotes: 'F♯', preferFlats: false },
    { pos: 2, majorPc: 2, minorPc: 11, majorLabel: 'D', minorLabel: 'Bm', accidentals: '2♯', accidentalNotes: 'F♯, C♯', preferFlats: false },
    { pos: 3, majorPc: 9, minorPc: 6, majorLabel: 'A', minorLabel: 'F♯m', accidentals: '3♯', accidentalNotes: 'F♯, C♯, G♯', preferFlats: false },
    { pos: 4, majorPc: 4, minorPc: 1, majorLabel: 'E', minorLabel: 'C♯m', accidentals: '4♯', accidentalNotes: 'F♯, C♯, G♯, D♯', preferFlats: false },
    { pos: 5, majorPc: 11, minorPc: 8, majorLabel: 'B', minorLabel: 'G♯m', accidentals: '5♯', accidentalNotes: 'F♯, C♯, G♯, D♯, A♯', preferFlats: false },
    { pos: 6, majorPc: 6, minorPc: 3, majorLabel: 'F♯/G♭', minorLabel: 'D♯m', accidentals: '6♯/6♭', accidentalNotes: 'F♯–E♯ / B♭–C♭', preferFlats: false },
    { pos: 7, majorPc: 1, minorPc: 10, majorLabel: 'D♭', minorLabel: 'B♭m', accidentals: '5♭', accidentalNotes: 'B♭, E♭, A♭, D♭, G♭', preferFlats: true },
    { pos: 8, majorPc: 8, minorPc: 5, majorLabel: 'A♭', minorLabel: 'Fm', accidentals: '4♭', accidentalNotes: 'B♭, E♭, A♭, D♭', preferFlats: true },
    { pos: 9, majorPc: 3, minorPc: 0, majorLabel: 'E♭', minorLabel: 'Cm', accidentals: '3♭', accidentalNotes: 'B♭, E♭, A♭', preferFlats: true },
    { pos: 10, majorPc: 10, minorPc: 7, majorLabel: 'B♭', minorLabel: 'Gm', accidentals: '2♭', accidentalNotes: 'B♭, E♭', preferFlats: true },
    { pos: 11, majorPc: 5, minorPc: 2, majorLabel: 'F', minorLabel: 'Dm', accidentals: '1♭', accidentalNotes: 'B♭', preferFlats: true }
  ];

  const INTERVALS_TABLE = [
    { semitones: 0, short: 'R / P1', en: 'Unison (Root)', vi: 'Đồng âm (Bậc 1)', quality: 'Perfect', exampleEn: 'Same pitch anchor', exampleVi: 'Cùng cao độ gốc', fretTipEn: 'Same string, same fret', fretTipVi: 'Cùng dây, cùng ngăn' },
    { semitones: 1, short: 'm2 (b2)', en: 'Minor 2nd', vi: 'Quãng 2 thứ', quality: 'Dissonant', exampleEn: 'Jaws theme / Phrygian tension', exampleVi: 'Nhạc Jaws / Rất căng', fretTipEn: '+1 fret on same string', fretTipVi: '+1 ngăn trên cùng dây' },
    { semitones: 2, short: 'M2 (2)', en: 'Major 2nd', vi: 'Quãng 2 trưởng', quality: 'Step', exampleEn: 'Happy Birthday (1st step)', exampleVi: '1 cung chuẩn / Sus2', fretTipEn: '+2 frets on same string', fretTipVi: '+2 ngăn trên cùng dây' },
    { semitones: 3, short: 'm3 (b3)', en: 'Minor 3rd', vi: 'Quãng 3 thứ', quality: 'Sad / Minor', exampleEn: 'Defines Minor chords', exampleVi: 'Tạo màu buồn hợp âm Thứ', fretTipEn: 'Next thinner string, -2 frets (G→B: -1)', fretTipVi: 'Xuống 1 dây dưới, lùi 2 ngăn' },
    { semitones: 4, short: 'M3 (3)', en: 'Major 3rd', vi: 'Quãng 3 trưởng', quality: 'Bright / Major', exampleEn: 'Defines Major chords', exampleVi: 'Tạo màu sáng hợp âm Trưởng', fretTipEn: 'Next thinner string, -1 fret (G→B: 0)', fretTipVi: 'Xuống 1 dây dưới, lùi 1 ngăn' },
    { semitones: 5, short: 'P4 (4)', en: 'Perfect 4th', vi: 'Quãng 4 đúng', quality: 'Open / Sus', exampleEn: 'Here Comes the Bride / Sus4', exampleVi: 'Tiếng mở sáng / Sus4', fretTipEn: 'Same fret on next thinner string', fretTipVi: 'Cùng ngăn ở dây dưới (trừ G→B)' },
    { semitones: 6, short: 'TT (b5/#4)', en: 'Tritone', vi: 'Quãng 4 tăng / 5 giảm', quality: 'Tension', exampleEn: 'Blues b5 & Dim chord core', exampleVi: 'Nốt Blue note / Hợp âm Dim', fretTipEn: 'Next thinner string, +1 fret', fretTipVi: 'Xuống 1 dây dưới, tiến 1 ngăn' },
    { semitones: 7, short: 'P5 (5)', en: 'Perfect 5th', vi: 'Quãng 5 đúng', quality: 'Power / Stable', exampleEn: 'Power chords & Star Wars leap', exampleVi: 'Power chord rock / Rất vững', fretTipEn: 'Next thinner string, +2 frets', fretTipVi: 'Xuống 1 dây dưới, tiến 2 ngăn' },
    { semitones: 8, short: 'm6 (b6)', en: 'Minor 6th', vi: 'Quãng 6 thứ', quality: 'Bittersweet', exampleEn: 'Natural minor vi color', exampleVi: 'Màu trầm buồn cổ điển', fretTipEn: 'Two strings thinner, -2 frets', fretTipVi: 'Cách 2 dây dưới, lùi 2 ngăn' },
    { semitones: 9, short: 'M6 (6)', en: 'Major 6th', vi: 'Quãng 6 trưởng', quality: 'Warm / Jazzy', exampleEn: 'My Bonnie / Acoustic 6th chord', exampleVi: 'Êm ấm, giàu nhạc tính', fretTipEn: 'Two strings thinner, -1 fret', fretTipVi: 'Cách 2 dây dưới, lùi 1 ngăn' },
    { semitones: 10, short: 'm7 (b7)', en: 'Minor 7th', vi: 'Quãng 7 thứ', quality: 'Bluesy / Dom', exampleEn: 'Core of Dominant 7 & Minor 7', exampleVi: 'Tạo màu Blues / Hợp âm 7', fretTipEn: 'Two strings thinner, same fret', fretTipVi: 'Cách 2 dây dưới, cùng ngăn' },
    { semitones: 11, short: 'M7 (7)', en: 'Major 7th', vi: 'Quãng 7 trưởng', quality: 'Dreamy / Lush', exampleEn: 'Take On Me / Maj7 shimmer', exampleVi: 'Bay bổng, lãng mạn (Maj7)', fretTipEn: 'Two strings thinner, +1 fret', fretTipVi: 'Cách 2 dây dưới, tiến 1 ngăn' },
    { semitones: 12, short: 'P8 (8ve)', en: 'Octave', vi: 'Quãng 8 đúng', quality: 'Identity', exampleEn: 'Same note name, double frequency', exampleVi: 'Cùng tên nốt, cao gấp đôi', fretTipEn: '+12 frets or 2 strings down +2 frets', fretTipVi: '+12 ngăn hoặc xuống 2 dây tiến 2 ngăn' }
  ];

  const CHORD_FORMULAS = [
    { id: '', suffix: '', intervals: [0, 4, 7], formula: '1 – 3 – 5', en: 'Major Triad', vi: 'Hợp âm Trưởng', moodEn: 'Bright, stable, uplifting', moodVi: 'Vui tươi, sáng, vững chãi' },
    { id: 'm', suffix: 'm', intervals: [0, 3, 7], formula: '1 – b3 – 5', en: 'Minor Triad', vi: 'Hợp âm Thứ', moodEn: 'Melancholic, emotional, warm', moodVi: 'Buồn, sâu lắng, tình cảm' },
    { id: '7', suffix: '7', intervals: [0, 4, 7, 10], formula: '1 – 3 – 5 – b7', en: 'Dominant 7th', vi: 'Hợp âm Bảy (Át)', moodEn: 'Bluesy tension pulling back to I', moodVi: 'Căng kiểu Blues, hút mạnh về bậc I' },
    { id: 'maj7', suffix: 'maj7', intervals: [0, 4, 7, 11], formula: '1 – 3 – 5 – 7', en: 'Major 7th', vi: 'Trưởng Bảy (Maj7)', moodEn: 'Dreamy, nostalgic, jazz/ballad', moodVi: 'Bay bổng, lãng mạn, sang kiểu Jazz' },
    { id: 'm7', suffix: 'm7', intervals: [0, 3, 7, 10], formula: '1 – b3 – 5 – b7', en: 'Minor 7th', vi: 'Thứ Bảy (m7)', moodEn: 'Smooth, mellow, R&B & neo-soul', moodVi: 'Mượt mà, êm dịu kiểu Acoustic/R&B' },
    { id: 'dim', suffix: 'dim', intervals: [0, 3, 6], formula: '1 – b3 – b5', en: 'Diminished', vi: 'Hợp âm Giảm (Dim)', moodEn: 'Suspenseful passing chord (vii°)', moodVi: 'Hồi hộp, hợp âm dẫn chuyển tiếp' },
    { id: 'aug', suffix: 'aug', intervals: [0, 4, 8], formula: '1 – 3 – #5', en: 'Augmented', vi: 'Hợp âm Tăng (Aug)', moodEn: 'Mysterious, floating lift', moodVi: 'Bí ẩn, lơ lửng dẫn sang bậc IV/vi' },
    { id: 'sus2', suffix: 'sus2', intervals: [0, 2, 7], formula: '1 – 2 – 5', en: 'Suspended 2nd', vi: 'Treo bậc 2 (Sus2)', moodEn: 'Airy, open acoustic sparkle', moodVi: 'Thoáng đãng, mở rộng (không trưởng/thứ)' },
    { id: 'sus4', suffix: 'sus4', intervals: [0, 5, 7], formula: '1 – 4 – 5', en: 'Suspended 4th', vi: 'Treo bậc 4 (Sus4)', moodEn: 'Yearning suspension resolving to 3rd', moodVi: 'Tạo độ treo nhẹ trước khi giải về Trưởng' },
    { id: 'add9', suffix: 'add9', intervals: [0, 4, 7, 2], formula: '1 – 3 – 5 – 9', en: 'Add 9', vi: 'Thêm bậc 9 (Add9)', moodEn: 'Modern pop/acoustic richness', moodVi: 'Hiện đại, dày và rất nịnh tai' }
  ];

  function shouldPreferFlatsForKey(rootPc, mode) {
    const pc = ((rootPc % 12) + 12) % 12;
    if (mode === 'minor') {
      return [0, 2, 3, 5, 7, 10].includes(pc);
    }
    return [1, 3, 5, 8, 10].includes(pc);
  }

  function getKeyDiatonicChords(rootPc, mode) {
    const pc = ((rootPc % 12) + 12) % 12;
    const isMinor = mode === 'minor';
    const preferFlats = shouldPreferFlatsForKey(pc, isMinor ? 'minor' : 'major');
    const scaleInts = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    const romans = isMinor
      ? ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']
      : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
    const qualities = isMinor
      ? ['m', 'dim', '', 'm', 'm', '', '']
      : ['', 'm', 'm', '', '', 'm', 'dim'];
    const functions = isMinor
      ? ['tonic', 'subdominant', 'tonic', 'subdominant', 'dominant', 'subdominant', 'dominant']
      : ['tonic', 'subdominant', 'tonic', 'subdominant', 'dominant', 'tonic', 'dominant'];

    const chords = scaleInts.map((semi, idx) => {
      const chordPc = (pc + semi) % 12;
      const rootName = getNoteName(chordPc, preferFlats);
      const q = qualities[idx];
      const symbol = rootName + q;
      const resolved = resolveChordForSymbol(symbol);
      const intervals = q === 'm' ? [0, 3, 7] : q === 'dim' ? [0, 3, 6] : [0, 4, 7];
      return {
        degree: idx + 1,
        roman: romans[idx],
        rootPc: chordPc,
        quality: q,
        symbol,
        chordId: resolved.id,
        pitchClasses: intervals.map((iv) => (chordPc + iv) % 12),
        notes: intervals.map((iv) => getNoteName((chordPc + iv) % 12, preferFlats)),
        harmonicFunction: functions[idx]
      };
    });

    let harmonicV7 = null;
    if (isMinor) {
      const vPc = (pc + 7) % 12;
      const vName = getNoteName(vPc, preferFlats) + '7';
      const vRes = resolveChordForSymbol(vName);
      harmonicV7 = {
        degree: 5,
        roman: 'V7',
        rootPc: vPc,
        quality: '7',
        symbol: vName,
        chordId: vRes.id,
        pitchClasses: [0, 4, 7, 10].map((iv) => (vPc + iv) % 12),
        notes: [0, 4, 7, 10].map((iv) => getNoteName((vPc + iv) % 12, preferFlats)),
        harmonicFunction: 'dominant'
      };
    }

    return {
      rootPc: pc,
      mode: isMinor ? 'minor' : 'major',
      keySymbol: getNoteName(pc, preferFlats) + (isMinor ? 'm' : ''),
      preferFlats,
      scaleNotes: scaleInts.map((semi) => getNoteName((pc + semi) % 12, preferFlats)),
      chords,
      harmonicV7
    };
  }

  const THEORY_PROGRESSIONS = [
    {
      id: 'tp_pop_4',
      nameEn: 'Universal Pop (I – V – vi – IV)',
      nameVi: 'Vòng Pop Quốc Dân (I – V – vi – IV)',
      romans: ['I', 'V', 'vi', 'IV'],
      mode: 'major',
      defaultRootPc: 7,
      bpm: 94,
      patternId: 'old_faithful',
      descEn: 'The most famous 4-chord loop in modern pop and rock.',
      descVi: 'Vòng 4 hợp âm phổ biến nhất trong nhạc Pop và Acoustic hiện đại.'
    },
    {
      id: 'tp_canon_vpop',
      nameEn: 'Canon / V-Pop Ballad (I–V–vi–iii–IV–I–ii–V)',
      nameVi: 'Vòng Canon / Ballad Việt (I–V–vi–iii–IV–I–ii–V)',
      romans: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'ii', 'V'],
      mode: 'major',
      defaultRootPc: 0,
      bpm: 78,
      patternId: 'acoustic_ballad',
      descEn: 'Flowing bassline descending stepwise through the major scale.',
      descVi: 'Vòng hòa âm kinh điển của hàng trăm bản Ballad Việt Nam và Canon in D.'
    },
    {
      id: 'tp_minor_ballad',
      nameEn: 'Emotional Minor (i – VI – III – VII)',
      nameVi: 'Vòng Thứ Da Diết (i – VI – III – VII)',
      romans: ['i', 'VI', 'III', 'VII'],
      mode: 'minor',
      defaultRootPc: 9,
      bpm: 80,
      patternId: 'acoustic_ballad',
      descEn: 'Starts on the minor tonic and lifts cleanly through the relative major.',
      descVi: 'Rất quen thuộc trong nhạc trẻ buồn (Am – F – C – G).'
    },
    {
      id: 'tp_bolero_v7',
      nameEn: 'Classic Minor Bolero / Slow (i – iv – V7 – i)',
      nameVi: 'Vòng Bolero / Slow Cổ Điển (i – iv – V7 – i)',
      romans: ['i', 'iv', 'V7', 'i'],
      mode: 'minor',
      defaultRootPc: 9,
      bpm: 72,
      patternId: 'half_time',
      descEn: 'Uses the harmonic minor V7 chord (E7 in Am) for dramatic pull back home.',
      descVi: 'Dùng hợp âm bậc V7 (như E7 trong Am) tạo lực hút đặc trưng của Bolero & Trữ tình.'
    },
    {
      id: 'tp_sensitive',
      nameEn: 'Sensitive Female Chord Loop (vi – IV – I – V)',
      nameVi: 'Vòng Tự Sự (vi – IV – I – V)',
      romans: ['vi', 'IV', 'I', 'V'],
      mode: 'major',
      defaultRootPc: 0,
      bpm: 84,
      patternId: 'old_faithful',
      descEn: 'Starts on the emotional vi chord before resolving bright on I.',
      descVi: 'Bắt đầu bằng bậc vi trầm lắng (Am – F – C – G) rất dễ viết giai điệu.'
    },
    {
      id: 'tp_jazz_251',
      nameEn: 'Smooth ii – V – I Turnaround',
      nameVi: 'Vòng Chuyển Tiếp ii – V – I (Jazz/Pop)',
      romans: ['ii', 'V', 'I', 'I'],
      mode: 'major',
      defaultRootPc: 0,
      bpm: 88,
      patternId: 'half_time',
      descEn: 'Subdominant ii moves smoothly into dominant V and resolves to tonic I.',
      descVi: 'Vòng hòa âm xương sống kết đoạn câu hát rất mượt (Dm – G – C).'
    },
    {
      id: 'tp_andalusian',
      nameEn: 'Andalusian / Acoustic Spanish (i – VII – VI – V7)',
      nameVi: 'Vòng Giáng Bậc Acoustic (i – VII – VI – V7)',
      romans: ['i', 'VII', 'VI', 'V7'],
      mode: 'minor',
      defaultRootPc: 9,
      bpm: 96,
      patternId: 'steady_8ths',
      descEn: 'Descending bass step from i down to harmonic V7 (Am–G–F–E7).',
      descVi: 'Âm bass đi xuống từng bậc đầy kịch tính (Am – G – F – E7).'
    },
    {
      id: 'tp_doowop',
      nameEn: 'Vintage 50s (I – vi – IV – V)',
      nameVi: 'Vòng 50s Hoài Cổ (I – vi – IV – V)',
      romans: ['I', 'vi', 'IV', 'V'],
      mode: 'major',
      defaultRootPc: 7,
      bpm: 86,
      patternId: 'steady_8ths',
      descEn: 'Warm, nostalgic major progression popularized in classic ballads.',
      descVi: 'Cảm giác hoài cổ ấm áp, dễ hát theo ở mọi buổi tụ họp (G – Em – C – D).'
    }
  ];

  const DEGREE_EAR_PROFILES = {
    major: [
      {
        roman: 'I',
        degreeIndex: 0,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'tonic',
        bassStepVi: 'Nốt bass giữ nguyên gốc Chủ âm (0 ngăn)',
        bassStepEn: 'Bass anchors directly on the Tonic root (0 semitones)',
        feelVi: 'Điểm tựa vững chắc, êm ái, cảm giác "về nhà" hoàn toàn.',
        feelEn: 'Home base — settled, grounded, zero harmonic tension.',
        cueVi: 'Thường mở đầu đoạn hát và là đích hạ cánh cuối điệp khúc.',
        cueEn: 'Usually opens the verse and lands at the very end of choruses.',
        demoRomans: ['I', 'V', 'I']
      },
      {
        roman: 'IV',
        degreeIndex: 3,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'subdominant',
        bassStepVi: 'Bass tiến lên Quãng 4 (+5 ngăn hoặc xuống 1 dây cùng ngăn)',
        bassStepEn: 'Bass steps up a 4th (+5 frets, or next thinner string same fret)',
        feelVi: 'Mở rộng thoáng đãng, bay lên nhẹ nhàng nhưng không gắt.',
        feelEn: 'Warm, uplifting expansion — opens space without strong tension.',
        cueVi: 'Rất hay dùng để mở đầu điệp khúc hoặc nối sang V để đẩy cao trào.',
        cueEn: 'Classic chorus lift chord; often flows straight into V or back to I.',
        demoRomans: ['I', 'IV', 'I']
      },
      {
        roman: 'V',
        degreeIndex: 4,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'dominant',
        bassStepVi: 'Bass nhảy lên Quãng 5 (+7 ngăn, hoặc dưới 1 dây tiến +2 ngăn)',
        bassStepEn: 'Bass leaps a 5th (+7 frets / power-chord shape, +2 frets thinner string)',
        feelVi: 'Căng tràn và hút cực mạnh về lại Chủ âm I.',
        feelEn: 'Bright magnetic tension demanding resolution straight back to I.',
        cueVi: 'Gần như luôn xuất hiện ngay trước lúc câu hát dứt về I.',
        cueEn: 'Almost always arrives right before a cadence lands back home on I.',
        demoRomans: ['I', 'IV', 'V', 'I']
      },
      {
        roman: 'vi',
        degreeIndex: 5,
        quality: 'Minor',
        qualityVi: 'Thứ (Trầm)',
        qualityEn: 'Minor (Dark)',
        role: 'tonic',
        bassStepVi: 'Bass lùi 3 ngăn từ Chủ âm I xuống Giọng Thứ Song Song',
        bassStepEn: 'Bass steps down 3 semitones to the Relative Minor root',
        feelVi: 'Trầm lắng, tự sự nhưng chuyển từ I sang rất mượt vì chung 2 nốt.',
        feelEn: 'Bittersweet emotional drop — shares 2 notes with I so transitions softly.',
        cueVi: 'Nhịp 3 trong vòng Pop Quốc Dân (I–V–vi–IV) hoặc tạo "kết lừa" (V → vi).',
        cueEn: '3rd chord of the Pop loop (I–V–vi–IV) or classic V → vi deceptive turn.',
        demoRomans: ['I', 'vi', 'IV', 'V']
      },
      {
        roman: 'ii',
        degreeIndex: 1,
        quality: 'Minor',
        qualityVi: 'Thứ (Trầm)',
        qualityEn: 'Minor (Dark)',
        role: 'subdominant',
        bassStepVi: 'Bass nhích lên đúng 1 cung (+2 ngăn) so với Chủ âm I',
        bassStepEn: 'Bass steps up 1 whole step (+2 frets) above the Tonic root',
        feelVi: 'Buồn dịu và có lực đẩy tới, chuẩn bị lấy đà cho hợp âm V.',
        feelEn: 'Warm, purposeful minor pre-dominant color leaning forward into V.',
        cueVi: 'Gặp chuỗi mượt mà sắp về kết bài (ii → V → I) hoặc thay cho IV.',
        cueEn: 'Spot it inside smooth ii → V → I turnarounds instead of IV.',
        demoRomans: ['I', 'ii', 'V', 'I']
      },
      {
        roman: 'iii',
        degreeIndex: 2,
        quality: 'Minor',
        qualityVi: 'Thứ (Trầm)',
        qualityEn: 'Minor (Dark)',
        role: 'tonic',
        bassStepVi: 'Bass tiến 2 cung (+4 ngăn) hoặc lùi nhẹ nửa cung trước IV',
        bassStepEn: 'Bass sits a Major 3rd (+4 frets) above I, half-step below IV',
        feelVi: 'Mơ màng, lửng lơ hoài niệm; ít đứng kết mà làm cầu nối.',
        feelEn: 'Nostalgic, floating minor color linking I cleanly into IV or vi.',
        cueVi: 'Nghe quen tai trong Canon (I–V–vi–iii–IV) hoặc cầu nối dịu I → iii → IV.',
        cueEn: 'Signature bridge in Canon (I–V–vi–iii–IV) and gentle I → iii → IV climbs.',
        demoRomans: ['I', 'iii', 'IV', 'V']
      }
    ],
    minor: [
      {
        roman: 'i',
        degreeIndex: 0,
        quality: 'Minor',
        qualityVi: 'Thứ (Trầm)',
        qualityEn: 'Minor (Dark)',
        role: 'tonic',
        bassStepVi: 'Nốt bass giữ nguyên gốc Thứ Chủ âm (0 ngăn)',
        bassStepEn: 'Bass rests squarely on the Minor Tonic root (0 semitones)',
        feelVi: 'Trung tâm tĩnh lặng, sâu lắng của toàn bộ bài giọng Thứ.',
        feelEn: 'Dark, grounded home chord of a minor-key song.',
        cueVi: 'Mở đầu và khép lại đoạn điệp khúc của đa số bản Ballad / Bolero Thứ.',
        cueEn: 'Anchors both the opening and final resolution of minor ballads.',
        demoRomans: ['i', 'V7', 'i']
      },
      {
        roman: 'iv',
        degreeIndex: 3,
        quality: 'Minor',
        qualityVi: 'Thứ (Trầm)',
        qualityEn: 'Minor (Dark)',
        role: 'subdominant',
        bassStepVi: 'Bass tiến lên Quãng 4 (+5 ngăn / sang dây dưới cùng ngăn)',
        bassStepEn: 'Bass moves up a 4th (+5 frets / thinner string same fret)',
        feelVi: 'Trầm sâu hơn nữa, day dứt và mở ra cao trào buồn.',
        feelEn: 'Deepens the minor mood with sorrowful subdominant lift.',
        cueVi: 'Bước đệm kinh điển ở đầu điệp khúc Bolero / Ballad Thứ (i → iv).',
        cueEn: 'Iconic minor chorus lift (i → iv) before building into V7 or VI.',
        demoRomans: ['i', 'iv', 'i']
      },
      {
        roman: 'V7',
        degreeIndex: 'harmonicV7',
        quality: 'Dom7',
        qualityVi: 'Bảy Át (Căng)',
        qualityEn: 'Dom 7th (Tension)',
        role: 'dominant',
        bassStepVi: 'Bass nhảy lên Quãng 5 (+7 ngăn) — đổi từ Thứ sang 7 căng!',
        bassStepEn: 'Bass leaps a 5th (+7 frets) — sharp Major 3rd + b7 pull!',
        feelVi: 'Rất kịch tính, réo rắt và kéo giật thẳng về hợp âm Thứ i.',
        feelEn: 'Dramatic harmonic-minor tension begging to resolve back to i.',
        cueVi: 'Nghe thấy màu Bảy gắt ngay cuối câu Bolero/Ballad trước khi về i.',
        cueEn: 'Unmistakable Bolero/classical turnaround right before resolving to i.',
        demoRomans: ['i', 'iv', 'V7', 'i']
      },
      {
        roman: 'VI',
        degreeIndex: 5,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'subdominant',
        bassStepVi: 'Bass lùi xuống 2 cung (-4 ngăn) từ i sang hợp âm Trưởng',
        bassStepEn: 'Bass drops a Major 3rd (-4 frets) onto a warm Major chord',
        feelVi: 'Bừng sáng nhẹ nhưng vẫn man mác, giải tỏa phần nào u tối.',
        feelEn: 'Warm bittersweet Major glow opening out from the minor tonic.',
        cueVi: 'Cực phổ biến ngay sau i trong Ballad hiện đại (i → VI → III → VII).',
        cueEn: 'Very common 2nd chord in modern minor progressions (i → VI → III → VII).',
        demoRomans: ['i', 'VI', 'VII', 'i']
      },
      {
        roman: 'VII',
        degreeIndex: 6,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'dominant',
        bassStepVi: 'Bass lùi đúng 1 cung (-2 ngăn) ngay dưới Chủ âm i',
        bassStepEn: 'Bass sits 1 whole step (-2 frets) below the minor Tonic i',
        feelVi: 'Mạnh mẽ, hào sảng kiểu Pop/Rock, đẩy tới sang III hoặc về i.',
        feelEn: 'Driving rock/acoustic lift sitting a whole step below i.',
        cueVi: 'Xuất hiện khi bass đi bậc thang xuống (i → VII → VI) hoặc VII → i.',
        cueEn: 'Classic in descending-bass lines (i → VII → VI) and rock VII → i returns.',
        demoRomans: ['i', 'VII', 'VI', 'V7']
      },
      {
        roman: 'III',
        degreeIndex: 2,
        quality: 'Major',
        qualityVi: 'Trưởng (Sáng)',
        qualityEn: 'Major (Bright)',
        role: 'tonic',
        bassStepVi: 'Bass tiến lên 3 ngăn (+3 ngăn) sang Giọng Trưởng Song Song!',
        bassStepEn: 'Bass steps up 3 semitones to the bright Relative Major!',
        feelVi: 'Sáng bừng hẳn lên như chuyển tạm sang giọng Trưởng đầy hy vọng.',
        feelEn: 'Sudden bright Relative-Major lift inside a minor song.',
        cueVi: 'Đứng ở giữa vòng 4 hợp âm quen thuộc (i → VI → III → VII, như Am–F–C–G).',
        cueEn: 'Bright center of i–VI–III–VII loops (like Am–F–C–G).',
        demoRomans: ['i', 'III', 'VII', 'i']
      }
    ]
  };

  const THEORY_GUIDES = [
    {
      id: 'guide_chromatic',
      titleEn: '1. The 12-Note Chromatic Map & Fretboard Steps',
      titleVi: '1. Hệ 12 Nốt Nhạc & Quy Luật Cung / Nửa Cung Trên Cần Đàn',
      summaryEn: 'Every fret on guitar equals 1 half-step (1 semitone). Only E–F and B–C have no sharp/flat between them.',
      summaryVi: 'Mỗi ngăn đàn guitar tương ứng đúng nửa cung (1 semitone). Chỉ có 2 cặp Mi–Fa (E–F) và Si–Đô (B–C) cách nhau nửa cung, các cặp còn lại đều cách 1 cung (2 ngăn).',
      bulletsEn: [
        '12 chromatic notes: C – C#/Db – D – D#/Eb – E – F – F#/Gb – G – G#/Ab – A – A#/Bb – B.',
        'Note naming on guitar: C (Đô), D (Rê), E (Mi), F (Fa), G (Sol), A (La), B (Si).',
        'Moving +12 frets brings you back to the exact same note one octave higher.'
      ],
      bulletsVi: [
        '12 nốt liên tiếp: C – C#/Db – D – D#/Eb – E – F – F#/Gb – G – G#/Ab – A – A#/Bb – B.',
        'Ký hiệu quốc tế: C = Đô, D = Rê, E = Mi, F = Fa, G = Sol, A = La, B = Si.',
        'Nhớ 2 cặp đặc biệt E–F và B–C cách 1 ngăn; các nốt tự nhiên khác cách 2 ngăn.'
      ]
    },
    {
      id: 'guide_scales',
      titleEn: '2. Major & Minor Scale Formulas & Relative Keys',
      titleVi: '2. Công Thức Âm Giai Trưởng / Thứ & Giọng Song Song',
      summaryEn: 'A scale selects 7 musical notes from the 12 chromatic pitches using a fixed pattern of Whole (2 frets) and Half (1 fret) steps.',
      summaryVi: 'Âm giai chọn ra 7 nốt thuận tai từ 12 nốt dựa trên bước nhảy 1 cung (T = 2 ngăn) và nửa cung (S = 1 ngăn).',
      bulletsEn: [
        'Major Scale formula: W – W – H – W – W – W – H (e.g. C Major: C D E F G A B).',
        'Natural Minor formula: W – H – W – W – H – W – W (e.g. A Minor: A B C D E F G).',
        'Relative Minor sits 3 semitones below Major (C ↔ Am, G ↔ Em, D ↔ Bm): they share the exact same 7 notes and chords!'
      ],
      bulletsVi: [
        'Công thức Trưởng: 1 – 1 – ½ – 1 – 1 – 1 – ½ cung (VD Đô Trưởng: C D E F G A B).',
        'Công thức Thứ tự nhiên: 1 – ½ – 1 – 1 – ½ – 1 – 1 cung (VD La Thứ: A B C D E F G).',
        'Giọng Song Song (lùi 3 nửa cung): C ↔ Am, G ↔ Em, F ↔ Dm dùng chung hoàn toàn bộ 7 nốt và bộ hợp âm!'
      ]
    },
    {
      id: 'guide_chords',
      titleEn: '3. Building Chords & The 6 Core Chords in Any Key',
      titleVi: '3. Quy Luật Cấu Tạo Hợp Âm & Bộ 6 Hợp Âm Trong Một Tone',
      summaryEn: 'Stack every other note of a scale (1st, 3rd, 5th) to create the 7 diatonic chords native to that key.',
      summaryVi: 'Lấy xen kẽ các nốt bậc 1 – 3 – 5 trong âm giai sẽ tạo ra bộ 7 hợp âm tự nhiên luôn hòa quyện trong bài hát.',
      bulletsEn: [
        'Major Key pattern: I (Maj) – ii (min) – iii (min) – IV (Maj) – V (Maj) – vi (min) – vii° (dim).',
        'Natural Minor Key pattern: i (min) – ii° (dim) – III (Maj) – iv (min) – v/V7 – VI (Maj) – VII (Maj).',
        'Three harmonic roles: Tonic (I, vi, iii = home/rest), Subdominant (IV, ii = movement), Dominant (V, V7, vii° = tension wanting to resolve).'
      ],
      bulletsVi: [
        'Giọng Trưởng: I (Trưởng) – ii (Thứ) – iii (Thứ) – IV (Trưởng) – V (Trưởng) – vi (Thứ) – vii° (Dim).',
        'Giọng Thứ: i (Thứ) – ii° (Dim) – III (Trưởng) – iv (Thứ) – v hoặc V7 – VI (Trưởng) – VII (Trưởng).',
        '3 chức năng chính: Chủ âm (I / i / vi: đứng yên), Hạ át (IV / ii: mở rộng), Át âm (V / V7: hút về chủ âm kết câu).'
      ]
    },
    {
      id: 'guide_detect_tone',
      titleEn: '4. 3-Step Method to Detect Any Song’s Key & Pick a Capo',
      titleVi: '4. Mẹo 3 Bước Tự Dò Tone Bài Hát & Kẹp Capo Cực Nhanh',
      summaryEn: 'Combine bass notes, the ending chord, and chord-family matching to pinpoint a song’s key in seconds.',
      summaryVi: 'Kết hợp nghe nốt trầm (bass), hợp âm kết bài và đối chiếu vòng bậc 5 để tìm ra tone bài hát chỉ trong vài giây.',
      bulletsEn: [
        'Step 1 — Listen to the resting/ending chord: 90% of songs begin or resolve firmly onto the Tonic (I or i).',
        'Step 2 — Check Major vs Minor mood & Relative Pair: If chords are C, G, Am, F, check whether phrasing settles on C (bright) or Am (melancholic).',
        'Step 3 — Spot V7 or Borrowed Chords: Seeing E7 alongside Am proves A Minor (harmonic V7). Use Capo so barre-heavy keys (Eb, Bb, F#) turn into C or G shapes!'
      ],
      bulletsVi: [
        'Bước 1 — Nghe hợp âm về đích cuối đoạn điệp khúc: gần 90% bài hát hạ cánh vững vàng về Chủ âm (I hoặc i).',
        'Bước 2 — Phân biệt Song Song: Cùng bộ {C, G, Am, F} nhưng câu hát kết ở C là Đô Trưởng, kết ở Am là La Thứ.',
        'Bước 3 — Nhìn hợp âm chỉ điểm & Chọn Capo: Thấy E7 đi với Am → chắc chắn tone Am! Gặp bài nhiều phím đen (Eb, Bb) → kẹp Capo 1 hoặc 3 để đánh bộ C hoặc G.'
      ]
    },
    {
      id: 'guide_hear_degrees',
      titleEn: '5. How to Hear Chord Degrees Once You Know the Key (I–ii–iii–IV–V–vi)',
      titleVi: '5. Cách Nghe & Bắt Bậc Hợp Âm Khi Đã Biết Tone Chủ (I–ii–iii–IV–V–vi)',
      summaryEn: 'Once the tonic key is locked in, narrow choices down by Major vs Minor color, track the lowest bass note, and match each degree’s gravity.',
      summaryVi: 'Khi đã xác định được tone chủ, bạn chỉ cần chia màu Sáng/Trầm, bám theo nốt trầm (bass) và nhận diện tính cách riêng của 6 bậc chính.',
      bulletsEn: [
        '1) Split Bright vs Dark first: In a Major key, Bright chords can only be I, IV, or V; Dark chords are almost always vi, ii, or iii.',
        '2) Hum the lowest bass note: Moving +5 frets from Tonic leads to IV (subdominant lift), +7 frets leads to V (dominant tension), and −3 frets drops to vi (smooth relative minor).',
        '3) Spot signature progressions: Canon bridge often walks I → V → vi → iii → IV; smooth cadences run ii → V → I; Bolero minor tunes lean hard on iv → V7 → i.',
        '4) Practice daily: Use the interactive Degree Sound Lab right above, then test your ear in Drills → Ear Trainer (Chord Degrees) and verify real songs in Song Analyzer at 0.75x with A–B Loop.'
      ],
      bulletsVi: [
        'Bước 1 — Chia đôi Sáng / Trầm: Nghe hợp âm sáng (Trưởng) trong giọng Trưởng thì khoanh vùng ngay vào I – IV – V; nghe trầm (Thứ) thì chỉ còn vi – ii – iii.',
        'Bước 2 — Ngân theo nốt Bass trầm nhất: Từ gốc I nhích +5 ngăn là IV (mở rộng), nhảy +7 ngăn là V (căng hút về nhà), lùi 3 ngăn là vi (chuyển êm từ sáng sang buồn).',
        'Bước 3 — Bắt mô-típ kinh điển: Điệp khúc bùng sáng hay mở bằng IV; câu kết hay qua ii → V → I; Bolero/Ballad Thứ rất hay nhấn iv → V7 → i.',
        'Bước 4 — Luyện phản xạ mỗi ngày: Bấm nghe đối chiếu ở Phòng Thử Cảm Giác Bậc phía trên, sau đó sang tab Luyện Tập → Nghe Bậc Hợp Âm hoặc bật Dò Tone (0.75x + Lặp A–B) để tự dò bài thật.'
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
    CIRCLE_OF_FIFTHS,
    INTERVALS_TABLE,
    CHORD_FORMULAS,
    THEORY_PROGRESSIONS,
    DEGREE_EAR_PROFILES,
    THEORY_GUIDES,
    midiToFreq,
    getNoteName,
    midiToNoteName,
    getFretMidi,
    transposeChordSymbol,
    getChordById,
    resolveChordForSymbol,
    buildMovableChordVoicing,
    noteTokenToPc,
    shouldPreferFlatsForKey,
    getKeyDiatonicChords,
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
