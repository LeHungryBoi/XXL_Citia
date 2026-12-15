import { DifficultyChartSpec, DifficultyId } from '../types';
import { makeDiffSpec } from './chartBuilder';

export const CRIMSON_SHAMISEN_CHARTS: Record<DifficultyId, DifficultyChartSpec> = {
  medium: makeDiffSpec('medium', 6, 72, [
    { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 1, seed: 2 },
    { startBeat: 10, endBeat: 26, style: 'gallop_rock', tier: 1, seed: 5 },
    { startBeat: 26, endBeat: 38, style: 'hold_poly', tier: 1, seed: 8 },
    { startBeat: 38, endBeat: 50, style: 'trill_riff', tier: 1, seed: 11 },
    { startBeat: 50, endBeat: 58, style: 'triplet_cascade', tier: 1, seed: 14 },
    { startBeat: 58, endBeat: 70, style: 'gallop_rock', tier: 1, seed: 17 },
  ]),
  hard: makeDiffSpec('hard', 8, 72, [
    { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 2, seed: 3 },
    { startBeat: 10, endBeat: 26, style: 'gallop_rock', tier: 2, seed: 6 },
    { startBeat: 26, endBeat: 38, style: 'trill_riff', tier: 2, seed: 9 },
    { startBeat: 38, endBeat: 46, style: 'hold_poly', tier: 2, seed: 12 },
    { startBeat: 46, endBeat: 58, style: 'triplet_cascade', tier: 2, seed: 15 },
    { startBeat: 58, endBeat: 70, style: 'stair_accel', tier: 2, seed: 18 },
  ]),
  master: makeDiffSpec('master', 10, 72, [
    { startBeat: 2, endBeat: 14, style: 'gallop_rock', tier: 3, seed: 4 },
    { startBeat: 14, endBeat: 26, style: 'trill_riff', tier: 3, seed: 7 },
    { startBeat: 26, endBeat: 38, style: 'jack_punch', tier: 3, seed: 10 },
    { startBeat: 38, endBeat: 50, style: 'triplet_cascade', tier: 3, seed: 13 },
    { startBeat: 50, endBeat: 58, style: 'hold_poly', tier: 3, seed: 16 },
    { startBeat: 58, endBeat: 70, style: 'climax_stream', tier: 3, seed: 19 },
  ]),
  extreme: makeDiffSpec('extreme', 12, 72, [
    { startBeat: 2, endBeat: 14, style: 'trill_riff', tier: 4, seed: 5 },
    { startBeat: 14, endBeat: 26, style: 'gallop_rock', tier: 4, seed: 8 },
    { startBeat: 26, endBeat: 38, style: 'triplet_cascade', tier: 4, seed: 11 },
    { startBeat: 38, endBeat: 54, style: 'climax_stream', tier: 4, seed: 14 },
    { startBeat: 54, endBeat: 70, style: 'extreme_apex', tier: 4, seed: 20 },
  ]),
};
