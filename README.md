# Acoustic Lens

**See and hear every wave.** — [日本語](README.ja.md)

Acoustic Lens is a teaching tool for the sound of strings and pipes that runs in your browser. Step the waves inside them forward and back, and see and hear how they set the pitch and the tone. It is a sibling of [Z80 Lens](https://github.com/rex0220/z80-lens), which steps through a Z80 CPU one instruction at a time, [Watch Lens](https://github.com/rex0220/watch-lens), which steps through a mechanical watch one beat at a time, [Engine Lens](https://github.com/rex0220/engine-lens), which steps through an engine by crank angle, [Reactor Lens](https://github.com/rex0220/reactor-lens), which steps through a nuclear reactor, [Array Lens](https://github.com/rex0220/array-lens), which looks into the beam of an antenna, and [Cash Gap Lens](https://github.com/rex0220/cash-gap-lens), which looks into the gap between the profit and the cash of a company.

> **It makes sound. If you wear headphones, turn the volume of your device down first.** It stays silent until you press a button. If your device cannot make a sound, the figures, numbers and text show you the same things.

**Try it:** <https://rex0220.github.io/acoustic-lens/>

![The standard string 0.57 ms after it was plucked: on the left, the string and the two waves that make it, with a trough that has just bounced off the left end; on the right, an explanation that a wave returns upside down at a fixed end, the waveform, bars for the harmonics, and the readings](docs/images/bounce-en.png)

## What you can do

- **Listen.** `▶ Pluck` (or `▶ Tap` or `▶ Blow` for a pipe) plays the sound at its real speed. The swing is too fast to see, so it is shown in slow motion.
- **Go forward and back.** `Step ▶` goes on to the next mark of the length you choose (1/8, round trip or 0.1 s), and `◀ Step Back` goes back to the previous mark. Every value at a given moment is the same, whether you reach it going forward or back. 1/8 is an eighth of the time a wave takes from end to end. At `1/200x` and `1/1000x`, your eyes can follow the waves.
- **Read what happened.** A short text built from the calculated values tells you at which end a wave bounced and how, why the pitch is what it is, and why the weak harmonics are weak. If a pipe does not sound when blown, it also tells you what to change to make it sound.
- **Compare three figures.** See the waves inside the string or pipe, the waveform and the bars for the harmonics. In a blown pipe, you also see the breath that crosses its mouth bend into and out of the pipe. In a stiff string, the places of the bars show how far the higher harmonics are from whole multiples. Except while it moves at 1x, all 3 show the same moment. While a pipe is being blown, though, the harmonics are the values while the tone lasts. You can also lay the shape of a single harmonic, with its nodes and antinodes, over the figure.
- **Rebuild and compare.** Change the length, the tension, where you pluck, the thickness and stiffness of the string, whether an end of the pipe is open or closed, whether the pipe is tapped or blown, the blowing pressure, the temperature, the radius, the end correction or the decay time, and see the values before and after side by side, at the same moment. In the figure of the harmonics, the side you are not looking at is laid over the bars as outlines. `♪ Before` and `♪ After` let you compare by ear. Values that differ from the standard are always listed, and you can restore them one by one.
- **Share a moment.** `Copy URL` makes a link that opens the same string or pipe at the same time, in the same view. Only when the blowing pressure is right at the point where the sounding harmonic changes, a different harmonic may sound on another device or browser.
- **Read the guide.** `?` in the top right opens a guide with first steps, an explanation of the screen, sound terms and what is calculated. The sound and the motion go on while you read.

The interface is in English and Japanese.

## Nine experiments

When you choose an experiment, the explanation tells you what to press and what to look and listen for, and the figures are set to suit it. `Restart experiment` always takes you back to its original values and view.

| Experiment | What to look for |
|---|---|
| Standard string | A 0.65 m string at 220.0 Hz is plucked 23% of the way from the left end. The triangle splits into 2 waves, and is a triangle again after one round trip. Harmonics 1–12 all sound |
| Open & closed pipes | At the same length, closing the left end lowers the tone by one octave and takes away the even harmonics. With the end correction on in both pipes, the difference shrinks to 1,173 cents |
| Where you pluck | Plucked in the middle, the string has no even harmonics and sounds soft. Plucked near the end (10%), it has stronger high harmonics and sounds bright |
| Beats | Two strings at 440.0 Hz and 443.0 Hz get louder and quieter 3 times a second |
| Keep blowing | A tapped open pipe soon goes quiet, but the same pipe, when blown, sounds as long as the blowing lasts. The breath makes up for what the wave loses on each round trip |
| Blow harder (open) | The pipe is the same, but raising the blowing pressure from 100 Pa to 500 Pa makes the tone jump about one octave up, to harmonic 2. Harmonics 1, 3 and 5 vanish, and 2, 4 and 6 stay |
| Blow harder (closed) | With its left end closed, the pipe cannot jump to harmonic 2, even when blown harder. It jumps about an octave and a fifth up, to harmonic 3 |
| Stiff string | When a steel string 1 mm thick resists bending, finer waves travel faster, and the shape does not come back exactly after one round trip. Higher harmonics sit further above whole multiples (harmonic 8 by 147 cents) |
| Long & short strings | Two strings are equally thick, and both sound at about 60 Hz. In the short, slack string, the harmonics sit much further above whole multiples (harmonic 8 is 21 cents high at 1.3 m, and 289 cents high at 0.65 m) |

![The experiment with open and closed pipes: on the left, bars for the harmonics: the filled bars are the closed pipe, where the odd ones remain and the even ones have no bar and are marked about 0, and the white outlines are the open pipe, which has the even ones too; on the right, an explanation, the cross-section of the pipe, the waveform, and a table comparing the open pipe at 440.0 Hz with the closed pipe at 220.0 Hz](docs/images/harmonics-en.png)

![Blow harder (open), 1 s after the start: on the left, the cross-section of the pipe and the pressure curve, with the green line of the breath crossing the open right end from top to bottom and bending into the pipe; on the right, an explanation, the waveform, bars for the harmonics, and a table comparing 435.2 Hz at 100 Pa with 873.6 Hz at 500 Pa](docs/images/blow-en.png)

![Stiff string, 11.35 ms after it was plucked, when the wave of harmonic 1 has made one round trip: on the left, bars for the harmonics: the white outlines are the string with no stiffness, all on the dotted lines at whole multiples, and the filled bars are the stiff string, further right of the lines the higher the harmonic, with harmonic 8 shifted by +147 cents; on the right, an explanation, a shape a little different from the first triangle, the waveform, and a table comparing 88.0 Hz with 88.1 Hz](docs/images/stiff-en.png)

## What is real and what is not

- The motion, the numbers and the sound all come from one and the same calculation. It moves a going wave and a returning wave, and turns them back at the ends. No separately made sounds are used.
- The standard string has no stiffness, and in the pipe, waves travel only along its length. They are ideal ones, and do not reproduce the sound of a real instrument.
- The weight of the string, how fast the sound fades, the shape of the tap on the pipe, and the size of the mouth where it is blown are **placeholder values** of the right size. For the list of placeholder values, press `?` and open “About the calculation”.
- The resistance of the string to bending is calculated only when `Stiffness` is `On`. In a real string, stiffness makes the high harmonics a little higher than whole multiples. With `Off`, they are exact multiples. The stretching of the string, the difference between swinging up and down and swinging sideways, and the width of the finger are not calculated.
- A stiff string is calculated as a steel wire whose ends cannot move but can tilt. The value B, which sets the size of the shift, is 0.0029 in the experiment `Stiff string`. To make the effect easy to see, it was chosen larger than for the lowest string of a piano, where B is about 0.0001 in a large grand piano, and can reach 0.001 in an upright piano ([Dalmont, 2021](https://doi.org/10.1051/aacus/2021002)). What is lost by bending, strings wound with wire, and striking with a hammer are not calculated.
- The body of the instrument and the echo of the room are not calculated.
- The sound that leaves through the ends of the string or the open ends of the pipe is treated as if it were lost evenly along the whole length.
- The blown tone is calculated with a simple form of equations used in research on flutes. It is not matched to a particular flute. The roughness and noise of the breath, instruments that vibrate lips or a reed, and movements of the mouth while blowing are not calculated.
- In this calculation, a closed pipe blown gently has even harmonics of about 0. Real panpipes do have even harmonics, and on high notes they come close to the odd ones ([Fletcher, 2005](https://doi.org/10.1121/1.1815132)).
- While it moves at 1x, the figure shows shapes from the last period in turn, so that they look like a slow swing. That is not the real speed. The swing of the string and the moves of the air are drawn larger, and below the figure you can read how many times larger.

Everything runs in your browser. Neither the sound nor the settings are sent to a server. Only your choice of language is remembered by the browser. It has been checked in Chrome on macOS.

## Sources of the values

| Values | Source |
|---|---|
| The ratio of specific heats, the gas constant and the pressure of air | The values for dry air in [U.S. Standard Atmosphere, 1976](https://ntrs.nasa.gov/citations/19770009539) (NASA-TM-X-74335) |
| The end correction | The theoretical value of [Levine and Schwinger (1948)](https://link.aps.org/doi/10.1103/PhysRev.73.383). Their paper gave 0.6133, and it is corrected to 0.6127 as pointed out in [a preprint of 2026](https://arxiv.org/abs/2612.01816) |
| Young’s modulus and the density of the steel string | 207 GPa and 7,850 kg/m³, given in [Piano wire on Wikipedia](https://en.wikipedia.org/wiki/Piano_wire) as the values of the standard ASTM A228. The standard itself has not been read |
| The equation for the harmonics of a stiff string | The equation in [Gràcia and Sanz-Perela (2017)](https://arxiv.org/abs/1603.05516) for a string with both ends held by pins. [A page by D. Russell](https://www.acs.psu.edu/drussell/Demos/Stiffness-Inharmonicity/Stiffness-B.html) (Pennsylvania State University) gives the same equation |
| The equations of the breath in a blown pipe | The equations for flutes in [Terrien and others (2014)](https://arxiv.org/abs/1403.7487). One simple part is added: the faster a sway is, the less of it the breath carries |
| The size of the mouth where a pipe is blown | Values from research on a recorder in [Auvray and others (2015)](https://arxiv.org/abs/1601.05545), used here as placeholder values |

Every value and the full list of placeholder values are in appendix A.1 of [docs/architecture.md](docs/architecture.md) (in Japanese).

## Other tools

There are other tools for the waves and the sound of strings. If you want to pluck or bow a string and play all kinds of sounds, try [Luthier](https://cjros.itch.io/luthier). If you want to watch the harmonics live while you pluck, try [Plucked Strings](https://www.emergentmind.com/visualizations/plucked-strings). If you want to change how the ends of a string are held and watch it move slowly, try [Vibration Playground](https://soundscrapers.github.io/VibrationPlayground/string.html). They all run in the browser.

Acoustic Lens is not for playing music. It is for finding out why a sound has its pitch and its tone: you step the waves inside a string or a pipe forward and back, watch how they bounce at the ends, and compare by ear before and after you rebuild it.

## Development

You need Node.js 22.12 or later, except 23 and 25.

```sh
npm install
npm run dev        # development server
npm run typecheck
npm run lint
npm test
npm run build
```

The calculation in `src/engine/` is TypeScript that uses neither the DOM nor Web Audio, and it also runs in Node.js. Strings and pipes are defined in JSON ([`src/samples/`](src/samples/)).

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

The [requirements](docs/requirements.md) and the [design](docs/architecture.md) are both in Japanese.

## License

[MIT](LICENSE). The licenses of the bundled libraries are on the site ([React](https://rex0220.github.io/acoustic-lens/third-party-licenses.md), [Tailwind CSS](https://rex0220.github.io/acoustic-lens/tailwindcss-license.txt)).
