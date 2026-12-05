(function (rootScope) {
  'use strict';

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Renders an accessible, theme-aware vertical Chord Diagram SVG.
   * String indexing: 0 = 6th (Low E), 5 = 1st (High e).
   */
  function renderChordDiagramSVG(voicing, opts) {
    const options = opts || {};
    const frets = (voicing && voicing.frets) || [-1, -1, -1, -1, -1, -1];
    const fingers = (voicing && voicing.fingers) || [0, 0, 0, 0, 0, 0];
    const barre = voicing && voicing.barre ? voicing.barre : null;
    const leftHanded = Boolean(options.leftHanded);
    const capo = Number(options.capo) || 0;
    const anchorSet = options.anchorStrings instanceof Set ? options.anchorStrings : new Set();
    const interactive = Boolean(options.interactive);
    const compact = Boolean(options.compact);
    const stringNames = options.stringLabels || ['E', 'A', 'D', 'G', 'B', 'e'];

    let minPos = Infinity;
    let maxPos = 0;
    for (let s = 0; s < 6; s += 1) {
      if (frets[s] > 0) {
        if (frets[s] < minPos) minPos = frets[s];
        if (frets[s] > maxPos) maxPos = frets[s];
      }
    }
    const baseFret = maxPos <= 4 || minPos === Infinity ? 1 : minPos;
    const fretCount = 4;

    const width = 210;
    const height = 248;
    const gridLeft = 42;
    const gridRight = 182;
    const gridTop = 44;
    const gridBottom = 204;
    const stringStep = (gridRight - gridLeft) / 5;
    const fretStep = (gridBottom - gridTop) / fretCount;

    const getVisualCol = (s) => (leftHanded ? 5 - s : s);
    const getStringX = (s) => gridLeft + getVisualCol(s) * stringStep;

    const parts = [];
    const cls = compact ? 'fc-chord-svg fc-chord-svg-compact' : 'fc-chord-svg';
    parts.push(
      `<svg class="${cls}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Guitar chord diagram">`
    );

    // Subtle fretboard surface behind strings
    parts.push(
      `<rect x="${gridLeft - 2}" y="${gridTop}" width="${gridRight - gridLeft + 4}" height="${gridBottom - gridTop}" rx="4" fill="var(--content)" />`
    );

    // Horizontal fret wires
    for (let f = 0; f <= fretCount; f += 1) {
      const y = gridTop + f * fretStep;
      const isNut = f === 0 && baseFret === 1;
      const strokeW = isNut ? 6 : 1.5;
      const strokeCol = isNut ? 'var(--foreground)' : 'var(--border)';
      parts.push(
        `<line x1="${gridLeft}" y1="${y}" x2="${gridRight}" y2="${y}" stroke="${strokeCol}" stroke-width="${strokeW}" stroke-linecap="round" />`
      );
    }

    // Base fret or Capo badge
    if (baseFret > 1) {
      parts.push(
        `<text x="${gridLeft - 10}" y="${gridTop + fretStep * 0.62}" text-anchor="end" font-size="13" font-weight="700" fill="var(--foreground)">${baseFret}fr</text>`
      );
    } else if (capo > 0) {
      parts.push(
        `<text x="${gridLeft - 10}" y="${gridTop + 14}" text-anchor="end" font-size="12" font-weight="700" fill="var(--primary)">C${capo}</text>`
      );
    }

    // Vertical string lines (graduated thickness)
    for (let s = 0; s < 6; s += 1) {
      const x = getStringX(s);
      const thickness = 2.6 - s * 0.28;
      const isMuted = frets[s] < 0;
      parts.push(
        `<line x1="${x}" y1="${gridTop}" x2="${x}" y2="${gridBottom}" stroke="${isMuted ? 'var(--muted-foreground)' : 'var(--foreground)'}" stroke-opacity="${isMuted ? '0.35' : '0.7'}" stroke-width="${thickness.toFixed(2)}" />`
      );
    }

    // Open (○) and Muted (×) indicators above nut
    for (let s = 0; s < 6; s += 1) {
      const x = getStringX(s);
      const f = frets[s];
      if (f < 0) {
        parts.push(
          `<text x="${x}" y="${gridTop - 16}" text-anchor="middle" font-size="15" font-weight="700" fill="var(--muted-foreground)">×</text>`
        );
      } else if (f === 0) {
        const isAnchor = anchorSet.has(s);
        parts.push(
          `<circle cx="${x}" cy="${gridTop - 21}" r="7" fill="none" stroke="${isAnchor ? 'var(--success)' : 'var(--foreground)'}" stroke-width="2.2" />`
        );
      }
    }

    // Barre pill
    if (barre && barre.fret >= baseFret && barre.fret < baseFret + fretCount) {
      const relFret = barre.fret - baseFret + 1;
      const cy = gridTop + (relFret - 0.5) * fretStep;
      const xA = getStringX(barre.fromString);
      const xB = getStringX(barre.toString);
      const minX = Math.min(xA, xB) - 11;
      const maxX = Math.max(xA, xB) + 11;
      parts.push(
        `<rect x="${minX}" y="${cy - 11}" width="${maxX - minX}" height="22" rx="11" fill="var(--primary)" />`
      );
    }

    // Fretted note dots
    for (let s = 0; s < 6; s += 1) {
      const f = frets[s];
      if (f > 0) {
        const relFret = f - baseFret + 1;
        if (relFret >= 1 && relFret <= fretCount) {
          const cx = getStringX(s);
          const cy = gridTop + (relFret - 0.5) * fretStep;
          const isAnchor = anchorSet.has(s);
          const fillCol = 'var(--primary)';
          const textCol = 'var(--primary-foreground)';
          const fingerNum = fingers[s] > 0 ? fingers[s] : '';

          if (isAnchor) {
            parts.push(
              `<circle cx="${cx}" cy="${cy}" r="14.5" fill="var(--success)" fill-opacity="0.22" stroke="var(--success)" stroke-width="2.6" />`
            );
          }
          parts.push(`<circle cx="${cx}" cy="${cy}" r="10.5" fill="${fillCol}" />`);
          if (fingerNum) {
            parts.push(
              `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="12" font-weight="700" fill="${textCol}">${fingerNum}</text>`
            );
          }
        }
      }
    }

    // Bottom string labels & interactive pluck strips
    for (let s = 0; s < 6; s += 1) {
      const x = getStringX(s);
      let label = stringNames[s] ? stringNames[s].replace(/[0-9]/g, '') : '';
      if (s === 5 && label === 'E') label = 'e';
      parts.push(
        `<text x="${x}" y="${gridBottom + 24}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--muted-foreground)">${escapeXml(label)}</text>`
      );

      if (interactive && frets[s] >= 0) {
        parts.push(
          `<rect x="${x - 13}" y="${gridTop - 32}" width="26" height="${gridBottom - gridTop + 62}" rx="6" fill="transparent" class="fc-svg-string-hit" data-pluck-string="${s}" tabindex="0" role="button" aria-label="Pluck string ${6 - s}" />`
        );
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders a full 15-fret interactive SVG guitar neck.
   * String indexing: 0 = 6th (Low E, bottom row), 5 = 1st (High e, top row).
   */
  function renderFretboardSVG(opts) {
    const options = opts || {};
    const leftHanded = Boolean(options.leftHanded);
    const capo = Number(options.capo) || 0;
    const tuningLabels = options.tuningLabels || ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
    const notes = Array.isArray(options.notes) ? options.notes : [];
    const labelMode = options.labelMode || 'notes'; // 'notes' | 'intervals' | 'degrees'
    const chordTonePcs = options.chordTonePcs instanceof Set ? options.chordTonePcs : null;
    const boxRange = options.boxRange || null;
    const activeNote = options.activeNote || null; // { stringIdx, fret }
    const mysteryNote = options.mysteryNote || null; // { stringIdx, fret }
    const clickable = options.clickable !== false;
    const maxFret = options.maxFret || 15;

    const width = 920;
    const height = 244;
    const padLeft = leftHanded ? 30 : 54;
    const padRight = leftHanded ? 54 : 30;
    const nutZone = 42;
    const neckTop = 28;
    const neckBottom = 196;
    const neckHeight = neckBottom - neckTop;
    const stringStep = neckHeight / 5;
    const fretsWidth = width - padLeft - padRight - nutZone;

    // Slight realistic fret narrowing toward body
    const fretBoundaries = [0];
    let totalWeight = 0;
    const weights = [];
    for (let f = 1; f <= maxFret; f += 1) {
      const w = Math.pow(0.968, f - 1);
      weights.push(w);
      totalWeight += w;
    }
    let acc = 0;
    for (let f = 1; f <= maxFret; f += 1) {
      acc += weights[f - 1];
      fretBoundaries.push((acc / totalWeight) * fretsWidth);
    }

    function getFretWireX(f) {
      const offset = nutZone + fretBoundaries[f];
      return leftHanded ? width - padRight - offset : padLeft + offset;
    }

    function getFretCenterX(f) {
      if (f === 0) {
        return leftHanded
          ? width - padRight - nutZone * 0.5
          : padLeft + nutZone * 0.5;
      }
      const xPrev = getFretWireX(f - 1);
      const xCurr = getFretWireX(f);
      return (xPrev + xCurr) / 2;
    }

    function getStringY(stringIdx) {
      const row = 5 - stringIdx; // High e (5) on top
      return neckTop + row * stringStep;
    }

    const parts = [];
    parts.push(
      `<svg class="fc-fretboard-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Interactive guitar fretboard">`
    );

    // Fretboard wood surface
    const boardLeft = leftHanded ? padLeft : padLeft + nutZone;
    const boardWidth = fretsWidth;
    parts.push(
      `<rect x="${boardLeft}" y="${neckTop - 8}" width="${boardWidth}" height="${neckHeight + 16}" rx="6" fill="var(--content)" stroke="var(--border)" stroke-width="1.2" />`
    );

    // CAGED position box highlight band
    if (boxRange && boxRange.minFret >= 0 && boxRange.maxFret <= maxFret && boxRange.maxFret - boxRange.minFret < maxFret) {
      const xA = boxRange.minFret === 0 ? getFretCenterX(0) - 18 : getFretWireX(boxRange.minFret - 1);
      const xB = getFretWireX(boxRange.maxFret);
      const bx = Math.min(xA, xB);
      const bw = Math.abs(xB - xA);
      parts.push(
        `<rect x="${bx}" y="${neckTop - 8}" width="${bw}" height="${neckHeight + 16}" rx="4" fill="var(--primary)" fill-opacity="0.1" stroke="var(--primary)" stroke-opacity="0.35" stroke-width="1.2" />`
      );
    }

    // Inlay dots
    const singleInlays = [3, 5, 7, 9, 15];
    singleInlays.forEach((f) => {
      if (f <= maxFret) {
        const cx = getFretCenterX(f);
        const cy = (neckTop + neckBottom) / 2;
        parts.push(`<circle cx="${cx}" cy="${cy}" r="6" fill="var(--muted-foreground)" fill-opacity="0.22" />`);
      }
    });
    if (maxFret >= 12) {
      const cx12 = getFretCenterX(12);
      parts.push(`<circle cx="${cx12}" cy="${neckTop + stringStep * 1.5}" r="6" fill="var(--muted-foreground)" fill-opacity="0.26" />`);
      parts.push(`<circle cx="${cx12}" cy="${neckTop + stringStep * 3.5}" r="6" fill="var(--muted-foreground)" fill-opacity="0.26" />`);
    }

    // Fret wires & nut
    for (let f = 0; f <= maxFret; f += 1) {
      const x = getFretWireX(f);
      const isNut = f === 0;
      parts.push(
        `<line x1="${x}" y1="${neckTop - 8}" x2="${x}" y2="${neckBottom + 8}" stroke="${isNut ? 'var(--foreground)' : 'var(--border)'}" stroke-width="${isNut ? 5.5 : 1.5}" />`
      );
    }

    // Capo bar
    if (capo > 0 && capo <= maxFret) {
      const capoX = getFretCenterX(capo);
      parts.push(
        `<rect x="${capoX - 5}" y="${neckTop - 14}" width="10" height="${neckHeight + 28}" rx="5" fill="var(--warning)" fill-opacity="0.88" />`
      );
    }

    // Fret numbers along bottom
    for (let f = 0; f <= maxFret; f += 1) {
      const cx = getFretCenterX(f);
      const isMarker = [0, 3, 5, 7, 9, 12, 15].includes(f);
      parts.push(
        `<text x="${cx}" y="${neckBottom + 32}" text-anchor="middle" font-size="13" font-weight="${isMarker ? '700' : '500'}" fill="${isMarker ? 'var(--foreground)' : 'var(--muted-foreground)'}">${f}</text>`
      );
    }

    // Strings & Open String Tuning Labels
    for (let s = 0; s < 6; s += 1) {
      const y = getStringY(s);
      const strokeW = 3.0 - s * 0.34;
      const startX = leftHanded ? padLeft : padLeft + nutZone;
      const endX = leftHanded ? width - padRight - nutZone : width - padRight;
      parts.push(
        `<line x1="${startX}" y1="${y}" x2="${endX}" y2="${y}" stroke="var(--foreground)" stroke-opacity="0.6" stroke-width="${strokeW.toFixed(2)}" />`
      );
      const labelX = leftHanded ? width - padRight + 10 : padLeft - 10;
      const anchor = leftHanded ? 'start' : 'end';
      let baseNote = (tuningLabels[s] || '').replace(/[0-9]/g, '');
      if (s === 5 && baseNote === 'E') baseNote = 'e';
      parts.push(
        `<text x="${labelX}" y="${y + 4.5}" text-anchor="${anchor}" font-size="13" font-weight="700" fill="var(--muted-foreground)">${escapeXml(baseNote)}</text>`
      );
    }

    // Scale / Overlay Note lookup map
    const noteMap = new Map();
    notes.forEach((n) => {
      noteMap.set(`${n.stringIdx}_${n.fret}`, n);
    });

    // Render Scale / Highlighted Note Circles
    notes.forEach((n) => {
      if (n.fret < 0 || n.fret > maxFret) return;
      const cx = getFretCenterX(n.fret);
      const cy = getStringY(n.stringIdx);
      const isActive = activeNote && activeNote.stringIdx === n.stringIdx && activeNote.fret === n.fret;
      const isChordTone = chordTonePcs ? chordTonePcs.has(n.pc) : false;

      let fill = 'var(--secondary)';
      let textFill = 'var(--secondary-foreground)';
      let stroke = 'var(--border)';
      let strokeW = 1.4;
      let radius = 12.5;

      if (n.isRoot) {
        fill = 'var(--primary)';
        textFill = 'var(--primary-foreground)';
        stroke = 'var(--primary)';
        radius = 13.5;
      } else if (isChordTone) {
        fill = 'var(--card)';
        textFill = 'var(--foreground)';
        stroke = 'var(--chart-2)';
        strokeW = 2.8;
        radius = 13;
      }

      if (isActive) {
        fill = 'var(--foreground)';
        textFill = 'var(--background)';
        stroke = 'var(--warning)';
        strokeW = 3.2;
        radius = 14.5;
      }

      let labelText = n.noteName;
      if (labelMode === 'intervals') labelText = n.intervalLabel;
      else if (labelMode === 'degrees') labelText = n.degree;

      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`
      );
      parts.push(
        `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="12" font-weight="700" fill="${textFill}">${escapeXml(labelText)}</text>`
      );
    });

    // Active clicked note if not already in scale notes
    if (activeNote && !noteMap.has(`${activeNote.stringIdx}_${activeNote.fret}`)) {
      const cx = getFretCenterX(activeNote.fret);
      const cy = getStringY(activeNote.stringIdx);
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="13.5" fill="var(--foreground)" stroke="var(--warning)" stroke-width="2.8" />`
      );
      if (activeNote.label) {
        parts.push(
          `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--background)">${escapeXml(activeNote.label)}</text>`
        );
      }
    }

    // Mystery quiz target dot
    if (mysteryNote) {
      const cx = getFretCenterX(mysteryNote.fret);
      const cy = getStringY(mysteryNote.stringIdx);
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="15" fill="none" stroke="var(--primary)" stroke-width="2.2" stroke-opacity="0.55" />`
      );
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="12.5" fill="var(--primary)" />`
      );
      parts.push(
        `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="13" font-weight="800" fill="var(--primary-foreground)">${escapeXml(mysteryNote.label || '?')}</text>`
      );
    }

    // Clickable hit targets over every string × fret (0..maxFret)
    if (clickable) {
      for (let s = 0; s < 6; s += 1) {
        const cy = getStringY(s);
        for (let f = 0; f <= maxFret; f += 1) {
          const cx = getFretCenterX(f);
          const halfW = f === 0 ? 18 : Math.min(24, Math.abs(getFretWireX(f) - getFretWireX(f - 1)) / 2);
          parts.push(
            `<rect x="${cx - halfW}" y="${cy - 14}" width="${halfW * 2}" height="28" rx="6" fill="transparent" class="fc-svg-fret-hit" data-fret-string="${s}" data-fret-num="${f}" role="button" tabindex="0" aria-label="String ${6 - s} Fret ${f}" />`
          );
        }
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders the Chromatic Tuner semicircular arc gauge (-50 to +50 cents).
   */
  function renderTunerGaugeSVG(cents, isInTune, isActive) {
    const clamped = Math.max(-50, Math.min(50, Number(cents) || 0));
    const width = 320;
    const height = 178;
    const cx = 160;
    const cy = 148;
    const radius = 110;

    function polarToXY(degFromTop, r) {
      const rad = ((degFromTop - 90) * Math.PI) / 180;
      return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad)
      };
    }

    function arcPath(degStart, degEnd, r) {
      const p1 = polarToXY(degStart, r);
      const p2 = polarToXY(degEnd, r);
      return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }

    // Map -50..+50 cents to -72deg..+72deg
    const angleDeg = (clamped / 50) * 72;
    const needleTip = polarToXY(isActive ? angleDeg : 0, radius - 14);
    const zoneColor = !isActive
      ? 'var(--muted-foreground)'
      : isInTune
      ? 'var(--success)'
      : Math.abs(clamped) <= 18
      ? 'var(--warning)'
      : 'var(--error)';

    const parts = [];
    parts.push(`<svg class="fc-tuner-gauge" viewBox="0 0 ${width} ${height}" role="img" aria-label="Pitch tuning meter">`);

    // Outer background arc
    parts.push(
      `<path d="${arcPath(-72, 72, radius)}" fill="none" stroke="var(--border)" stroke-width="14" stroke-linecap="round" />`
    );
    // Green center lock zone (-5 to +5 cents => -7.2deg to +7.2deg)
    parts.push(
      `<path d="${arcPath(-7.2, 7.2, radius)}" fill="none" stroke="var(--success)" stroke-width="14" stroke-opacity="${isInTune && isActive ? '0.95' : '0.45'}" stroke-linecap="round" />`
    );

    // Tick marks every 10 cents
    for (let c = -50; c <= 50; c += 10) {
      const deg = (c / 50) * 72;
      const inner = polarToXY(deg, radius - 16);
      const outer = polarToXY(deg, radius - (c === 0 ? 4 : 9));
      parts.push(
        `<line x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="${c === 0 ? 'var(--success)' : 'var(--muted-foreground)'}" stroke-width="${c === 0 ? 2.5 : 1.4}" />`
      );
    }

    // Scale labels (-50, 0, +50)
    const leftLbl = polarToXY(-72, radius + 22);
    const topLbl = polarToXY(0, radius + 22);
    const rightLbl = polarToXY(72, radius + 22);
    parts.push(`<text x="${leftLbl.x.toFixed(1)}" y="${leftLbl.y.toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--muted-foreground)">-50¢</text>`);
    parts.push(`<text x="${topLbl.x.toFixed(1)}" y="${topLbl.y.toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--success)">0</text>`);
    parts.push(`<text x="${rightLbl.x.toFixed(1)}" y="${rightLbl.y.toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--muted-foreground)">+50¢</text>`);

    // Needle
    parts.push(
      `<line x1="${cx}" y1="${cy}" x2="${needleTip.x.toFixed(1)}" y2="${needleTip.y.toFixed(1)}" stroke="${zoneColor}" stroke-width="3.5" stroke-linecap="round" />`
    );
    parts.push(`<circle cx="${cx}" cy="${cy}" r="8" fill="${zoneColor}" />`);

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders an interactive Strumming Pattern Rail SVG.
   */
  function renderStrumRailSVG(pattern, activeSlotIdx, interactive) {
    const slots = (pattern && pattern.slots) || ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'];
    const count = slots.length;
    const isSixEight = Boolean(pattern && (pattern.timeSig === '6/8' || (count === 6 && (slots.includes('1') || slots.includes('2') || slots.includes('3')))));
    const width = 480;
    const height = 96;
    const padX = 8;
    const gap = 6;
    const slotW = (width - padX * 2 - gap * (count - 1)) / count;

    const glyphMap = {
      D: '↓',
      U: '↑',
      x: '×',
      B: 'B',
      P: '♫',
      '3': '③',
      '2': '②',
      '1': '①',
      '-': '·'
    };

    const parts = [];
    parts.push(`<svg class="fc-strum-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Strumming and fingerpicking pattern">`);

    for (let i = 0; i < count; i += 1) {
      const sym = slots[i];
      const x = padX + i * (slotW + gap);
      const isActive = activeSlotIdx === i;
      const isDownBeat = isSixEight ? (i === 0 || i === 3) : i % 2 === 0;
      const beatLabel = isSixEight ? String(i + 1) : isDownBeat ? String(Math.floor(i / 2) + 1) : '&';

      const bgFill = isActive
        ? 'var(--primary)'
        : sym === '-'
        ? 'var(--content)'
        : 'var(--secondary)';
      const borderCol = isActive ? 'var(--primary)' : 'var(--border)';
      const textCol = isActive
        ? 'var(--primary-foreground)'
        : sym === '-'
        ? 'var(--muted-foreground)'
        : sym === 'B' || sym === 'P' || sym === '3' || sym === '2' || sym === '1'
        ? 'var(--primary)'
        : 'var(--foreground)';

      parts.push(
        `<rect x="${x.toFixed(1)}" y="6" width="${slotW.toFixed(1)}" height="56" rx="8" fill="${bgFill}" stroke="${borderCol}" stroke-width="1.5" />`
      );
      parts.push(
        `<text x="${(x + slotW / 2).toFixed(1)}" y="41" text-anchor="middle" font-size="22" font-weight="800" fill="${textCol}">${glyphMap[sym] || sym}</text>`
      );
      parts.push(
        `<text x="${(x + slotW / 2).toFixed(1)}" y="84" text-anchor="middle" font-size="15" font-weight="${isDownBeat ? '700' : '500'}" fill="${isActive ? 'var(--primary)' : isDownBeat ? 'var(--foreground)' : 'var(--muted-foreground)'}">${beatLabel}</text>`
      );

      if (interactive) {
        parts.push(
          `<rect x="${x.toFixed(1)}" y="6" width="${slotW.toFixed(1)}" height="56" rx="8" fill="transparent" class="fc-svg-strum-hit" data-strum-slot="${i}" role="button" tabindex="0" aria-label="Toggle beat ${beatLabel}" />`
        );
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders an interactive 12-wedge Circle of Fifths SVG (Outer Major + Inner Relative Minor).
   * Highlights the active key and its 6-chord diatonic neighborhood (IV, I, V + ii, vi, iii).
   */
  function renderCircleOfFifthsSVG(entries, activeRootPc, activeMode) {
    const list = Array.isArray(entries) && entries.length === 12 ? entries : [];
    const width = 380;
    const height = 380;
    const cx = 190;
    const cy = 190;

    const rOuterMax = 178;
    const rOuterMin = 114;
    const rInnerMax = 110;
    const rInnerMin = 62;

    const activePos = list.findIndex((e) =>
      activeMode === 'minor' ? e.minorPc === activeRootPc : e.majorPc === activeRootPc
    );
    const neighborSet = new Set();
    if (activePos >= 0) {
      neighborSet.add((activePos + 11) % 12);
      neighborSet.add(activePos);
      neighborSet.add((activePos + 1) % 12);
    }

    function polar(deg, r) {
      const rad = ((deg - 90) * Math.PI) / 180;
      return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad)
      };
    }

    function sectorPath(degA, degB, rIn, rOut) {
      const p1 = polar(degA, rOut);
      const p2 = polar(degB, rOut);
      const p3 = polar(degB, rIn);
      const p4 = polar(degA, rIn);
      return [
        `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
        `A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
        `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
        `A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
        'Z'
      ].join(' ');
    }

    const parts = [];
    parts.push(`<svg class="fc-cof-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Interactive Circle of Fifths">`);

    list.forEach((item, idx) => {
      const centerDeg = idx * 30;
      const degStart = centerDeg - 14.4;
      const degEnd = centerDeg + 14.4;
      const isNeighbor = neighborSet.has(idx);
      const isActiveMajor = activeMode !== 'minor' && item.majorPc === activeRootPc;
      const isActiveMinor = activeMode === 'minor' && item.minorPc === activeRootPc;

      // Outer Major Wedge
      const outerFill = isActiveMajor
        ? 'var(--primary)'
        : isNeighbor
        ? 'var(--accent)'
        : 'var(--content)';
      const outerStroke = isActiveMajor
        ? 'var(--primary)'
        : isNeighbor
        ? 'var(--primary)'
        : 'var(--border)';
      const outerText = isActiveMajor ? 'var(--primary-foreground)' : 'var(--foreground)';

      parts.push(
        `<path d="${sectorPath(degStart, degEnd, rOuterMin, rOuterMax)}" fill="${outerFill}" stroke="${outerStroke}" stroke-width="${isNeighbor ? 1.8 : 1.2}" class="fc-cof-wedge" data-cof-root="${item.majorPc}" data-cof-mode="major" role="button" tabindex="0" aria-label="${escapeXml(item.majorLabel)} Major" />`
      );
      const posOuter = polar(centerDeg, (rOuterMin + rOuterMax) / 2);
      parts.push(
        `<text x="${posOuter.x.toFixed(1)}" y="${(posOuter.y + 5).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="800" fill="${outerText}" style="pointer-events:none;">${escapeXml(item.majorLabel)}</text>`
      );

      // Inner Relative Minor Wedge
      const innerFill = isActiveMinor
        ? 'var(--primary)'
        : isNeighbor
        ? 'var(--secondary)'
        : 'var(--card)';
      const innerStroke = isActiveMinor
        ? 'var(--primary)'
        : isNeighbor
        ? 'var(--chart-2)'
        : 'var(--border)';
      const innerText = isActiveMinor ? 'var(--primary-foreground)' : 'var(--foreground)';

      parts.push(
        `<path d="${sectorPath(degStart, degEnd, rInnerMin, rInnerMax)}" fill="${innerFill}" stroke="${innerStroke}" stroke-width="${isNeighbor ? 1.6 : 1.1}" class="fc-cof-wedge" data-cof-root="${item.minorPc}" data-cof-mode="minor" role="button" tabindex="0" aria-label="${escapeXml(item.minorLabel)} Minor" />`
      );
      const posInner = polar(centerDeg, (rInnerMin + rInnerMax) / 2);
      parts.push(
        `<text x="${posInner.x.toFixed(1)}" y="${(posInner.y + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="${innerText}" style="pointer-events:none;">${escapeXml(item.minorLabel)}</text>`
      );
    });

    // Center Summary Medallion
    const activeItem = activePos >= 0 ? list[activePos] : list[0];
    const centerTitle = activeItem
      ? activeMode === 'minor'
        ? activeItem.minorLabel
        : activeItem.majorLabel
      : 'C';
    const centerPair = activeItem
      ? activeMode === 'minor'
        ? `↔ ${activeItem.majorLabel}`
        : `↔ ${activeItem.minorLabel}`
      : '↔ Am';
    const centerSig = activeItem ? activeItem.accidentals : '0';

    parts.push(`<circle cx="${cx}" cy="${cy}" r="56" fill="var(--card)" stroke="var(--primary)" stroke-width="2.2" />`);
    parts.push(
      `<text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="22" font-weight="800" fill="var(--foreground)">${escapeXml(centerTitle)}</text>`
    );
    parts.push(
      `<text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--muted-foreground)">${escapeXml(centerPair)}</text>`
    );
    parts.push(
      `<text x="${cx}" y="${cy + 30}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--primary)">${escapeXml(centerSig)}</text>`
    );

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders a 12-pitch-class Chromagram SVG bar chart (C through B).
   */
  function renderChromagramSVG(chroma12, bassChroma12, highlightPcs) {
    const labels = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const chroma = chroma12 && chroma12.length === 12 ? chroma12 : new Array(12).fill(0);
    const bass = bassChroma12 && bassChroma12.length === 12 ? bassChroma12 : null;
    const hlSet = highlightPcs instanceof Set ? highlightPcs : new Set();

    const width = 480;
    const height = 148;
    const padX = 12;
    const topY = 14;
    const barBottom = 116;
    const maxH = barBottom - topY;
    const gap = 6;
    const barW = (width - padX * 2 - gap * 11) / 12;

    let maxVal = 0.25;
    for (let i = 0; i < 12; i += 1) {
      if (chroma[i] > maxVal) maxVal = chroma[i];
    }

    const parts = [];
    parts.push(`<svg class="fc-chroma-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="12-note Chromagram">`);
    parts.push(`<line x1="${padX}" y1="${barBottom}" x2="${width - padX}" y2="${barBottom}" stroke="var(--border)" stroke-width="1.2" />`);

    for (let pc = 0; pc < 12; pc += 1) {
      const x = padX + pc * (barW + gap);
      const norm = Math.max(0, Math.min(1, chroma[pc] / maxVal));
      const h = Math.max(4, norm * maxH);
      const y = barBottom - h;
      const isHighlighted = hlSet.has(pc);
      const fill = isHighlighted ? 'var(--primary)' : 'var(--secondary)';
      const stroke = isHighlighted ? 'var(--primary)' : 'var(--border)';

      parts.push(
        `<rect x="${x.toFixed(1)}" y="${topY}" width="${barW.toFixed(1)}" height="${maxH}" rx="4" fill="var(--content)" />`
      );
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1" />`
      );

      if (bass && bass[pc] > 0.35) {
        parts.push(
          `<circle cx="${(x + barW / 2).toFixed(1)}" cy="${barBottom - 6}" r="3.5" fill="var(--chart-2)" />`
        );
      }

      parts.push(
        `<text x="${(x + barW / 2).toFixed(1)}" y="${barBottom + 18}" text-anchor="middle" font-size="12" font-weight="${isHighlighted ? '800' : '600'}" fill="${isHighlighted ? 'var(--primary)' : 'var(--muted-foreground)'}">${labels[pc]}</text>`
      );
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * Renders an audio waveform + synchronized chord timeline with playhead, A-B loop region & click-to-seek.
   */
  function renderWaveformTimelineSVG(peaks, segments, durationSec, currentTimeSec, loopRange) {
    const pkList = peaks && peaks.length ? peaks : new Array(100).fill(0.12);
    const segs = Array.isArray(segments) ? segments : [];
    const dur = Math.max(0.1, Number(durationSec) || 1);
    const cur = Math.max(0, Math.min(dur, Number(currentTimeSec) || 0));

    const width = 760;
    const height = 148;
    const padX = 10;
    const plotW = width - padX * 2;
    const waveTop = 10;
    const waveBottom = 90;
    const waveMid = (waveTop + waveBottom) / 2;
    const waveHalfH = (waveBottom - waveTop) / 2;

    const parts = [];
    parts.push(`<svg class="fc-waveform-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Audio waveform and chord timeline">`);
    parts.push(`<rect x="${padX}" y="6" width="${plotW}" height="88" rx="6" fill="var(--content)" stroke="var(--border)" stroke-width="1" />`);

    // Optional A-B loop highlight behind waveform
    const loopA = loopRange && loopRange.a !== null && loopRange.a !== undefined ? Math.max(0, Math.min(dur, Number(loopRange.a))) : null;
    const loopB = loopRange && loopRange.b !== null && loopRange.b !== undefined ? Math.max(0, Math.min(dur, Number(loopRange.b))) : null;
    if (loopA !== null && loopB !== null && loopB > loopA) {
      const xA = padX + (loopA / dur) * plotW;
      const xB = padX + (loopB / dur) * plotW;
      parts.push(
        `<rect x="${xA.toFixed(1)}" y="6" width="${Math.max(2, xB - xA).toFixed(1)}" height="88" fill="var(--primary)" fill-opacity="0.14" />`
      );
    }

    // Waveform amplitude bars
    const barStep = plotW / pkList.length;
    const barW = Math.max(1.5, barStep * 0.65);
    const playheadX = padX + (cur / dur) * plotW;

    for (let i = 0; i < pkList.length; i += 1) {
      const bx = padX + i * barStep;
      const amp = Math.max(0.06, Math.min(1, pkList[i]));
      const h = amp * waveHalfH * 1.85;
      const y = waveMid - h / 2;
      const isPast = bx <= playheadX;
      parts.push(
        `<rect x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${isPast ? 'var(--primary)' : 'var(--muted-foreground)'}" fill-opacity="${isPast ? '0.85' : '0.35'}" />`
      );
    }

    // Chord blocks along bottom lane
    const laneY = 102;
    const laneH = 34;
    segs.forEach((seg) => {
      const x1 = padX + (seg.startSec / dur) * plotW;
      const x2 = padX + (seg.endSec / dur) * plotW;
      const w = Math.max(2, x2 - x1 - 2);
      const isActive = cur >= seg.startSec && cur < seg.endSec;
      const fill = isActive
        ? 'var(--primary)'
        : seg.symbol === 'N'
        ? 'var(--content)'
        : !seg.inKey
        ? 'var(--secondary)'
        : 'var(--card)';
      const border = isActive
        ? 'var(--primary)'
        : !seg.inKey
        ? 'var(--warning)'
        : 'var(--border)';
      const textCol = isActive ? 'var(--primary-foreground)' : 'var(--foreground)';

      parts.push(
        `<rect x="${x1.toFixed(1)}" y="${laneY}" width="${w.toFixed(1)}" height="${laneH}" rx="5" fill="${fill}" stroke="${border}" stroke-width="1.3" />`
      );
      if (w >= 28 && seg.symbol !== 'N') {
        parts.push(
          `<text x="${(x1 + w / 2).toFixed(1)}" y="${laneY + 21}" text-anchor="middle" font-size="12" font-weight="700" fill="${textCol}">${escapeXml(seg.symbol)}</text>`
        );
      }
    });

    // A / B loop markers
    if (loopA !== null) {
      const xA = padX + (loopA / dur) * plotW;
      parts.push(`<line x1="${xA.toFixed(1)}" y1="6" x2="${xA.toFixed(1)}" y2="94" stroke="var(--success)" stroke-width="2" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${Math.min(width - 20, xA + 4).toFixed(1)}" y="20" font-size="12" font-weight="800" fill="var(--success)">A</text>`);
    }
    if (loopB !== null) {
      const xB = padX + (loopB / dur) * plotW;
      parts.push(`<line x1="${xB.toFixed(1)}" y1="6" x2="${xB.toFixed(1)}" y2="94" stroke="var(--chart-2)" stroke-width="2" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${Math.max(padX + 12, xB - 12).toFixed(1)}" y="20" font-size="12" font-weight="800" fill="var(--chart-2)">B</text>`);
    }

    // Playhead cursor line
    parts.push(
      `<line x1="${playheadX.toFixed(1)}" y1="6" x2="${playheadX.toFixed(1)}" y2="140" stroke="var(--warning)" stroke-width="2.4" stroke-linecap="round" />`
    );

    // Clickable seek hit area
    parts.push(
      `<rect x="${padX}" y="6" width="${plotW}" height="136" fill="transparent" style="cursor:pointer;" data-seek-target="1" />`
    );

    parts.push('</svg>');
    return parts.join('');
  }

  const exported = {
    renderChordDiagramSVG,
    renderFretboardSVG,
    renderTunerGaugeSVG,
    renderStrumRailSVG,
    renderCircleOfFifthsSVG,
    renderChromagramSVG,
    renderWaveformTimelineSVG
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (rootScope) {
    rootScope.FretCraftSVG = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
