import { describe } from 'vitest';
import { EXPERIMENTS } from '../../src/samples';
import { checkRestarts } from './restarting';

const isBlown = ({ after }: (typeof EXPERIMENTS)[number]): boolean => after.startsWith('blow-');

describe('「実験を初めから」: 弾く・たたく実験（UI-18）', () => {
  checkRestarts(EXPERIMENTS.filter((each) => !isBlown(each)).map(({ id }) => id));
});
