import { ChartNote, DifficultyChartSpec, DifficultyId, NoteType, PhraseBlock } from '../types';

export const DIFFICULTY_ORDER: DifficultyId[] = ['medium', 'hard', 'master', 'extreme'];

export const DIFFICULTY_META: Record<
  DifficultyId,
  { id: DifficultyId; nameEn: string; nameZh: string; color: string; shortTag: string }
> = {
  medium: {
    id: 'medium',
    nameEn: 'Medium',
    nameZh: '中等',
    color: '#38e8ff',
    shortTag: 'MED',
  },
  hard: {
    id: 'hard',
    nameEn: 'Hard',
    nameZh: '困難',
    color: '#ffd15c',
    shortTag: 'HRD',
  },
  master: {
    id: 'master',
    nameEn: 'Master',
    nameZh: '大師',
    color: '#ff3e9d',
    shortTag: 'MST',
  },
  extreme: {
    id: 'extreme',
    nameEn: 'Extreme',
    nameZh: '極限',
    color: '#ff5733',
    shortTag: 'EXT',
  },
};

type Lane = 0 | 1 | 2 | 3;

function flickForLane(lane: Lane, bias: number): NoteType {
  if (lane === 0) return bias % 3 === 0 ? 'flick_up' : 'flick_left';
  if (lane === 3) return bias % 3 === 0 ? 'flick_up' : 'flick_right';
  return bias % 3 === 0 ? 'flick_left' : bias % 3 === 1 ? 'flick_right' : 'flick_up';
}

function mirrorLane(lane: Lane, flip: boolean): Lane {
  return (flip ? 3 - lane : lane) as Lane;
}

export function buildChartNotes(totalBeats: number, blocks: PhraseBlock[]): ChartNote[] {
  const notes: ChartNote[] = [];
  let nextId = 1;
  const laneBusyUntil = [-10, -10, -10, -10];

  const canPlace = (lane: Lane, beat: number, minGap = 0.2): boolean => {
    return beat >= laneBusyUntil[lane] + minGap - 1e-4;
  };

  const addTap = (lane: Lane, beat: number, type: NoteType = 'tap', minGap = 0.2): boolean => {
    if (beat < 1.5 || beat >= totalBeats - 1.25) return false;
    if (!canPlace(lane, beat, minGap)) return false;
    notes.push({ id: nextId++, lane, beat: Math.round(beat * 1000) / 1000, type });
    laneBusyUntil[lane] = beat;
    return true;
  };

  const addChord = (l1: Lane, l2: Lane, beat: number, t1: NoteType = 'tap', t2: NoteType = 'tap', minGap = 0.2): void => {
    addTap(l1, beat, t1, minGap);
    if (l2 !== l1) addTap(l2, beat, t2, minGap);
  };

  const addHold = (lane: Lane, beat: number, duration: number, minGap = 0.2): boolean => {
    const endBeat = beat + duration;
    if (beat < 1.5 || endBeat >= totalBeats - 1.0) return false;
    if (!canPlace(lane, beat, minGap)) return false;
    notes.push({
      id: nextId++,
      lane,
      beat: Math.round(beat * 1000) / 1000,
      endBeat: Math.round(endBeat * 1000) / 1000,
      type: 'hold',
    });
    laneBusyUntil[lane] = endBeat + 0.16;
    return true;
  };

  for (const blk of blocks) {
    let b = blk.startBeat;
    let phraseIdx = 0;

    while (b < blk.endBeat && b < totalBeats - 1.5) {
      const rem = Math.min(blk.endBeat, totalBeats - 1.25) - b;
      if (rem < 1.0) break;

      const h = (blk.seed * 41 + phraseIdx * 29 + Math.round(b * 4)) % 101;
      const flip = (phraseIdx + blk.seed) % 2 === 1;
      const L = (lane: Lane): Lane => mirrorLane(lane, flip);
      const tier = blk.tier;

      switch (blk.style) {
        case 'intro_breathe': {
          if (rem >= 4) {
            addChord(L(0), L(3), b, 'tap', 'tap');
            addTap(L(1), b + 1.25, 'tap');
            addTap(L(2), b + 1.5, 'tap');
            if (tier >= 2) addTap(L(3), b + 1.75, flickForLane(L(3), h));
            addHold(L(0), b + 2.5, 1.0);
            if (tier >= 2) {
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(3), b + 3.25, 'tap');
              addTap(L(1), b + 3.5, flickForLane(L(1), h));
            } else {
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'synco_groove': {
          if (rem >= 4) {
            addTap(L(0), b, 'tap');
            if (tier >= 3) addTap(L(3), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(1), b + 1.5, 'tap');
            addTap(L(3), b + 1.75, tier >= 2 ? flickForLane(L(3), h) : 'tap');
            addTap(L(2), b + 2.5, 'tap');
            if (tier >= 2) addTap(L(0), b + 2.75, 'tap');
            addTap(L(1), b + 3.25, 'tap');
            if (tier >= 3) {
              addTap(L(2), b + 3.5, 'tap');
              addChord(L(0), L(3), b + 3.75, 'flick_left', 'flick_right');
            } else {
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(1), b + 1.25, 'tap');
            addTap(L(3), b + 1.5, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'burst_rest': {
          if (rem >= 4) {
            const burstLen = tier === 1 ? 4 : tier === 2 ? 5 : 7;
            const seq: Lane[] =
              h % 2 === 0 ? [0, 1, 2, 3, 2, 1, 0] : [1, 2, 0, 3, 2, 1, 3];
            for (let k = 0; k < burstLen; k++) {
              const l = L(seq[k]);
              const isEndFlick = k === burstLen - 1 && tier >= 2;
              addTap(l, b + k * 0.25, isEndFlick ? flickForLane(l, h) : 'tap');
              if (tier >= 3 && k === 0) {
                addTap(L(((seq[k] + 2) % 4) as Lane), b, 'tap');
              }
            }
            const resumeBeat = b + 2.25;
            addChord(L(0), L(2), resumeBeat, 'tap', 'tap');
            if (tier >= 2) {
              addTap(L(1), b + 3.0, 'tap');
              addTap(L(3), b + 3.25, 'tap');
              addTap(L(2), b + 3.5, flickForLane(L(2), h));
            } else {
              addTap(L(3), b + 3.25, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            const seq: Lane[] = [0, 1, 2, 3];
            for (let k = 0; k < 4; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 3 ? flickForLane(L(seq[k]), h) : 'tap');
            }
            b += 2;
          }
          break;
        }

        case 'triplet_cascade': {
          if (rem >= 4) {
            if (tier === 1) {
              const lanes: Lane[] = [0, 1, 2, 3];
              addTap(L(lanes[0]), b, 'tap');
              addTap(L(lanes[1]), b + 0.667, 'tap');
              addTap(L(lanes[2]), b + 1.333, 'tap');
              addTap(L(lanes[3]), b + 2.0, flickForLane(L(lanes[3]), h));
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(1), b + 3.25, 'tap');
              addTap(L(0), b + 3.5, 'tap');
            } else {
              const tripSeq: Lane[] =
                h % 2 === 0 ? [0, 1, 2, 3, 2, 1] : [3, 2, 1, 0, 1, 2];
              for (let k = 0; k < 6; k++) {
                const l = L(tripSeq[k]);
                const t = b + k * (1 / 3);
                addTap(l, t, k === 5 ? flickForLane(l, h) : 'tap', 0.22);
                if (tier >= 3 && (k === 0 || k === 3)) {
                  addTap(L(((tripSeq[k] + 2) % 4) as Lane), t, 'tap', 0.22);
                }
              }
              if (tier >= 3) {
                addTap(L(0), b + 2.667, 'tap', 0.22);
                addTap(L(2), b + 3.0, 'tap', 0.22);
                addTap(L(1), b + 3.333, 'tap', 0.22);
                addChord(L(0), L(3), b + 3.667, 'flick_left', 'flick_right', 0.22);
              } else {
                addChord(L(0), L(3), b + 2.75, 'tap', 'tap');
                addTap(L(1), b + 3.25, 'tap');
                addTap(L(2), b + 3.5, flickForLane(L(2), h));
              }
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.333, 'tap');
            addTap(L(2), b + 0.667, 'tap');
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'jack_punch': {
          if (rem >= 4) {
            const j1 = L(1);
            const j2 = L(2);
            const gap = tier >= 3 ? 0.25 : 0.333;
            addTap(j1, b, 'tap', 0.18);
            addTap(j1, b + gap, 'tap', 0.18);
            addChord(L(0), L(3), b + 1.0, 'tap', 'tap');
            addTap(j2, b + 1.75, 'tap', 0.18);
            addTap(j2, b + 1.75 + gap, tier >= 2 ? flickForLane(j2, h) : 'tap', 0.18);
            if (tier >= 3) {
              addTap(L(0), b + 2.75, 'tap', 0.18);
              addTap(L(0), b + 3.0, 'tap', 0.18);
              addTap(L(3), b + 3.25, 'tap', 0.18);
              addTap(L(3), b + 3.5, flickForLane(L(3), h), 0.18);
            } else {
              addTap(L(0), b + 3.0, 'tap');
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(1), b, 'tap', 0.18);
            addTap(L(1), b + 0.25, 'tap', 0.18);
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'hold_poly': {
          if (rem >= 4) {
            const holdL = L(0);
            addHold(holdL, b, 2.0);
            if (tier === 1) {
              addTap(L(2), b + 0.75, 'tap');
              addTap(L(3), b + 1.5, flickForLane(L(3), h));
            } else if (tier === 2) {
              addTap(L(2), b + 0.5, 'tap');
              addTap(L(3), b + 0.75, 'tap');
              addTap(L(1), b + 1.25, 'tap');
              addTap(L(3), b + 1.75, flickForLane(L(3), h));
            } else {
              addTap(L(2), b + 0.25, 'tap');
              addTap(L(3), b + 0.5, 'tap');
              addTap(L(1), b + 1.0, 'tap');
              addTap(L(2), b + 1.25, 'tap');
              addTap(L(3), b + 1.5, 'tap');
              addTap(L(2), b + 1.75, flickForLane(L(2), h));
            }
            addHold(L(3), b + 2.5, 1.25);
            addTap(L(1), b + 3.0, 'tap');
            if (tier >= 2) addTap(L(0), b + 3.25, 'tap');
            addTap(L(2), b + 3.5, flickForLane(L(2), h));
            b += 4;
          } else {
            addHold(L(0), b, 1.25);
            addTap(L(2), b + 0.5, 'tap');
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'gallop_rock': {
          if (rem >= 4) {
            addChord(L(0), L(2), b, 'tap', 'tap');
            addTap(L(1), b + 0.5, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.0, tier >= 2 ? flickForLane(L(3), h) : 'tap');
            addTap(L(0), b + 1.75, 'tap');
            addTap(L(1), b + 2.0, 'tap');
            addChord(L(2), L(3), b + 2.5, 'tap', 'tap');
            if (tier >= 3) {
              addTap(L(1), b + 3.0, 'tap');
              addTap(L(2), b + 3.25, 'tap');
              addTap(L(1), b + 3.5, 'tap');
              addTap(L(0), b + 3.75, flickForLane(L(0), h));
            } else if (tier === 2) {
              addTap(L(1), b + 3.25, 'tap');
              addTap(L(0), b + 3.5, flickForLane(L(0), h));
            } else {
              addTap(L(0), b + 3.5, flickForLane(L(0), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.5, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'stair_accel': {
          if (rem >= 4) {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.75, 'tap');
            addTap(L(2), b + 1.25, 'tap');
            const run: Lane[] = [3, 2, 1, 0, 1, 2, 3];
            const count = tier === 1 ? 4 : tier === 2 ? 5 : 7;
            for (let k = 0; k < count; k++) {
              const t = b + 1.5 + k * 0.25;
              const l = L(run[k]);
              addTap(l, t, k === count - 1 ? flickForLane(l, h) : 'tap');
              if (tier >= 4 && k === 4) {
                addTap(L(((run[k] + 2) % 4) as Lane), t, 'tap');
              }
            }
            if (tier >= 3) {
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right');
            }
            b += 4;
          } else {
            const run: Lane[] = [0, 1, 2, 3];
            for (let k = 0; k < 4; k++) {
              addTap(L(run[k]), b + k * 0.25, k === 3 ? flickForLane(L(run[k]), h) : 'tap');
            }
            b += 2;
          }
          break;
        }

        case 'trill_riff': {
          if (rem >= 4) {
            const a = L(1);
            const c = L(2);
            const trillCount = tier === 1 ? 4 : tier === 2 ? 6 : 8;
            for (let k = 0; k < trillCount; k++) {
              const t = b + k * 0.25;
              addTap(k % 2 === 0 ? a : c, t, 'tap');
              if (tier >= 3 && (k === 0 || k === 4)) {
                addTap(k === 0 ? L(0) : L(3), t, 'tap');
              }
            }
            const endT = b + trillCount * 0.25;
            addTap(L(3), endT, flickForLane(L(3), h));
            if (endT + 0.75 <= b + 3.5) {
              addHold(L(0), b + 2.75, 0.75);
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            for (let k = 0; k < 4; k++) {
              addTap(k % 2 === 0 ? L(1) : L(2), b + k * 0.25, 'tap');
            }
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'climax_stream': {
          if (rem >= 4) {
            const seq: Lane[] =
              h % 2 === 0 ? [0, 2, 1, 3, 2, 0, 1, 3] : [3, 1, 2, 0, 1, 3, 2, 0];
            for (let k = 0; k < 8; k++) {
              const t = b + k * 0.25;
              const l = L(seq[k]);
              addTap(l, t, k === 3 ? flickForLane(l, h) : 'tap', 0.19);
              if (k === 0 || k === 4) {
                addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.19);
              }
            }
            addTap(L(1), b + 2.5, 'tap', 0.18);
            addTap(L(2), b + 2.833, 'tap', 0.18);
            addTap(L(1), b + 3.167, 'tap', 0.18);
            addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            b += 4;
          } else {
            const seq: Lane[] = [0, 1, 2, 3, 2, 1];
            for (let k = 0; k < 6; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 5 ? flickForLane(L(seq[k]), h) : 'tap', 0.19);
            }
            b += 2;
          }
          break;
        }

        case 'extreme_apex': {
          if (rem >= 4) {
            if (phraseIdx % 3 === 0) {
              const seq: Lane[] = [0, 1, 2, 3, 2, 1, 0, 2, 3, 1];
              for (let k = 0; k < 8; k++) {
                const t = b + k * 0.25;
                const l = L(seq[k]);
                addTap(l, t, k === 7 ? flickForLane(l, h) : 'tap', 0.18);
                if (k === 0 || k === 2 || k === 4 || k === 6) {
                  addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.18);
                }
              }
              addTap(L(1), b + 2.5, 'tap', 0.18);
              addTap(L(1), b + 2.75, 'tap', 0.18);
              addTap(L(2), b + 3.0, 'tap', 0.18);
              addTap(L(2), b + 3.25, 'tap', 0.18);
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            } else if (phraseIdx % 3 === 1) {
              addHold(L(0), b, 1.5, 0.18);
              const sub: Lane[] = [2, 3, 1, 2, 3, 2];
              for (let k = 0; k < sub.length; k++) {
                addTap(L(sub[k]), b + 0.25 + k * 0.25, k === sub.length - 1 ? flickForLane(L(sub[k]), h) : 'tap', 0.18);
              }
              const trip: Lane[] = [0, 2, 1, 3, 2, 0];
              for (let k = 0; k < 6; k++) {
                const t = b + 2.0 + k * (1 / 3);
                addTap(L(trip[k]), t, k === 5 ? flickForLane(L(trip[k]), h) : 'tap', 0.18);
                if (k === 0 || k === 3) addTap(L(((trip[k] + 2) % 4) as Lane), t, 'tap', 0.18);
              }
            } else {
              const seq: Lane[] = [0, 1, 2, 3, 1, 2, 0, 3, 2, 1, 3, 0];
              for (let k = 0; k < 12; k++) {
                const t = b + k * 0.25;
                const l = L(seq[k]);
                addTap(l, t, k === 5 || k === 11 ? flickForLane(l, h + k) : 'tap', 0.18);
                if (k === 0 || k === 4 || k === 8) {
                  addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.18);
                }
              }
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            }
            b += 4;
          } else {
            const seq: Lane[] = [0, 2, 1, 3, 2, 0];
            for (let k = 0; k < 6; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 5 ? flickForLane(L(seq[k]), h) : 'tap', 0.18);
            }
            b += 2;
          }
          break;
        }
      }

      phraseIdx++;
    }
  }

  return notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
}

export function makeDiffSpec(
  difficulty: DifficultyId,
  level: number,
  totalBeats: number,
  blocks: PhraseBlock[]
): DifficultyChartSpec {
  const meta = DIFFICULTY_META[difficulty];
  return {
    difficulty,
    level,
    label: `${meta.nameEn} Lv.${level}`,
    zhName: meta.nameZh,
    notes: buildChartNotes(totalBeats, blocks),
  };
}
