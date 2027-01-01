// エンジンの公開 API（docs/architecture.md 3.7・5.3）。
//
// 純粋な TypeScript だけを置く。React・DOM・ブラウザーの API・時計・乱数を使わない（要件 ENG-01・ENG-02）。
export type * from './definition/types';
export { type Instrument, parseInstrument, type ParseResult } from './definition/compile';
export { FORMAT, VERSION } from './definition/parse';
export { type Limit, LIMITS, STRINGS } from './definition/limits';
export { isStiff, type Kind, kindOf } from './definition/kind';
export { createRun, type Run, type RunBody, type State, stateAt, type StateResult } from './run';
export { nextMark, previousMark, type StepUnit, tickAt } from './marks';
export { type HarmonicShape, harmonicShapeOf, type Pressure, pressureOf, type Shape, shapeOf } from './shape';
export { type Energy, energyOf } from './energy';
export { type BodyHarmonics, type Harmonics, harmonicsOf } from './harmonics';
export { ceilingOf, peakOf, renderSound } from './sound';
export { AIR_STIFFNESS, SAMPLE_RATE } from './constants';
export { type Stretch, stretchOf, swingOf } from './stretch';
export { type Range, rangeOf } from './range';
export { type Arrival, arrivalsOf } from './arrivals';
export { type Sounding, soundingOf, type Steady, steadyOf, type SteadySound } from './steady';
export { type Breath, breathOf, breathRangeOf } from './breath';
