import type { HelpTexts } from './help';

// 使い方の案内（英語）。形と、書く決まりは help-ja.ts と同じ。

export const helpEn: HelpTexts = {
  open: 'Help',
  title: 'How to use Acoustic Lens',
  close: 'Close',
  tabList: 'Help topics',
  tabs: { start: 'Start here', screen: 'The screen', moving: 'Moving in time', words: 'Sound terms', about: 'About the calculation' },
  readme: 'More details (README)',
  newTab: '(opens in a new tab)',
  start: {
    intro: 'Acoustic Lens lets you step the waves inside a string or a pipe forward and back, and see and hear how they set the pitch and the tone. It calculates an ideal string with no stiffness and an ideal pipe where waves travel only along its length. You can give the string stiffness under [Rebuild]. Either way, it does not reproduce the sound of a real instrument.',
    before: '[▶ Pluck], [▶ Tap] and [▶ Blow] make a sound. If you wear headphones, turn the volume of your device down first. You can follow these steps from the first screen. If you have already changed something, or came here from a URL that someone gave you, start by turning [Mute] off, choosing [Standard string] under [Experiment], and pressing [Restart experiment]. On a narrow screen, [Restart experiment] is under [More controls].',
    steps: [
      ['Choose [Standard string] under [Experiment], set [Speed] to [1x], and press [▶ Pluck].', 'A tone of 220.0 Hz (A3) starts, gets quieter, and ends after 4 seconds. The swing is too fast to see, so the figure shows it in slow motion.'],
      ['Press [▶ Pluck] again, and press [⏸ Pause] while it is sounding.', 'The sound stops, and you see the shape of the string at that moment. Press [▶ Resume] in the same place to hear the rest.'],
      ['Press [Reset], choose [1/8] under [Section], and press [Step ▶] twice.', 'The string was pulled into a triangle. Now it splits into a wave going right and a wave going left. On the second press, the crest going left reaches the left end and comes back as a trough.'],
      ['Press [Step ▶] 5 more times.', 'This time the crest going right reaches the right end and comes back as a trough. The ends of the string cannot move, so at both ends a crest returns as a trough, and a trough as a crest.'],
      ['Press [1st trip] under [Go to].', 'The waves have made one round trip, and the string is back in its triangle. Only 4.55 ms have passed. This happens 220.0 times a second, and that makes a tone of 220.0 Hz.'],
      ['Press [◀ Step Back], then [Step ▶].', 'You go back one mark, and then arrive at the same triangle. Every value is the same, even after going back.'],
      ['Choose [Open & closed pipes] under [Experiment], and compare [♪ Before] and [♪ After].', '“Before” is a pipe open at both ends, at 440.0 Hz. “After” is a pipe with its left end closed, at 220.0 Hz. They are equally long, yet “after” sounds one octave lower.'],
      ['Press [♪ Before], then [Reset], and press [Step ▶] 4 times.', 'The tap has just ended, and [What is happening] says “Count from here”. Remember the shape of the pressure curve at the bottom of [String/pipe]. Press 16 more times, and the shape comes back, a little smaller and rounder.'],
      ['Press [♪ After], then [Reset], press [Step ▶] 4 times, and count from there in the same way.', 'After 16 presses, the shape has its sign reversed. The first shape comes back at press 32. At the closed end, the wave returns without changing its sign. It takes twice as long to repeat, so the tone is one octave lower.'],
      ['Choose [Harmonics] above the figure.', 'The filled bars are “after”, the closed pipe. Even harmonics such as 2, 4 and 6 are [about 0], while odd harmonics such as 1, 3 and 5 remain. The white outlines are “before”, the open pipe, which has the even harmonics too. This is why the two pipes differ in tone.'],
      ['Choose [Standard string] under [Experiment], move [Length] to 0.325 m, and press [▶ Pluck].', 'Half the length gives twice the frequency: 440.0 Hz (A4), one octave higher. Press [Restore] under [Changed values] to put the length back.'],
      ['Choose [Keep blowing] under [Experiment], and compare [♪ Before] and [♪ After].', '“Before” is an open pipe that is tapped, and it ends after 0.5 s. “After” is the same pipe, blown, and it sounds at 435.2 Hz while the breath goes on. The tone grows, and then goes on at the same loudness. When the breath stops at 2 s, it fades away. The breath makes up for what the wave loses on each round trip.'],
      ['Move [Blow pressure] to 500 Pa, and press [▶ Blow].', 'The pipe is the same, but the tone rises from 435.2 Hz to 873.6 Hz, about one octave. Stronger breath crosses the mouth of the pipe sooner, so it feeds harmonic 2 of the pipe more than the fundamental.'],
      ['Choose [Stiff string] under [Experiment], and press [Step ▶] 16 times.', 'The wave of harmonic 1 has made one round trip. At this point, the standard string was back in its triangle. The shape of this string is like the first one, but not the same. In a string that resists bending, finer waves travel faster, so they have already moved ahead.'],
      ['Next, choose [Harmonics] above the figure.', 'The dotted upright lines are at exact whole multiples. The white outlines are “before”, the string with no stiffness, and all of them are on the dotted lines. The filled bars are “after”, the stiff string, and the higher the harmonic, the further right of its line it is. Harmonic 8 is 147 cents high. Press [♪ Before] and [♪ After] to compare the sounds.'],
    ],
    experiments: {
      heading: 'What to look for in the 9 experiments',
      rows: [
        ['[Standard string]', 'A string 0.65 m long is pulled at a point 23% from the left end, and let go.', 'Look for: the triangle splits into 2 waves, and is a triangle again after one round trip. Harmonics 1–12 all sound.'],
        ['[Open & closed pipes]', 'The left end of a pipe 0.39 m long is tapped. “Before” is open at both ends, and “after” has only its left end closed.', 'Look for: closing the end lowers the tone by one octave and takes away the even harmonics. With [End correction] on in both pipes, the difference shrinks to 1,173 cents, because the correction lengthens 2 ends of the open pipe but only 1 of the closed pipe.'],
        ['[Where you pluck]', 'The same string is plucked near the end (10%) “before”, and in the middle (50%) “after”.', 'Look for: plucked in the middle, the string has no even harmonics and sounds soft. Plucked near the end, it has stronger high harmonics and sounds bright. The [Spectral centroid], a guide to brightness, is 687 Hz “before” and 347 Hz “after”. “Before” lacks only harmonic 10, because the string is plucked at a node of harmonic 10.'],
        ['[Beats]', 'Two strings at 440.0 Hz and 443.0 Hz are plucked together.', 'Look for: the sound gets louder and quieter 3 times a second. In [Waveform] at [1 second], it is quiet where the shape is narrow. Change [Tension 2] under [Rebuild], and the beats get faster or slower.'],
        ['[Keep blowing]', 'A pipe 0.39 m long is open at both ends. “Before”, its left end is tapped 1 time. “After”, its right end is blown at 100 Pa for 2 s.', 'Look for: the tapped tone ends after 0.5 s, but the blown tone lasts as long as the blowing. The breath makes up for what the wave loses on each round trip. In [Waveform] at [1 second], you can see the tone grow from nothing.'],
        ['[Blow harder (open)]', 'The same open pipe is blown at 100 Pa “before”, and at 500 Pa “after”.', 'Look for: the pipe is the same, but blowing harder makes the tone jump about one octave up, to harmonic 2. Harmonics 1, 3 and 5 vanish, and 2, 4 and 6 stay. “Before” sounds quieter.'],
        ['[Blow harder (closed)]', 'A pipe of the same length, with its left end closed, is blown at 100 Pa “before”, and at 500 Pa “after”.', 'Look for: it cannot jump to harmonic 2. It jumps about an octave and a fifth up, to harmonic 3. “Before” sounds quieter.'],
        ['[Stiff string]', 'A steel string 1 mm thick and 0.65 m long is plucked, with no stiffness “before”, and with stiffness “after”.', 'Look for: in a stiff string, finer waves travel faster. After one round trip, the shape does not come back exactly. Higher harmonics sit further above whole multiples: harmonic 8 by 147 cents, and harmonic 12 by 303 cents.'],
        ['[Long & short strings]', 'Two steel strings are equally thick. “Before” is 1.3 m long, at a tension of 150 N. “After” is half as long, at 37.5 N.', 'Look for: both sound at about 60 Hz, but the harmonics of the short, slack string sit much further above whole multiples. Harmonic 8 is 21 cents high “before”, and 289 cents high “after”. “After” sounds about 5 dB quieter.'],
      ],
      note: 'When you choose an experiment, it is stopped at the start of the sound. The large figure, the values panel and [Section] are set to suit it. If it has a “before” and an “after”, you see “after”.',
    },
    notes: [
      'The sound and the motion do not stop while this help is open. Close it, try something, and open it again to read on from the same place.',
      'On a narrow screen, press [More controls] to find [Reset], [Restart experiment], [Section], [Speed], [Go to] and [Time].',
      'If your device is set to reduce motion, the swinging shape at [1x] and the movement during [Step ▶] are not shown.',
    ],
  },
  screen: [
    {
      heading: 'Explanation and figures',
      rows: [
        ['[What is happening]', 'Puts what is going on now into words, using the calculated values. When you have just chosen an experiment, it begins with what to look for. With [Step ▶], it tells you at which end a wave bounced, and how. At [1x], it tells you the pitch, and why some harmonics are weak. If a pipe does not sound when you blow, it tells you why, and what to change to make it sound.'],
        ['[String/pipe]', 'A string is drawn as its shape. A pipe is drawn as a cross-section, with the pressure curve below it. The orange line is [Going →], the dotted teal line is [← Returning], and the white line is their [Sum].', 'In the cross-section, red is high pressure, blue is low, and the dots move as the air moves. The side blocked by a thick upright line is a [closed end]. The side with nothing drawn is an [open end]. When the pipe is tapped, the [closed end] moves right by as much as it pushes the air in, and stays there. The pressure curve below is drawn where the air is at rest, so it does not move with the wall.'],
        ['[Breath]', 'The bright green line in the figure of a blown pipe. It crosses the [open end] on the right from top to bottom. The triangle below it is the edge of the mouth, where the breath splits between the inside and the outside of the pipe. As you press [Step ▶], the line bends in and out by turns.', 'While it is stopped, you can also read what % is going in now. While it moves at [1x], you see how far the line swings instead. When the blowing ends, the line of the breath disappears.'],
        ['[Overlay harmonic]', 'Choose from harmonics 1–5 to lay the shape of that harmonic over [String/pipe] as a dashed line. A filled circle is a [node], and a hollow circle is an [antinode]. These are the places for that harmonic taken alone. The other harmonics sound at the same time, so the string or the air may move even at a node.'],
        ['[Waveform]', 'The shape of the sound you hear. [3 periods] shows the shape of each swing. [1 second] shows how the sound grows and fades, and the beats.'],
        ['[Harmonics]', 'Bars show the levels of harmonics 1–12, with the largest as 0 dB. A harmonic below −50 dB has no bar, and is marked [about 0]. While a pipe is being blown, the bars are the values while the tone lasts.', 'When there is a “before” and an “after”, the side you are not looking at is laid over the bars as white outlines. The strongest harmonic of each side is 0 dB, so the outlines do not show which is louder. There are no outlines when “before” and “after” have the same settings, when either side has 2 strings, or after the other side has ended. When there is a stiff string, the position across is how many times the fundamental. The dotted upright lines are at exact whole multiples, and the [Shift] row gives the shift from them in cents. Harmonics that do not fit on the right are listed below the figure.'],
      ],
      note: 'Choose one figure to see large. The other two are shown small (not on a narrow screen). The swing of the string and the moves of the air and the closed end are tiny, so they are drawn larger. Below the figure you can read how many times larger. The breath is drawn larger than the pipe. While it moves at [1x], shapes from the last period are shown in turn, so that they look like 1 swing a second. That is not the real speed.',
    },
    {
      heading: 'Values',
      rows: [
        ['[Changed values]', 'Lists everything that differs from the standard string or pipe. [Restore] puts them back to standard one at a time.'],
        ['[Readings]', '[Fundamental], [Note (A4=440 Hz)], [Wave speed], [Wavelength], [Spectral centroid] and [Energy left], at the current moment. With 2 strings, the note is replaced by how the two pitches differ, such as [Beats per second]. For a stiff string, you see [Speed (harmonic 1)].', 'For a blown pipe, the [Pitch] that is sounding takes the place of the [Fundamental], and the [Wavelength] is that of the same tone. You can also read which harmonic of the pipe it is. While the pipe is being blown, these are the values while the tone lasts.'],
        ['[Values]', 'The energy left, as the share of each harmonic. It also gives the frequencies and the sound scale. For a stiff string, it gives the shift from whole multiples and the wave speed for each harmonic. For an open pipe, it gives the [Flow through the pipe] too. For a blown pipe, it gives the [Speed of the breath], the [Travel time of the breath], what the breath adds and what is lost.'],
        ['[Rebuild]', 'Changes the kind of string or pipe, and its length, tension, plucking point, thickness, stiffness, blowing pressure, temperature, radius and decay time. The range you can enter is shown beside each value. For a string, set [Stiffness] to [On] or [Off]. For a pipe, choose [Tapping] or [Blowing] under [Played by]. With 2 strings, you cannot change [Thickness] or [Stiffness].'],
        ['[Before and after]', 'Puts the pitch, wavelength, centroid and harmonics before and after a change side by side, at the same moment. When either is a stiff string, the shifts from whole multiples are there too.'],
      ],
    },
  ],
  moving: [
    {
      heading: 'Sounding and stopping',
      rows: [
        ['[▶ Pluck], [▶ Tap] and [▶ Blow]', 'Move from the start of the sound. A string has [▶ Pluck]. A pipe has [▶ Tap] or [▶ Blow], depending on how it is played. Pressing it while it moves starts over.'],
        ['[⏸ Pause] and [▶ Resume]', 'Stop, and go on from the time shown now. They take turns in the same place.'],
        ['[Speed]', '[1x] is the real speed, and it makes a sound. [1/200x] and [1/1000x] let your eyes follow the waves, and are silent.'],
        ['[Volume] and [Mute]', 'The volume is −12 dB when the page opens. A louder setting is not remembered, so that the next visit does not start with a sudden loud sound.'],
        ['The end of the sound', 'The sound ends when the fundamental has dropped by 60 dB. That takes 4 s for the standard string and 0.5 s for the standard pipe. For a blown pipe, the breath stops at 2 s and the count starts there, so it ends at 2.5 s with the standard decay time. With [No decay], it ends at 10 s.'],
      ],
    },
    {
      heading: 'Going forward and back',
      rows: [
        ['[Step ▶] and [◀ Step Back]', 'Go on to the next mark of the length chosen under [Section], or back to the previous one. Every value at a given moment is the same, whether you reach it going forward or back.'],
        ['[Section]', '[1/8] is an eighth of the time a wave takes from end to end. 16 of them make one round trip. You can also choose [Round trip] or [0.1 s]. In a stiff string, finer and coarser waves have different speeds, so the wave of harmonic 1 is used.'],
        ['[Go to]', 'Moves to [Start], [1st trip] ([Blow end] in a blown pipe) or [End] without showing what is in between.'],
        ['[Time]', 'The slider moves to any time up to the end of the sound. The arrow keys move it by the smallest step.'],
        ['[Reset]', 'Goes back to the start of the sound and stops. The values you have changed and the view stay as they are.'],
        ['[Restart experiment]', 'Does the same as choosing the current experiment again. Unlike [Reset], it also puts back the values you have changed, the large figure, the values panel and [Section]. [Speed] and [Volume] do not change.'],
      ],
    },
    {
      heading: 'Rebuilding and comparing',
      rows: [
        ['[Length], [Plucked at], [Blow pressure] and [Left end]', 'These are among the controls. [Plucked at] is there for a string, [Left end] for a pipe, and [Blow pressure] for a blown pipe. If you change one while it sounds, it plays again from the start when you finish.', 'The [Blow pressure] slider moves by 1 Pa up to 100 Pa, and by 10 Pa above that. The arrow keys go to the next value. For a finer value, enter it under [Rebuild].'],
        ['[Rebuild]', 'Changes the other values. Enter a number and press [Set]. It goes back to the start of the sound with that value.'],
        ['Before and after', 'When you change a value, what you had becomes “before”, and what you made becomes “after”. While you keep changing the same value, “before” stays what it was when you began.'],
        ['[♪ Before] and [♪ After]', 'Play each from the start at [1x]. Between strings, or between pipes, you also hear the difference in loudness as it is. The figures and values switch to the one you play.'],
        ['[Restore]', 'Puts one of the [Changed values] back to standard. For a closed pipe, restoring [Left end] makes it an open pipe. For a blown pipe, restoring [Played by] makes it a tapped pipe.'],
      ],
    },
    {
      heading: 'When you hear nothing',
      rows: [
        ['This screen', 'Check that [Speed] is [1x], that [Mute] is not pressed, and that [Volume] is not too low. If the page cannot make a sound, the reason appears beside [Volume].'],
        ['The address of the page', 'A page that starts with http:// makes no sound when you open it from another device. Open a page that starts with https://.'],
        ['Your device', 'Check the volume of the computer or phone. An iPhone may make no sound in silent mode.'],
        ['Headphones', 'If you use wireless headphones or speakers, check which device they are connected to.'],
        ['After switching to another tab or app', 'The sound and the motion stop. Come back and press [▶ Resume] to hear the rest.'],
      ],
      note: 'Sound reaches wireless headphones late, so the time where you press [⏸ Pause] may differ from what you heard. Even if your device cannot make a sound, the figures, values and explanation work in the same way.',
    },
    {
      heading: 'Showing it to someone',
      rows: [['[Copy URL]', 'Copies a URL that opens the string or pipe you see, at the same time. On a narrow screen, it is the button with a chain. The “before” string or pipe, the chosen figure and the length of [Section] are the same too. The language, [Speed] and [Volume] stay as the other person has set them. Opening it does not make a sound.', 'If [Blow pressure] is right at the point where the sounding harmonic changes, a different harmonic may sound on another device or browser.']],
    },
    {
      heading: 'What is lost on reload',
      rows: [
        ['After a reload', 'If you close or reload the page, it goes back to the start of [Standard string]. If you opened a shared URL and have not chosen an experiment or changed a value since, it goes back to the time in that URL. To keep something, make a URL with [Copy URL].'],
        ['Kept without a URL', 'English or Japanese. It is remembered if your browser allows it.'],
      ],
    },
  ],
  words: [
    {
      heading: 'Waves and ends',
      rows: [
        ['Going wave, returning wave', 'A wave moving right, and a wave moving left. The shape you see is always the sum of these 2.'],
        ['Reflection', 'A wave turning back at an end. At a fixed end of a string and at an open end of a pipe, it returns with its sign reversed. At a closed end of a pipe, the pressure returns with the same sign.'],
        ['Round trip, period', 'A round trip is a wave going from end to end and back. A period is the time until the shape repeats: 1 round trip for a string with no stiffness or an open pipe, and 2 for a closed pipe. It is shorter when a blown pipe sounds at a higher harmonic. The shape of a stiff string never repeats exactly, so 1 round trip of the wave of harmonic 1 is taken as its period.'],
        ['Standing wave', 'A going wave and a returning wave added together, which seems to swing in place without moving along.'],
        ['Node, antinode', 'For one harmonic alone, the places that do not move, and the places that move the most.'],
        ['Open pipe, closed pipe', 'A pipe open at both ends, and a pipe closed at one end. Here, it is the left end that is closed.'],
        ['Pressure', 'The change that sound makes in the pressure of the air, measured from the usual pressure.'],
      ],
    },
    {
      heading: 'Pitch',
      rows: [
        ['Frequency (Hz)', 'How many times something repeats in 1 second. The more often, the higher the sound.'],
        ['Fundamental, harmonics', 'The lowest part of a sound is the fundamental. The parts at 2 times, 3 times that frequency and so on are harmonic 2, harmonic 3 and so on. The fundamental also counts as harmonic 1. In a stiff string, the higher the harmonic, the further it is above its whole multiple.'],
        ['Shift from whole multiples', 'How much higher a harmonic of a stiff string is than exactly 2 times, 3 times the fundamental and so on. It is given in cents. It is also called inharmonicity.'],
        ['Stiffness', 'How much a string resists bending. It depends on the material and the thickness of the string. Every real string has some stiffness.'],
        ['Note names', 'A is the name of a note, and the number tells you which octave it is in. A4 is 440 Hz.'],
        ['Octave, cent', 'Doubling the frequency raises the pitch by one octave. A cent is a small unit of pitch: 100 cents make a semitone, and 1,200 cents make one octave.'],
        ['Beats', 'Two sounds of slightly different pitch get louder and quieter together. The number of beats in 1 second is the difference between their frequencies.'],
        ['End correction', 'At an open end, a wave goes a little way out of the pipe before it turns back. The pipe therefore sounds as if it were longer than it is.'],
      ],
    },
    {
      heading: 'Tone and loudness',
      rows: [
        ['Tone', 'What makes two sounds of the same pitch seem different. It depends on which harmonics are mixed in, and how strongly.'],
        ['Spectral centroid', 'The average frequency of the harmonics, weighted by their strength. The higher it is, the brighter the sound.'],
        ['dB (decibel)', 'A way to write ratios of size. −20 dB is 1/10, and −60 dB is 1/1,000.'],
        ['Decay time', 'How many seconds the fundamental takes to drop by 60 dB. Higher harmonics fade faster.'],
        ['The sound you hear', 'For a string, it is the changing force on the left end. For a pipe, it is the sound that comes out of the open right end.'],
      ],
    },
    {
      heading: 'Blowing',
      rows: [
        ['Blow pressure (Pa)', 'The pressure inside the mouth of the player. The higher it is, the faster the breath. At the standard 100 Pa, the breath moves at 12.9 m/s.'],
        ['Travel time of the breath', 'How long a sway of the breath takes to reach the edge of the mouth of the pipe. The harder you blow, the shorter it is.'],
        ['Eddies at the mouth', 'Swirls made by the air going in and out at the mouth of the pipe. The sound loses energy there.'],
        ['Jump', 'When the blowing pressure changes, the tone moves to a different harmonic of the pipe. On a flute, this is also called overblowing.'],
      ],
    },
  ],
  about: [
    {
      heading: 'What is calculated',
      rows: [
        ['Two waves', 'The string or pipe is divided into small cells. The going wave and the returning wave move 1 cell at a time, and turn back at the ends. In a string of a different thickness or a stiff string, the waves are separated by how fine they are, and each moves at its own speed. The pitch and the harmonics come out of this.'],
        ['One calculation for everything', 'The figures, the values and the sound you hear all come from the same waves. No separately made sounds are used.'],
        ['Wave speed', 'For a string, it comes from the tension and the weight of 1 m of string. In a stiff string, the resistance to bending and how fine the wave is matter too. For a pipe, it comes from the temperature.'],
        ['Decay', 'As the waves move, they are made a little smaller and rounder each time. This is why higher parts fade faster.'],
      ],
      note: 'The state at any time is worked out from the start of the sound. Whatever order you move in, the values at the same time are the same.',
    },
    {
      heading: 'How a blown pipe works',
      rows: [
        ['Why the tone lasts', 'The wave in the pipe moves the air at its mouth, and this bends the breath crossing there a little. The bent breath reaches the edge of the mouth a little later, and goes into and out of the pipe by turns. This pushes the returning wave, and makes up for what it loses on each round trip.'],
        ['Why it stops growing', 'As the tone gets louder, the loss in eddies at the mouth grows faster than what the breath adds. Where the gain and the loss balance, the tone goes on at the same loudness.'],
        ['Why it jumps when blown harder', 'The harder you blow, the sooner the breath arrives. It pushes the wave hardest when it takes about 0.3 of a period. When it arrives sooner, a higher harmonic, which has a shorter period, grows more strongly, and the tone jumps to it. A closed pipe resonates only at odd multiples, so it jumps only to odd harmonics: 3, then 5.'],
        ['How it differs from a real flute', 'It is a simple set of equations for how a flute works. The size of the mouth and the like are placeholder values that are not matched to a particular flute. Even at the same pressure, a real flute may have a different pitch and loudness.'],
        ['Even harmonics of a closed pipe', 'In this calculation, a closed pipe blown gently has even harmonics of about 0. Real panpipes do have even harmonics, and on high notes they come close to the odd ones (Fletcher, 2005).'],
      ],
    },
    {
      heading: 'How a stiff string works',
      rows: [
        ['Stiffness [On] and [Off]', 'The resistance to bending is included only when [Stiffness] is [On]. With [Off], the string is an ideal one that bends freely, however thick it is. The [Standard string] is thin, so even with [On], the shift is only 9 cents at harmonic 12.'],
        ['Why harmonics are off whole multiples', 'Both the tension and the resistance to bending pull a bent string back. The finer a wave is, the more the resistance to bending matters, so the faster it travels. Higher harmonics are finer waves, so they are higher than whole multiples.'],
        ['How large the shift is', 'Harmonic n is at n√(1 + B·n²) times the fundamental of the same string without stiffness. B = π³ × Young’s modulus × thickness⁴ ÷ (64 × tension × length²), where Young’s modulus tells how hard the material is to stretch. The thicker, shorter or slacker the string, the larger the shift. Thickness matters most, because of its 4th power.'],
        ['How the ends are held', 'The ends cannot move, but they can tilt, as if held by a pin. Every wave returns with its sign reversed. Ends clamped so that they cannot tilt are not calculated.'],
        ['How it differs from a real piano', 'B is 0.0029 for the [Stiff string]. To make the effect easy to see, it was chosen larger than for the lowest string of a piano. For that string, B is about 0.0001 in a large grand piano, and can reach 0.001 in an upright piano (Dalmont, 2021).'],
      ],
    },
    {
      heading: 'What is not calculated',
      rows: [
        ['Bending of a string with [Stiffness] set to [Off]', 'Stiffness makes the high harmonics of a real string a little higher than whole multiples. With [Off], and with 2 strings, they are exact multiples.'],
        ['Details of a stiff string', 'What is lost inside the string each time it bends is not included. A stiff string fades in the same way as a string with no stiffness. Tilting of the cross-section, waves that squeeze the string along its length, and bending of the supports are not included either.'],
        ['Wound strings and hammers', 'Strings made heavier by winding wire around them, like the low strings of a piano, and striking with a hammer are not calculated.'],
        ['The body and the room', 'You hear a real string through the body of the instrument. Here, neither the body nor the echo of the room is calculated.'],
        ['The width of a finger or nail', 'The string is pulled at a single point and let go in an instant.'],
        ['Stretching, and the direction of the swing', 'The rise in tension during a large swing is not included, nor is the difference between swinging up and down and swinging sideways.'],
        ['Where the sound is lost', 'What leaves through the ends of the string or the open ends of the pipe is treated as if it were lost evenly along the whole length.'],
        ['Details at the ends of a pipe', 'The end correction changing for higher sounds, the effect of open ends on each other, and the sound from the left end are not included.'],
        ['Roughness and noise of the breath', 'A real flute has the hiss of the breath in its tone, and the tone wavers slightly. Here, the breath is perfectly smooth.'],
        ['Lips and reeds', 'Instruments that sound by vibrating lips or a reed work differently from a flute. Here, only the way a flute works is calculated.'],
        ['Changes at the mouth', 'Changing the distance to the edge, or the direction of the breath, while blowing is not included. The pressure does not change while blowing either.'],
      ],
    },
    {
      heading: 'How loudness is set',
      rows: [
        ['Sound scale', 'It is chosen so that, with [Volume] at 0 dB, the highest peak of the calculated sound is half of the most the device can put out. You can see it under [Values]. Only for a stiff string set to [No decay], the sound can grow later, so the scale is chosen from a size that is never exceeded. It may therefore sound quieter than other strings.'],
        ['Before and after', 'Between strings, or between pipes, the scale set by the louder one is used for both, so you can compare how loud they are. For a string and a pipe it is set separately, so their loudness cannot be compared.'],
        ['A pipe that does not sound', 'If a blown sound peaks below 0.01 Pa, the scale is set as if it peaked at 0.01 Pa. This keeps the faint sound of the breath from being as loud as a normal tone. Even so, when you blow almost hard enough for it to sound, you may hear a tone growing just before the breath ends.'],
      ],
    },
    {
      heading: 'Values with a source',
      rows: [
        ['Air', 'The ratio of specific heats 1.4, the gas constant 287.053 J/(kg·K) and the pressure 101,325 Pa are the values for dry air in U.S. Standard Atmosphere, 1976.'],
        ['End correction', 'For each open end, 0.6127 times the radius of the pipe. This is the theoretical value of Levine and Schwinger (1948). Their paper gave 0.6133, and it is corrected here as pointed out in a preprint of 2026.'],
        ['Steel string', 'Young’s modulus 207 GPa and the density 7,850 kg/m³. Wikipedia gives them under “Piano wire” as the values of the standard ASTM A228. The standard itself has not been read.'],
        ['The equation of a stiff string', 'It is the equation for the harmonics of a stiff string with both ends held by pins (Gràcia and Sanz-Perela, 2017).'],
        ['The equations of the breath', 'They are equations used in research on flutes (Terrien and others, 2014). One simple part is added here: the faster a sway is, the less of it the breath carries.'],
      ],
    },
    {
      heading: 'Placeholder values',
      rows: [
        ['String', 'The standard thickness of 0.4 mm, the weight of 1 m of that steel wire, 0.986 g (which grows with the square of the thickness), the standard tension of 80.65 N (which gives 220 Hz), and the 3 mm it is pulled.'],
        ['Pipe', 'The tap, which lasts 0.5 ms and peaks at a pressure of 100 Pa.'],
        ['Decay', 'The standard 4 s for the string and 0.5 s for the pipe. How much faster the higher parts fade: 0.06 for the string and 0.1 for the pipe. A stiff string uses the values for the string as they are.'],
        ['Breath', 'The 4 mm from the mouth of the player to the edge, the breath 1 mm thick, and the edge 0.1 mm off the center of the breath are borrowed from research on a recorder (Auvray and others, 2015). There is no source for making the cross-section of the pipe 5 times as large as its mouth, or for taking 20 ms to start and stop the breath smoothly.'],
      ],
      note: 'Placeholder values were chosen only to be of the right size. They were not measured on real things. When each of them was raised or lowered by 20%, what to look for in the 9 experiments did not change. For values that set the travel time of the breath, such as the distance to the edge, the blowing pressure was adjusted to keep that time the same.',
    },
  ],
};
