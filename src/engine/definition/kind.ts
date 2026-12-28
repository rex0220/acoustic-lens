import type { InstrumentDefinition } from './types';

/** 定義の種類。`strings` は、弦が 2 本 */
export type Kind = 'string' | 'strings' | 'open' | 'closed';

export const kindOf = ({ bodies: [body, second] }: InstrumentDefinition): Kind => (body.type === 'pipe' ? body.left : second === undefined ? 'string' : 'strings');
