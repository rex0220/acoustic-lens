# Acoustic Lens

**See and hear every wave.** — [日本語](README.ja.md)

Acoustic Lens will be a browser teaching tool for the sound of strings and pipes. You step the waves forward and back a little at a time, and see and hear how the pitch and the tone come about. It is a sibling of [Z80 Lens](https://github.com/rex0220/z80-lens), which steps through a Z80 CPU one instruction at a time, [Watch Lens](https://github.com/rex0220/watch-lens), which steps through a mechanical watch one beat at a time, and [Engine Lens](https://github.com/rex0220/engine-lens), which steps through a gasoline engine.

> **Work in progress.** Only the calculation engine is finished. There is no page to open and nothing to listen to yet. The screen and the sound come next.

## What the engine does

- **Two waves.** It moves one wave to the right and one to the left, and turns them back at the ends. The pitch and the harmonics are not set by hand. They come out of the reflections.
- **Strings and pipes.** It handles one string, two strings, or a pipe with one closed end or two open ends. You can change the length, the tension, where the string is plucked, the temperature, the end correction and more.
- **Forward and back.** It works out the state at any moment directly from the start. When you go back, every value is exactly as it was.
- **One calculation for everything.** The shape, the pressure, the harmonics, the energy and the sound at 48 kHz all come from the same waves.

## Four experiments

These results were measured from the calculated sound and waves.

| Experiment | What happens |
|---|---|
| Standard string | A 0.65 m string at 220 Hz, plucked 23% of the way along. The triangle splits into two waves, and after one round trip the string is almost back in its first shape. Harmonics 1 to 12 all sound |
| Open pipe and closed pipe | At the same length, closing one end lowers the pitch by an octave, and the even harmonics disappear. With the end correction (10 mm radius), the difference shrinks to 1173 cents |
| Where you pluck | At the middle, the even harmonics are missing and the tone is soft. Near the end (10%), high harmonics are stronger and the tone is bright |
| Beats | Two strings at 440 Hz and 443 Hz get louder and quieter three times a second |

## What is real and what is not

- Everything is calculated from the speed of the waves and the way they reflect at the ends.
- The weight of the string, how fast the sound dies away, and the shape of the tap that starts the pipe are **placeholders** of a realistic order of magnitude. They do not reproduce a real instrument.
- The stiffness of the string, the body of the instrument, the room, and the width of the finger are not calculated.
- A pipe is tapped once. Blowing into it is planned for a later version.

So far, the sound has been checked only as numbers, not by ear.

## Development

You need Node.js 22.12 or later (except 23 and 25).

```sh
npm install
npm run typecheck
npm run lint
npm test
```

The engine in `src/engine/` is TypeScript that does not use the DOM or Web Audio. Strings and pipes are defined in JSON ([`src/samples/`](src/samples/)).

```ts
import { createRun, harmonicsOf, nextMark, parseInstrument, renderSound, shapeOf, stateAt } from './src/engine';
import { SAMPLES } from './src/samples';

const parsed = parseInstrument(SAMPLES['string-1']);
if (!parsed.ok) throw new Error(parsed.diagnostics[0]?.message);

const run = createRun(parsed.instrument);
const tick = nextMark(run, 0, 'eighth'); // 1/8 of the way from end to end
const result = stateAt(run, tick);
if (result.ok) {
  shapeOf(result.state, 0).total; // the shape of the string (m)
  harmonicsOf(result.state).bodies[0]?.levels; // harmonics 1 to 12 (dB)
}
renderSound(run, 0, 48_000); // the first second of sound
```

The [requirements](docs/requirements.md) and the [design](docs/architecture.md) are written in Japanese.

## License

[MIT](LICENSE)
