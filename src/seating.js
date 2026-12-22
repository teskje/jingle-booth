const Seating = (() => {
  // Slots encode the voice (index % 4), independently of stage position.
  // Fill each section in descending expression order.
  function arrange(singers) {
    const ranked = singers.slice().sort((a, b) => (b.fit?.expression ?? 0) - (a.fit?.expression ?? 0))
    const seats = Array(Math.max(4, ranked.length)).fill(null)
    let next = 0
    const sections = ranked.length === 2 ? [0, 3] : ranked.length === 3 ? [0, 1, 3] : [0, 1, 2, 3]
    for (const part of sections) {
      for (let seat = part; seat < seats.length && next < ranked.length; seat += 4)
        seats[seat] = ranked[next++]
    }
    return seats
  }

  function shuffled(values, moveAll = false) {
    const list = values.slice()
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (moveAll ? i : i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }

  function firstTake(count) {
    const order = Array.from({ length: count }, (_, i) => i)
    const places = shuffled(order)
    // Keep the expression-based casting. Break an accidental repeating
    // four-part pattern, including the default left-to-right quartet.
    const repeats =
      count === 4
        ? places.every((slot, i) => slot === i)
        : places.slice(4).every((slot, i) => slot % 4 === places[i] % 4)
    if (repeats) [places[0], places[1]] = [places[1], places[0]]
    return { order, places, priority: shuffled(order), moves: shuffled(order) }
  }

  // Keep voice slots separate from physical seats. Each shuffle starts
  // from the previous take, including the illustrated stand-ins.
  function remix(count, previous) {
    const ids = Array.from({ length: count }, (_, i) => i)
    const old = previous.order
    // Rotate by at least one whole section so nobody retains their part.
    const slots = [0, 1, 2, 3].flatMap((role) => shuffled(ids.filter((i) => i % 4 === role)))
    const largest = Math.ceil(count / 4)
    const shift = largest + Math.floor(Math.random() * (count - 2 * largest + 1))
    const order = [],
      inverse = []
    slots.forEach((slot, j) => {
      const person = old[slots[(j + shift) % count]]
      order[slot] = person
      inverse[person] = slot
    })
    const places = shuffled(previous.places, true).map((i) => inverse[old[i]])
    return { order, places, priority: shuffled(ids), moves: shuffled(ids) }
  }

  // Two passes per section, split across musical phrases for a large cast.
  // The first close-ups follow the staggered entrances in the recording.
  const cues = [
    [2.75, 4, 0],
    [4, 8, 1],
    [8, 12, 2],
    [14, 16, 3],
    [16, 18.5, 2, true],
    [20, 22, 3, true],
    [22, 24, 1, true],
    [24, 26, 0, true],
  ]
  // Prefer different halves of a large voice section on its two entrances.
  function section(seats, role, second) {
    const indices = seats
      .filter((seat) => seat.index % 4 === role)
      .sort((a, b) => a.x - b.x)
      .map((seat) => seat.index)
    if (indices.length <= 4) return indices
    const split = Math.ceil(indices.length / 2)
    return second ? indices.slice(split) : indices.slice(0, split)
  }
  function ease(t) {
    t = Math.max(0, Math.min(1, t))
    return t * t * (3 - 2 * t)
  }
  const holdDuration = 3
  const finalHold = 4
  const mainToss = { at: 26.76, land: 27.46, strength: 1 }
  // Progress through the instrumental pickup. The words fade completely
  // before the foreground appears. Settle before the first vocal attack.
  function opening(progress, enabled) {
    if (!enabled) {
      const reveal = progress < 0.96 ? 0 : 1
      return { opacity: 1 - ease((progress - 0.64) / 0.28), reveal, tilt: 1 - reveal }
    }
    const opacity = 1 - ease((progress - 0.2) / 0.28)
    const reveal = ease((progress - 0.48) / 0.5)
    const tilt = 0.1 * (1 - ease(progress / 0.48)) + 0.9 * (1 - ease((progress - 0.35) / 0.63))
    return { opacity, reveal, tilt }
  }
  // Keep the quartet together, with one small pullback on the bass entrance.
  function quartetShot(bar) {
    const approach = ease((bar - 9) / 3)
    const release = ease((bar - 12) / 1.32)
    return { zoom: 1 + 0.05 * (approach - release), offset: 0, vertical: 0 }
  }

  // Keep the best framing of each distinct group, with room for the action.
  const bookRoom = 302
  function compose(seats, required, kind = 'section') {
    const rows = seats.at(-1).row + 1
    const scale = seats.at(-1).scale
    const stars = seats.filter((s) => required.includes(s.index))
    const close = kind === 'toss' || kind === 'lean'
    const center = stars.length ? stars.reduce((sum, s) => sum + s.x, 0) / stars.length : 640
    const headroom = kind === 'toss' ? 407 : 255
    const below = kind === 'book' ? bookRoom : 140
    const groups = new Map()
    const heights =
      kind === 'lean' ? [680, 775, 865] : close ? [910, 965, 1040] : [885, 965, 1050, 1220]
    // A single row gives smaller ensembles more distinct groups to cut to.
    // In a crowd, include wider shots so a whole section can fit in a phrase.
    if (!close && seats.length < 40) heights.push(570, 615, 750)
    if (!close && seats.length >= 16) heights.push(1120, 1350)
    if (!close && seats.length >= 64) heights.push(720 / (1.7 * scale), 720 / (2 * scale))
    for (const height of heights) {
      const zoom = Math.min(5.6, 720 / (height * scale))
      if (zoom < 1.06) continue
      const w = 640 / zoom,
        h = 360 / zoom
      // Sample both edges symmetrically, including the outermost singers.
      const steps = Math.ceil((1280 - 2 * w) / (32 * scale))
      const sampled = new Set()
      // The lower edge can't go below the bottom of the stage.
      for (let row = 0; row < rows; row++) {
        const topRow = seats.filter((s) => s.row === row)
        const midY = topRow[Math.floor(topRow.length / 2)].y
        for (const top of kind === 'toss' ? [400, 450] : [210, 255, 300, 345, 400]) {
          const y = Math.min(720 - h, midY - top * scale + h)
          if (stars.some((s) => s.y - y + below * s.scale > h || y - s.y + headroom * s.scale > h))
            continue
          if (sampled.has(y)) continue
          sampled.add(y)
          for (let j = 0; j <= steps; j++) {
            const x = w + ((1280 - 2 * w) * j) / steps
            if (stars.some((s) => Math.abs(s.x - x) + 182 * s.scale > w)) continue
            let score = close ? zoom * scale * 8 - (Math.abs(center - x) / w) * 14 : 0
            const faces = []
            for (const s of seats) {
              const dx = (w - Math.abs(s.x - x)) / s.scale
              const dy = (h - Math.abs(s.y - y)) / s.scale
              const margin = Math.min(dx, dy)
              if (margin < -145) continue
              if (margin < 140) {
                score -= 9 * (1 - Math.abs(margin) / 145)
                continue
              }
              faces.push(s.index)
              if ((s.y - y + h) / s.scale < 240) score -= 0.35
            }
            if (faces.length < 2) continue
            if (!close && faces.length < 3) score -= 6
            score += 2 * zoom * scale - 0.28 * faces.length
            const key = faces.join(',')
            if (!groups.has(key) || score > groups.get(key).score)
              groups.set(key, { x, y, zoom, faces, score })
          }
        }
      }
    }
    return [...groups.values()]
  }

  const wide = { x: 640, y: 360, zoom: 1, faces: [] }

  function actionShot(seats, required, kind) {
    const groups = compose(seats, required, kind)
    return groups.sort((a, b) => b.score - a.score)[0] ?? wide
  }

  function move(view, amount = 1) {
    // Equal changes in apparent size keep the last part of a large
    // pullback from racing across the frame.
    const zoom = view.zoom ** amount
    const travel = view.zoom === 1 ? 0 : (zoom - 1) / (view.zoom - 1)
    return {
      zoom,
      offset: (640 - view.x) * view.zoom * travel,
      vertical: (360 - view.y) * view.zoom * travel,
    }
  }

  // Frame four neighboring singers where possible. Widen the shot if the
  // entrances or the action would otherwise be outside that group.
  function smallCamera(seats, plan) {
    const { parts, showoff, reader } = plan
    const count = seats.length
    const spacing = seats[1].x - seats[0].x
    function group(roles, required = [], { prefer, handRoom = false } = {}) {
      if (count === 7) return { x: 640, y: 375, zoom: 1.11 }
      for (let n = 4; n <= count; n++) {
        const candidates = []
        for (let start = 0; start <= count - n; start++) {
          const slice = seats.slice(start, start + n)
          const includes = (i) => slice.some((s) => s.index === i)
          if (!required.every(includes) || !roles.every((r) => slice.some((s) => s.index % 4 === r)))
            continue
          const x = (slice[0].x + slice.at(-1).x) / 2
          // A raised book puts the mittens farther out than a face.
          const edge = handRoom && (slice[0].index === reader || slice.at(-1).index === reader)
          const padding = edge ? 42 * slice[0].scale : 8
          const zoom = 1280 / (spacing * n + padding)
          // Leave room above the hats and keep the books near the bottom.
          const y = 720 - 360 / zoom
          candidates.push({ x, y, zoom })
        }
        if (candidates.length) {
          const distance = (v) => Math.abs(v.x - (prefer?.x ?? 640))
          return candidates.sort((a, b) => distance(a) - distance(b))[0]
        }
      }
      return { x: 640, y: 360, zoom: 1 }
    }
    const flake = (at) => seats.filter((s) => parts[s.index].flakeAt === at).map((s) => s.index)
    const first = group([0, 1], flake(5))
    const tenor = group([2], [], { prefer: first })
    const book = group([3, 2], [reader], { handRoom: true })
    const toss =
      count === 7
        ? { x: 640, y: 360, zoom: 1 }
        : group(
            [],
            plan.places.filter((i) => i === showoff || parts[i].reaction?.adjacent),
          )
    const later = group([3, 1, 0], flake(20.1), { prefer: toss })
    function pan(from, to, t) {
      const a = move(from),
        b = move(to)
      const mix = (a, b) => a + (b - a) * ease(t)
      return {
        zoom: mix(a.zoom, b.zoom),
        offset: mix(a.offset, b.offset),
        vertical: mix(a.vertical, b.vertical),
      }
    }
    function at(bar) {
      if (bar >= 6.75 && bar < 8) return pan(first, tenor, (bar - 6.75) / 1.25)
      if (bar >= 24.5 && bar < 26) return pan(later, toss, (bar - 24.5) / 1.5)
      if (bar >= 2.75 && bar < 8) return move(first, ease((bar - 2.75) / 1.25))
      if (bar >= 8 && bar < 13.32) return move(tenor, 1 - ease((bar - 12) / 1.32))
      if (bar >= 14 && bar < 19.5)
        return move(book, ease((bar - 14) / 1.4) * (1 - ease((bar - 18.1) / 1.4)))
      if (bar >= 20 && bar < 26) return move(later, ease((bar - 20) / 1.4))
      if (bar >= 26 && bar < 29.2) return move(toss, 1 - ease((bar - 27.7) / 1.5))
      return { zoom: 1, offset: 0, vertical: 0 }
    }
    return { seats, at }
  }

  // Penalize a cut to almost the same group, especially on adjacent phrases.
  function repetition(group, other, adjacent) {
    let shared = 0
    for (const i of group.faces) if (other.has(i)) shared++
    if (!shared) return 0
    const overlap = shared / (group.faces.length + other.size - shared)
    return (adjacent ? 24 * overlap ** 2 : 0) + 16 * overlap ** 8
  }

  // Start with shots that have the fewest choices. Then revisit the early
  // decisions with the rest of the performance in place.
  function balance(shots, count, lean, toss) {
    const seconds = new Float64Array(count)
    const views = []
    function credit(view, duration) {
      for (const i of view.faces) seconds[i] += duration
    }
    // Reserve the comedy shots. Count half of each pullback as a close-up.
    credit(lean, Music.timeAt(35) - Music.timeAt(31.7))
    if (toss) credit(toss, Music.timeAt(27.7 + 1.5 / 2) - Music.timeAt(26))

    // About 28 seconds of close-ups averaging eight faces. Aim for smaller
    // groups in a short row and wider shots for very large casts.
    const goal = Math.min(16, Math.max(6.5, (28 * 8) / count))
    const order = shots
      .map((_, i) => i)
      .sort((a, b) => shots[a].options.length - shots[b].options.length)
    const groups = []
    if (toss) groups[shots.length] = new Set(toss.faces)
    groups[shots.length + 1] = new Set(lean.faces)
    for (let pass = 0; pass < 5; pass++) {
      let changed = false
      for (const j of order) {
        const { options, duration } = shots[j]
        const previous = views[j]
        if (previous) credit(previous, -duration)
        let best = -Infinity,
          pick = wide
        for (const option of options) {
          let score = option.score
          for (const i of option.faces) {
            // Strongly favor a first appearance, then reduce squared error in seconds.
            if (seconds[i] < 0.01) score += 60
            score += 3.5 * duration * (1 - (seconds[i] + duration / 2) / goal)
          }
          // Overlap can only lower this score. Skip it for groups already behind.
          for (let k = 0; k < groups.length && score > best; k++) {
            if (k !== j && groups[k]) score -= repetition(option, groups[k], Math.abs(k - j) === 1)
          }
          if (score > best) {
            best = score
            pick = option
          }
        }
        if (previous !== pick) changed = true
        views[j] = pick
        groups[j] = new Set(pick.faces)
        credit(pick, duration)
      }
      if (!changed) break
    }
    return views.map(({ x, y, zoom }, j) => ({ from: shots[j].from, to: shots[j].to, x, y, zoom }))
  }

  // Plan once per take. A shot only moves the camera. Every singer keeps
  // the same neighbors, shadows and seat, including during a pullback.
  function camera(plan, seats) {
    const { places, parts, reader, showoff } = plan
    const count = places.length
    if (count === 4) return { seats, at: quartetShot }
    if (count < 8) return smallCamera(seats, plan)
    const pair = places.filter((i) => parts[i].wander || parts[i].recoil)
    const lean = actionShot(seats, pair, 'lean')
    const neighbors = places.filter((i) => i === showoff || parts[i].reaction?.adjacent)
    const toss = showoff >= 0 ? actionShot(seats, neighbors, 'toss') : null
    const positions = new Map(seats.map((s) => [s.index, s.x]))
    // Reuse the same candidate frames for every cue without a mandatory subject.
    const groups = compose(seats, [])
    const shots = cues.map(([from, to, role, second]) => {
      const targets = new Set(section(seats, role, second))
      const required = places.filter((i) => {
        const p = parts[i]
        return (
          (p.flipAt >= from && p.flipAt < to) ||
          (p.flakeAt >= from && p.flakeAt < to) ||
          (from === 16 && i === reader)
        )
      })
      const frames = required.length
        ? compose(seats, required, from === 8 ? 'book' : 'section')
        : groups
      const options = []
      for (const frame of frames) {
        if (!frame.faces.some((i) => i % 4 === role)) continue
        let score = frame.score
        for (const i of frame.faces) {
          if (targets.has(i))
            score += 1 - (0.55 * Math.abs(positions.get(i) - frame.x) * frame.zoom) / 640
        }
        options.push({ ...frame, score })
      }
      const duration = Music.timeAt(to === 12 ? to + 1.32 / 2 : to) - Music.timeAt(from)
      return { from, to, options, duration }
    })
    const views = balance(shots, count, lean, toss)
    function at(bar) {
      if (bar >= 12 && bar < 13.32) return move(views[2], 1 - ease((bar - 12) / 1.32))
      if (bar >= 26 && bar < 29.2 && toss) return move(toss, 1 - ease((bar - 27.7) / 1.5))
      // Let the neighbor finish recoiling. Cut wide on the collective breath.
      if (bar >= 31.7 && bar < 35) return move(lean, 1)
      const view = views.find((v) => bar >= v.from && bar < v.to)
      if (view) return move(view)
      return { zoom: 1, offset: 0, vertical: 0 }
    }
    return { seats, at }
  }

  // Assign the small bits of business once per take. Each solo gag must
  // land on someone visible in the corresponding group shot.
  function choreography(photos, { places, priority, moves }, seats) {
    const count = photos.length
    const center = places.slice(1, -1)
    const front = places.filter((_, i) => seats[i].row === seats.at(-1).row)
    // The hat flies off during an especially vigorous downbeat. Keep the
    // culprit between two neighbors for the embarrassed look at the end.
    const middle = front.slice(1, -1)
    const hasHat = (i) => !photos[i].fit?.fullFrame && !photos[i].fit?.hat?.cropped
    const uncovered = (i) => hasHat(i) && !photos[i].fit?.headwear
    // Give the flying hat open sky so it won't cross another face.
    const hatRow = places.filter((_, i) => seats[i].row === 0)
    const throwers = hatRow.slice(1, -1)
    const showoff =
      priority.find((i) => throwers.includes(i) && uncovered(i)) ??
      priority.find((i) => hatRow.includes(i) && uncovered(i)) ??
      priority.find((i) => throwers.includes(i) && hasHat(i)) ??
      priority.find((i) => hatRow.includes(i) && hasHat(i)) ??
      priority.find(hasHat) ??
      -1
    const readers = count < 8 ? center : section(seats, 2, true)
    const reader =
      priority.find((i) => i !== showoff && readers.includes(i) && front.includes(i)) ??
      priority.find((i) => i !== showoff && readers.includes(i)) ??
      readers[0]
    // A turning book needs space for its full diagonal. The outer seats
    // sit farther down the arc and can lose the bottom of the cover.
    const bookGroup =
      count < 8
        ? middle
        : front.filter((i) => {
            const seat = seats[places.indexOf(i)]
            return seat.y + bookRoom * seat.scale <= 720
          })
    const tenors = section(seats, 2, false)
    const confused =
      priority.find((i) => i !== showoff && bookGroup.includes(i) && tenors.includes(i)) ??
      priority.find((i) => i !== showoff && bookGroup.includes(i)) ??
      front.find((i) => i !== showoff)
    const secondReader = priority.find((i) => i !== reader && i !== showoff && front.includes(i))
    const nervous =
      priority.find((i) => i !== reader && i !== showoff && i !== secondReader && front.includes(i)) ??
      front[0]
    const parts = photos.map((_, i) => ({
      personality: moves[i],
      fidget: i === nervous,
      toss: i === showoff ? mainToss : undefined,
      // The small-choir pan crops the front row's books until the pullback.
      flipAt: i === confused ? (count > 4 && count < 8 ? 13.45 : 10.15) : undefined,
      pages: [],
    }))
    if (count >= 8) {
      for (const seat of seats) parts[seat.index].depth = 1 - (2 * seat.row) / seats.at(-1).row
    }
    // Give breaths individual slots. The closing rest is only 560 ms long,
    // so a single singer gets it, even in a choir of hundreds.
    const breathe = (group, key, from, to, limit) => {
      const total = Math.min(limit, Math.ceil(group.length / 3))
      for (let j = 0; j < total; j++) {
        // Scatter the puffs across rows, even before the first shuffle.
        const part = parts[group[Math.floor(((j + 0.5) * group.length) / total)]]
        const jitter = (part.personality * 0.618) % 1
        part[key] = from + ((to - from) * (j + 0.22 * jitter)) / Math.max(1, total - 0.78)
      }
    }
    breathe(priority, 'openingBreath', -2.88, -1.05, 5)
    for (let role = 1; role < 4; role++) {
      const entrance = role * 4
      breathe(
        priority.filter((i) => i % 4 === role),
        'waitingBreath',
        entrance - 2.6,
        entrance - 1.08,
        3,
      )
    }
    const last = priority.find(
      (i) => front.includes(i) && i !== showoff && parts[i].openingBreath === undefined,
    )
    parts[last ?? front[0]].lastBreath = true

    // Pass the look along the row, starting with the two people in
    // the hat shot. The next pair reacts as the camera goes wide again.
    const culprit = places.indexOf(showoff)
    if (culprit >= 0) {
      for (const step of [-1, 1, -2, 2, -3, 3]) {
        const seat = culprit + step
        if (seats[seat]?.row !== seats[culprit].row) continue
        const distance = Math.abs(step)
        parts[places[seat]].reaction = {
          direction: -Math.sign(step),
          at: [0, 26.96, 27.86, 28.24][distance] + (step > 0 ? 0.2 : 0),
          adjacent: distance === 1,
        }
      }
    }
    // A slow lean and a very quick apology during the quiet reprise.
    const wanderer = priority.find((i) => middle.includes(i) && i !== showoff) ?? middle[0]
    const position = front.indexOf(wanderer)
    const direction = position < front.length / 2 ? 1 : -1
    parts[wanderer].wander = direction
    parts[front[position + direction]].recoil = direction

    const canBlink = (i) =>
      photos[i].illustration !== undefined || (photos[i].auto && photos[i].fit?.eyes?.length)
    // Give the silence a beat before two neighbors check whether it's
    // safe to move. They break eye contact as soon as they're caught.
    // Prefer neighbors with two readable faces for the final glance.
    const pairs = front.slice(0, -1).map((i, j) => [i, front[j + 1]])
    const middlePair = Math.floor((pairs.length - 1) / 2)
    const visible = pairs.flatMap((pair, i) => (pair.every(canBlink) ? [i] : []))
    const distance = (i) => Math.abs(i - middlePair)
    const [left, right] = pairs[visible.sort((a, b) => distance(a) - distance(b))[0] ?? middlePair]
    const leftFirst = priority.indexOf(left) < priority.indexOf(right)
    for (const [i, direction] of [
      [left, 1],
      [right, -1],
    ]) {
      const first = (i === left) === leftFirst
      parts[i].look = { direction, at: first ? 1.04 : 1.61, back: first ? 2.06 : 2.47 }
      if (canBlink(i)) parts[i].blinkAtEnd = first ? 0.59 : 3.36
    }
    // Spread the other blinks over the whole cast, including the back
    // rows. A few heads settle slightly even when eyes aren't available.
    const others = priority.filter((i) => i !== left && i !== right)
    others.forEach((i, j) => {
      const jitter = (parts[i].personality * 0.618) % 1
      const at = 0.38 + ((finalHold - 0.76) * (j + 0.3 + jitter * 0.4)) / others.length
      if (canBlink(i)) parts[i].blinkAtEnd = at
      if (j % 4 === 0) parts[i].settleAt = at
    })
    for (const [at, role, second] of [
      [5, 1, false],
      [20.1, 3, true],
    ]) {
      const group = count < 8 ? front : section(seats, role, second)
      const choices = priority.filter((i) => group.includes(i) && canBlink(i) && !parts[i].flakeAt)
      const lucky = choices.find((i) => i % 4 === role) ?? choices[0]
      if (lucky !== undefined) parts[lucky].flakeAt = at
    }
    return { places, showoff, reader, secondReader, parts }
  }

  // Check the top of the book at both ends of the page turn. During a
  // pan or pullback a visible face can still have its music off screen.
  function assignPages(plan, view, order) {
    const { parts, places } = plan
    const count = places.length
    const { seats } = view
    // Prefer the front row. In shots higher up, favor the gaps between
    // the next row's hats so the page stays visible above the cover.
    const byIndex = new Map(
      seats.map((s) => {
        let space = s.row === seats.at(-1).row ? 200 : 160
        for (const other of seats) {
          if (other.row === s.row + 1) space = Math.min(space, Math.abs(s.x - other.x) / s.scale)
        }
        return [s.index, { ...s, space }]
      }),
    )
    for (const [cue, start] of [6.72, 18.86, 28.32].entries()) {
      const used = new Set()
      const turns = Math.min(cue + 1, Math.ceil(count / 3))
      for (let j = 0; j < turns; j++) {
        const at = start + 0.19 * j
        const shots = [at + 0.1, at + 0.58].map((t) => view.at(t))
        let best,
          high = -Infinity
        for (const index of order) {
          if (used.has(index) || parts[index].flipAt > at) continue
          const { x, y, scale, space } = byIndex.get(index)
          const visible = shots.every(
            ({ zoom, offset, vertical }) =>
              Math.abs((x - 640) * zoom + offset) + 118 * scale * zoom < 640 &&
              360 + (y - 360 + 234 * scale) * zoom + vertical < 720 &&
              360 + (y - 360 - 30 * scale) * zoom + vertical > 0,
          )
          if (!visible) continue
          const value = space + (parts[index].pages.length ? 0 : 60)
          if (value > high) {
            best = index
            high = value
          }
        }
        if (best === undefined) continue
        parts[best].pages.push(at)
        used.add(best)
      }
    }
  }

  // Cast the smaller hops after planning the camera. Each one must fit
  // the existing shot, including the space above the singer's head.
  function performance(photos, take) {
    const count = photos.length
    const seats = layout(take.places)
    const plan = choreography(photos, take, seats)
    const view = camera(plan, seats)
    const order = take.priority
    assignPages(plan, view, order)
    if (count >= 12) {
      const { parts, secondReader } = plan
      const beats = count >= 40 ? [21, 24.75, 31] : count >= 24 ? [22.75, 31] : [22.75]
      const byIndex = new Map(view.seats.map((seat) => [seat.index, seat]))
      for (const at of beats) {
        const { zoom, offset, vertical } = view.at(at)
        const candidates = order.filter((i) => {
          const { fit } = photos[i]
          const part = parts[i]
          if (part.toss || fit?.fullFrame || fit?.headwear || fit?.hat?.cropped) return false
          if (Math.abs(at - part.flakeAt) < 1.72 || (i === secondReader && at >= 29.5)) return false
          const { x, y, scale } = byIndex.get(i)
          const center = 360 + (y - 360) * zoom + vertical
          const size = scale * zoom
          return (
            Math.abs((x - 640) * zoom + offset) + 185 * size < 640 &&
            center > 380 * size &&
            center + 150 * size < 720
          )
        })
        // Prefer open sky. If the shot is lower, keep the hop small so
        // the hat stays below the faces in the preceding row.
        const i = candidates.find((i) => byIndex.get(i).row === 0) ?? candidates[0]
        if (i === undefined) continue
        const strength = byIndex.get(i).row === 0 ? 0.68 : 0.49
        parts[i].toss = { at, land: at + 0.54, strength }
      }
    }
    return { ...plan, camera: view }
  }

  function motion(index, time, bar, showoff, reader, part, ending) {
    const { personality, fidget, pages, toss } = part
    // Pure functions of playback time keep preview, scrubbing and export identical.
    const period = 3.1 + ((personality * 1.73 + 1.2) % 2.7)
    // Give each seat one blink during the silence, away from either end.
    const blinkAt = 0.4 + ((personality * 1.47) % (holdDuration - 0.6))
    const blink =
      time < 0
        ? ease((0.08 - Math.abs(time + holdDuration - blinkAt)) / 0.05)
        : ease(
            (0.07 - Math.abs(((time + ((personality * 2.13 + 0.93) % period)) % period) - 0.07)) / 0.045,
          )
    const entrance = ease(time / 0.35) * (1 - ease((time - 42.75) / 0.25))
    const energy = ease((bar - 3) / 24) * (1 - ease((bar - 30) / 2))
    const enthusiasm = 0.12 + ((personality * 47 + 22) % 101) / 60
    const extra = index === showoff ? ease((bar - 8) / 17) * (1 - ease((bar - 26.1) / 0.64)) : 0
    const sway = (enthusiasm * (1 - extra) + 2.45 * extra) * (0.42 + energy) * (1 - ease((bar - 36) / 2))
    // The score stops at the final release. Use real seconds to carry one
    // last sway into the recorded decay, then snap back to attention.
    const encore = index === showoff ? ease((time - 40.55) / 0.85) * (1 - ease((time - 42.55) / 0.2)) : 0
    const caught = ease((time - 42.09) / 0.14) * (1 - ease((time - 42.8) / 0.16))
    const flip = part.flipAt === undefined ? 2 : bar - part.flipAt
    const checkBook = ease((flip + 1.1) / 0.35) * (1 - ease((flip - 0.82) / 0.37))
    const upsideDown = 1 - ease(flip / 0.72)
    const duck = bar < 28 ? bar - 16.55 : bar - 29.5
    const hide = index === reader ? ease(duck / 0.38) * (1 - ease((duck - 1.21) / 0.34)) : 0
    const strength = toss?.strength ?? 0
    const sinceToss = toss ? bar - toss.at : 0
    const sinceLanding = toss ? bar - toss.land : 0
    const snap = ease(sinceToss / 0.15)
    const windup = strength * ease((sinceToss + 0.66) / 0.64) * (1 - snap)
    const fling = strength * snap * (1 - ease((sinceToss - 0.2) / (0.25 + 0.3 * strength)))
    const landing = strength * ease(sinceLanding / 0.08) * (1 - ease((sinceLanding - 0.08) / 0.18))
    const reaction = part.reaction
    const since = reaction ? bar - reaction.at : 0
    const glanceAtHat = reaction
      ? reaction.direction *
        (ease(since / 0.12) * (1 - ease((since - 0.63) / 0.22)) + (reaction.adjacent ? caught : 0))
      : 0
    const wander = (part.wander ?? 0) * ease((bar - 31.85) / 1.76) * (1 - ease((bar - 34.02) / 0.24))
    const recoil = (part.recoil ?? 0) * ease((bar - 33.4) / 0.2) * (1 - ease((bar - 34.38) / 0.38))
    const look = part.look
    const sideways = look
      ? look.direction * ease((ending - look.at) / 0.17) * (1 - ease((ending - look.back) / 0.13))
      : 0
    const settle = part.settleAt === undefined ? 0 : 1 - ease(Math.abs(ending - part.settleAt) / 0.34)
    const glance =
      glanceAtHat -
      recoil +
      sideways +
      (index === showoff ? ease((time - 42.48) / 0.1) * (1 - ease((time - 42.8) / 0.16)) : 0)
    const flake = part.flakeAt === undefined ? -1 : bar - part.flakeAt
    const closure =
      ending >= 0
        ? part.blinkAtEnd === undefined
          ? 0
          : ease((0.095 - Math.abs(ending - part.blinkAtEnd)) / 0.055)
        : Math.max(
            glance || checkBook ? 0 : blink,
            ease((fling - 0.35) / 0.26),
            ease((0.08 - Math.abs(flake - 0.72)) / 0.04),
          )
    const style = [0.48, 1.36, 0.86, 1.11][personality % 4]
    const page = pages.find((at) => bar >= at && bar < at + 0.68)
    const turn = page === undefined ? 0 : (bar - page) / 0.68
    const adjust = fidget
      ? ease((time + 1.93) / 0.23) * (1 - ease((time + 1.54) / 0.37)) +
        ease((ending - 2.74) / 0.16) * (1 - ease((ending - 2.99) / 0.24))
      : 0
    const delay = (personality * 0.367) % 1
    let breath = 0
    if (time < 0 && part.openingBreath !== undefined)
      breath = (time - part.openingBreath) / (0.86 + 0.16 * delay)
    else if (bar >= 35 && bar < 36 && part.lastBreath) breath = (bar - 35.04) / 0.92
    else if (bar < 12 && part.waitingBreath !== undefined)
      breath = (bar - part.waitingBreath) / (0.67 + 0.18 * delay)
    return {
      glance,
      settle,
      wander,
      recoil,
      flake: flake >= 0 && flake < 1.72 ? flake : -1,
      encore,
      checkBook,
      upsideDown,
      turn,
      adjust,
      breath: breath > 0 && breath < 1 ? breath : 0,
      snow: toss && sinceLanding >= 0 ? ease(sinceLanding / 31) : ease((bar - 2 - 4 * delay) / 31),
      blink: closure > 0,
      closure,
      staring: time < 0 || ending >= 0,
      entrance,
      sway: sway * entrance * (1 - 0.75 * hide),
      hide,
      windup,
      fling,
      landing,
      toss,
      hatOff: !!toss && sinceToss >= 0 && sinceLanding < 0,
      emphasis: (0.88 + energy * 0.96) * (1 + (style - 1) * (0.62 + 0.38 * energy)),
    }
  }

  function layout(places) {
    const count = places.length
    // Leave the quartet and small group framings alone. For larger groups,
    // fit the whole silhouette, including the outer hats and the front books.
    const ensemble = count >= 8
    const height = ensemble ? 640 : 650
    const body = ensemble ? 645 : 600
    const step = ensemble ? 402 : 445
    const spread = ensemble ? 0.2 : 0
    let widths,
      scale,
      gap,
      best = 0
    for (let r = 1; r <= count; r++) {
      const vertical = height / (body + (r - 1) * step)
      if (vertical <= best) break
      // Spread the wider rows throughout the group, ending on a full row.
      const sizes = Array.from(
        { length: r },
        (_, i) => Math.floor(((i + 1) * count) / r) - Math.floor((i * count) / r),
      )
      const widest = sizes.at(-1)
      const span = widest - 1 + (sizes.at(-2) === widest ? 2 * spread : 0)
      const edges = ensemble ? 366 : 322
      const fit = Math.min(1230 / (span * 322 + edges), vertical)
      // Favor filling the frame when one extra row costs very little
      // face size (for instance, sixteen singers in three rows).
      const score = ensemble ? fit * (0.58 + (0.42 * fit) / vertical) : fit
      if (score > best) {
        best = score
        widths = sizes
        scale = fit
        gap = ensemble
          ? Math.min(370 * fit, (1230 - edges * fit) / span)
          : Math.min(350 * fit, 1230 / widest)
      }
    }
    const rows = widths.length
    const seats = []
    // Expand vertically when width is the limiting factor.
    const rowStep = ensemble ? Math.min(460 * scale, (height - body * scale) / (rows - 1)) : step * scale
    let offset = 0
    for (let row = 0; row < rows; row++) {
      const width = widths[row]
      const depth = rows - 1 - row
      const front = ensemble ? row / (rows - 1) : 0.5
      const size = scale * (0.94 + front * 0.12)
      // Unequal rows naturally interleave. Shift matching rows in opposite
      // directions so their faces also fall between the preceding singers.
      if (ensemble) {
        if (width === widths[row - 1]) offset = -offset
        else if (width !== widths[row + 1]) offset = 0
        else offset ||= -spread
      }
      for (let j = 0; j < width; j++) {
        const index = seats.length
        const x = 640 + (j - (width - 1) / 2 + offset) * gap
        const side = (x - 640) / 560
        const arc = ensemble ? 70 * side ** 2 - 36 : 0
        const variation = ensemble ? 9 * Math.sin(index * 2.4) : j % 2 ? 9 : -9
        seats.push({
          index: places[index],
          x,
          y: 720 - depth * rowStep + (arc + variation - 302) * scale,
          scale: size,
          angle: ensemble ? 3 * Math.sin(index * 4.1) - 3 * side : [-4, 3, -2, 4][index % 4],
          row,
        })
      }
    }
    return seats
  }
  return { arrange, firstTake, remix, performance, motion, opening, holdDuration, finalHold }
})()
