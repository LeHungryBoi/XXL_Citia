import { DifficultyChartSpec, DifficultyId } from '../types';
import { makeDiffSpec } from './chartBuilder';

export const SKY_OVERDRIVE_CHARTS: Record<DifficultyId, DifficultyChartSpec> = {
  medium: makeDiffSpec('medium', 7, 88, [
    { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 1, seed: 10 },
    { startBeat: 10, endBeat: 26, style: 'hold_poly', tier: 1, seed: 13 },
    { startBeat: 26, endBeat: 42, style: 'synco_groove', tier: 1, seed: 16 },
    { startBeat: 42, endBeat: 58, style: 'triplet_cascade', tier: 1, seed: 19 },
    { startBeat: 58, endBeat: 74, style: 'burst_rest', tier: 2, seed: 22 },
    { startBeat: 74, endBeat: 86, style: 'stair_accel', tier: 2, seed: 25 },
  ]),
  hard: makeDiffSpec('hard', 9, 88, [
    { startBeat: 2, endBeat: 14, style: 'hold_poly', tier: 2, seed: 11 },
    { startBeat: 14, endBeat: 30, style: 'gallop_rock', tier: 2, seed: 14 },
    { startBeat: 30, endBeat: 46, style: 'triplet_cascade', tier: 2, seed: 17 },
    { startBeat: 46, endBeat: 62, style: 'trill_riff', tier: 2, seed: 20 },
    { startBeat: 62, endBeat: 74, style: 'jack_punch', tier: 3, seed: 23 },
    { startBeat: 74, endBeat: 86, style: 'climax_stream', tier: 3, seed: 26 },
  ]),
  master: makeDiffSpec('master', 10, 88, [
    { startBeat: 2, endBeat: 14, style: 'stair_accel', tier: 3, seed: 12 },
    { startBeat: 14, endBeat: 30, style: 'hold_poly', tier: 3, seed: 15 },
    { startBeat: 30, endBeat: 46, style: 'triplet_cascade', tier: 3, seed: 18 },
    { startBeat: 46, endBeat: 62, style: 'jack_punch', tier: 3, seed: 21 },
    { startBeat: 62, endBeat: 86, style: 'climax_stream', tier: 4, seed: 24 },
  ]),
  extreme: makeDiffSpec('extreme', 15, 88, [
    { startBeat: 2, endBeat: 18, style: 'climax_stream', tier: 4, seed: 16 },
    { startBeat: 18, endBeat: 34, style: 'triplet_cascade', tier: 4, seed: 19 },
    { startBeat: 34, endBeat: 50, style: 'trill_riff', tier: 4, seed: 22 },
    { startBeat: 50, endBeat: 86, style: 'extreme_apex', tier: 4, seed: 29 },
  ]),
};
