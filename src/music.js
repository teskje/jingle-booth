// The recording is a single performance. Measure times are hand marked against
// the audio. Each row of syllable boundaries is in sixths of a 3/4 measure.
const Music = (() => {
  const duration = 43
  const bars = [2.96, 4.09, 5.15, 6.26]
    .map((t) => t - 2.75)
    .concat(
      [
        42.79, 43.88, 45, 46.13, 47.26, 48.35, 49.45, 50.54, 51.65, 52.73, 53.81, 54.91, 55.88, 57.05,
        58.13, 59.19, 60.25, 61.36, 62.42, 63.44, 64.47, 65.59, 66.65, 67.71, 68.7, 69.73, 70.83, 71.84,
        72.92, 74.02, 75.08, 76.05, 76.61, 79.24, 80.12,
      ].map((t) => t - 38.07),
    )
  const parts = [[], [], [], []]
  const motif = [0, 2, 3, 4, 6],
    long = [0, 6],
    climb = [0, 1, 2, 3, 4, 5, 6]
  function phrase(voice, m, steps, gain) {
    const width = (bars[m + 1] - bars[m]) / 6
    for (let j = 0; j < steps.length - 1; j++) {
      parts[voice].push({
        start: bars[m] + steps[j] * width,
        length: (steps[j + 1] - steps[j]) * width,
        gain: gain * (j === 0 ? 1 : j % 2 ? 0.78 : 0.9),
      })
    }
  }
  for (let m = 0; m < 32; m++) {
    const gain = m < 4 ? 0.81 : m < 12 ? 0.85 : m < 24 ? 1.09 : m < 28 ? 0.94 : 0.76
    const running = m === 24 || m === 26
    phrase(0, m, running ? climb : motif, gain)
    if (m >= 4) phrase(1, m, m < 12 ? long : running ? [0, 3, 4, 5, 6] : motif, gain * 0.87)
    if (m >= 8) phrase(2, m, m < 12 ? long : m >= 16 && m < 20 ? [0, 4, 6] : motif, gain * 0.95)
    if (m >= 12) phrase(3, m, m >= 24 && m < 28 ? long : motif, m >= 24 && m < 28 ? 0.28 : gain)
  }
  // The quiet reprise still has twelve syllables. These attacks follow
  // the consonants in the recording as the choir slows before the breath.
  const reprise = [34.85, 35.21, 35.39, 35.61, 35.95, 36.28, 36.49, 36.65, 37.01, 37.34, 37.52, 37.69, 37.98]
  for (let v = 0; v < 4; v++) {
    for (let j = 0; j < reprise.length - 1; j++) {
      const start = reprise[j]
      parts[v].push({
        start,
        length: reprise[j + 1] - start,
        gain: [0.73, 0.54, 0.62, 0.55][j % 4] * (1 - v * 0.06),
      })
    }
    parts[v].push({ start: bars[36], length: bars[37] - bars[36], gain: 0.35 })
  }
  phrase(0, 37, motif, 0.87)
  function measure(time) {
    const next = bars.findIndex((t) => t > time)
    if (next === 0) return 0
    if (next < 0) return bars.length - 1
    return next - 1 + (time - bars[next - 1]) / (bars[next] - bars[next - 1])
  }
  function timeAt(bar) {
    if (bar <= 0) return bars[0]
    if (bar >= bars.length - 1) return bars.at(-1)
    const i = Math.floor(bar)
    return bars[i] + (bar - i) * (bars[i + 1] - bars[i])
  }
  const backing = []
  function instrument(kind, m, offset, length, pitch, gain) {
    const beat = (bars[m + 1] - bars[m]) / 3
    backing.push({ kind, start: bars[m] + offset * beat, length: length * beat, pitch, gain })
  }
  // Match the choir's A-flat minor and slight sharpness in the archival transfer.
  const chime = [83, 82, 83, 80]
  const roots = [
    44, 44, 44, 44, 44, 42, 40, 39, 44, 42, 40, 39, 40, 44, 49, 44, 44, 44, 44, 44, 44, 44, 44, 44, 39,
    39, 39, 39, 42, 40, 39, 37, 44, 44, 44,
  ]
  roots.forEach((root, m) => {
    const swell =
      m < 4 ? 0.58 : m < 12 ? 0.75 : m < 16 ? 0.91 : m < 24 ? 1.21 : m < 28 ? 0.88 : m < 32 ? 0.7 : 0.5
    if (m < 32) {
      chime.forEach((pitch, j) => {
        if ((m < 4 && j !== 0) || (m >= 16 && m < 28 && j !== 0)) return
        instrument('bell', m, motif[j] / 2, 3.8, pitch, (j === 0 ? 0.34 : 0.21) * swell)
      })
    }
    if (m >= 2) {
      instrument('bow', m, 0, 3, root, 0.41 * swell)
      if (m < 24) instrument('bow', m, 0, 3, root + 7, 0.19 * swell)
    }
    if (m >= 8 && m < 32) {
      instrument('pluck', m, 0, 1.6, root - 12, 0.59 * swell)
      instrument('pluck', m, 1, 1, root + 7, 0.21 * swell)
      instrument('pluck', m, 2, 1, root + 12, 0.23 * swell)
    }
    if (m >= 12 && m < 28) {
      instrument('drum', m, 0, 2.5, 34, 0.62 * swell)
      if (m >= 16 && m < 24) instrument('drum', m, 2.5, 0.5, 41, 0.22)
    }
    if (m % 8 === 0) instrument('bell', m, 0, 7, 68, 0.48 * swell)
  })
  instrument('bell', 36, 0, 3.2, 71, 0.25)
  instrument('bell', 37, 2, 5, 80, 0.38)
  function mouth(voice, time) {
    const note = parts[voice].find((n) => time >= n.start && time < n.start + n.length)
    if (!note) return 0
    const t = time - note.start
    const open = Math.min(1, t / 0.043, Math.max(0, note.length - t - 0.012) / 0.066)
    return open * (0.8 + 0.2 * Math.exp(-t * 11) + 0.055 * Math.sin(18 * t)) * note.gain
  }

  const rate = 24000,
    tau = 2 * Math.PI,
    hz = (n) => 440 * 2 ** ((n - 68.86) / 12)
  const sine = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((tau * i) / 4096))
  function waveTable(f) {
    const table = new Float32Array(4096)
    for (let h = 1; h * f < 5600; h++) {
      const peak = (center, width) => Math.exp(-0.5 * ((h * f - center) / width) ** 2)
      const gain = (1 + 0.5 * peak(600, 130) + 0.9 * peak(2500, 500)) / h ** 1.35
      for (let j = 0; j < table.length; j++) table[j] += gain * sine[(j * h + 73 * h * h) & 4095]
    }
    const norm = Math.sqrt(table.reduce((s, x) => s + x * x, 0) / 4096)
    return table.map((x) => x / norm)
  }
  // A small detuned section with independent pitch drift, vibrato and staggered attacks.
  function ensemble(note, table) {
    const f = hz(note.pitch),
      count = 4
    const data = new Float32Array(Math.ceil((note.length + 0.12) * rate))
    for (let k = 0; k < count; k++) {
      const drift = k / count - 0.5
      const incr = ((4096 * f) / rate) * (1 + 0.019 * drift)
      const speed = (4096 * (5.1 + drift * 1.7)) / rate
      let phase = (k * 747 + note.start * 50) % 4096
      for (let j = k * 59; j < data.length; j++) {
        const vibrato = sine[(j * speed + 591 * k) & 4095]
        phase += incr * (1 + 0.005 * vibrato - 0.018 * Math.max(0, 1 - j / 1800))
        data[j] += table[phase & 4095] / Math.sqrt(count)
      }
    }
    return data
  }
  function strike(note) {
    const f = hz(note.pitch),
      drum = note.kind === 'drum'
    const partials =
      note.kind === 'bell'
        ? [
            [1, 1],
            [2.003, 0.44],
            [2.71, 0.21],
            [4.13, 0.12],
            [5.43, 0.08],
          ]
        : drum
          ? [
              [1, 1],
              [1.54, 0.35],
              [2.1, 0.18],
            ]
          : [
              [1, 1],
              [2, 0.6],
              [3, 0.27],
              [4, 0.15],
              [5, 0.1],
            ]
    const result = new Float32Array(Math.ceil((note.length + 0.12) * rate))
    for (const [multiple, level] of partials) {
      let phase = 0,
        amplitude = level
      const decay = Math.exp((-(drum ? 6 : note.kind === 'bell' ? 1.9 : 7) * multiple) / rate)
      for (let i = 0; i < result.length; i++) {
        phase += ((4096 * f * multiple) / rate) * (drum ? 1 + 1.45 * Math.max(0, 1 - i / 1900) ** 4 : 1)
        result[i] += sine[phase & 4095] * amplitude
        amplitude *= decay
      }
    }
    return result
  }
  function hall(track, side) {
    const wet = new Float32Array(track.length)
    for (const delay of [1013, 1277, 1559, 1723, 1889, 1997]) {
      const n = delay + side * 82
      const line = new Float32Array(n)
      for (let j = 0; j < track.length; j++) {
        const p = j % n,
          x = line[p]
        wet[j] += x * 0.119
        line[p] = track[j] + x * 0.53 + line[(p + n - 1) % n] * 0.18
      }
    }
    for (let i = 0; i < track.length; i++)
      track[i] = (track[i] + wet[i]) * Math.min(1, (track.length - i) / rate / 0.6)
  }

  // Match the recording's opening tempo. Let the final chimes decay
  // while the singers wait for their entrance.
  const introDuration = 6.38
  function prelude() {
    const notes = []
    const pickup = 0.05
    const roots = [44, 44, 40, 42, 40, 39]
    const bar = (introDuration + bars[0] - pickup) / roots.length
    for (const [i, root] of roots.entries()) {
      const start = pickup + i * bar
      const add = (kind, pitch, gain, length, beat = 0) =>
        notes.push({ kind, pitch, gain, start: start + beat * bar / 3, length: length * bar / 3 })
      add('bell', 68, i === 0 ? 0.48 : 0.22, 5)
      chime.forEach((pitch, j) => {
        add('bell', pitch, j === 0 ? 0.56 : 0.36, 3.4, motif[j] / 2)
      })
      if (i > 0) {
        add('bow', root, 0.14 + i * 0.027, 3)
        add('bow', root + 7, 0.12, 3)
      }
      if (i >= 2) add('pluck', root - 12, 0.4, 2)
    }
    return render(notes, introDuration + 0.8)
  }

  async function render(notes, seconds) {
    const stereo = [0, 1].map(() => new Float32Array(seconds * rate))
    const tables = new Map()
    let last = performance.now()
    for (const note of notes) {
      const { start, pitch, length, kind, gain } = note
      let data
      if (kind !== 'bow') data = strike(note)
      else {
        if (!tables.has(pitch)) tables.set(pitch, waveTable(hz(pitch)))
        data = ensemble(note, tables.get(pitch))
      }
      const pan = 0.25 * Math.sin(pitch * 4)
      const volume = gain * 0.067
      const left = Math.sqrt(1 - pan) * volume,
        right = Math.sqrt(1 + pan) * volume
      const attack = kind === 'bow' ? 0.16 : 0.004
      const begin = Math.round(start * rate)
      for (let i = 0; i < data.length && begin + i < stereo[0].length; i++) {
        const t = i / rate
        const env = Math.min(1, t / attack) * Math.max(0, Math.min(1, (length + 0.1 - t) / 0.18)) ** 2
        stereo[0][begin + i] += data[i] * env * left
        stereo[1][begin + i] += data[i] * env * right
      }
      if (performance.now() - last > 20) {
        await new Promise((r) => setTimeout(r, 0))
        last = performance.now()
      }
    }
    stereo.forEach(hall)
    return stereo
  }
  const accompaniment = () => render(backing, duration)
  return { duration, introDuration, mouth, measure, timeAt, rate, accompaniment, prelude }
})()
