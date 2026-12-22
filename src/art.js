// Original artwork. Each layer is rasterized once, then animated as a paper puppet.
const Art = (() => {
  const svg = (body, view = '0 0 1280 720') => {
    const [, , w, h] = view.split(' ')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${view}">${body}</svg>`
  }
  const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
  const group = (transform, contents) => `<g transform="${transform}">${contents}</g>`
  const at = (x, y, body, scale = 1, angle = 0) =>
    group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`, body)
  const path = (d, fill, stroke = 'none', width = 0) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
  const oval = (x, y, rx, ry, fill, stroke = 'none', w = 0) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
  const dot = (x, y, r, fill) => oval(x, y, r, r, fill)
  const rect = (x, y, w, h, color, r = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`
  const gradient = (id, colors, radial = false) => {
    const type = radial ? 'radialGradient' : 'linearGradient'
    return (
      `<${type} id="${id}" ${radial ? '' : 'x2="0" y2="1"'}>` +
      colors
        .map(
          (c, i) =>
            `<stop offset="${i / (colors.length - 1)}" stop-color="${c}" stop-opacity="${radial ? 1 - i / (colors.length - 1) : 1}"/>`,
        )
        .join('') +
      `</${type}>`
    )
  }
  const star = path('M0 -16 Q2 -2 11 0 Q2 2 0 16 Q-2 2 -11 0 Q-2 -2 0 -16', '#fff2b1')
  const snowflake = many(6, (i) =>
    at(0, 0, path('M0 0V-22 M-6 -16L0 -10 6 -16', 'none', '#fff3ca', 3), 1, i * 60),
  )
  const positions = [
    [185, 426, -5],
    [480, 393, 3],
    [785, 431, -3],
    [1090, 399, 5],
  ]
  function forestTree(x, y, s, far = false) {
    const ink = far ? '#285174' : '#0b3243'
    return at(
      x,
      y,
      rect(-8, -100, 16, 100, ink) +
        many(5, (i) => {
          const w = 28 + i * 14,
            h = 65 + i * 12
          return at(
            0,
            -325 + i * 47,
            path(
              `M0 0 Q${-w * 0.6} ${h * 0.8} ${-w} ${h} Q0 ${h * 0.84} ${w} ${h} Q${w * 0.5} ${h * 0.76} 0 0`,
              ink,
            ) +
              path(
                `M0 -5 Q${-w * 0.45} ${h * 0.48} ${-w * 0.9} ${h * 0.71} q-5 14 20 6 Q0 ${h * 0.53} ${w * 0.58} ${h * 0.8} q30 6 14 -12 Q${w * 0.42} ${h * 0.5} 0 -5`,
                far ? '#82b4ce' : '#ddf4fc',
              ),
          )
        }),
      s,
    )
  }
  function windowPane(color, variant) {
    const glass = dot(0, 0, 42, 'url(#glow)') + rect(-11, -15, 22, 30, '#ffde83', 3)
    if (!variant) return glass + path('M0 -15V15 M-11 0H11', 'none', color, 3)
    // Keep a single, open lower pane so even the smallest face is readable.
    const cap = variant === 1 ? '#a13b38' : '#315061'
    return (
      glass +
      path('M0 -15V-5 M-11 -5H11', 'none', color, 2.5) +
      at(
        variant === 1 ? -1 : 1,
        10,
        oval(0, 1, 8, 7, '#713b3d') +
          oval(0, 1.5, 6.5, 5.5, '#ffb875') +
          dot(-2.8, 1.2, 1.3, '#351d26') +
          dot(2.8, 1.2, 1.3, '#351d26') +
          path('M-8 -2Q-7 -12 1 -11Q8 -11 8 -2Z', cap) +
          rect(-9, -4, 18, 3, '#fff4cb', 1.5),
      ) +
      rect(-12, 14, 24, 3, color)
    )
  }
  function house(x, y, s, color, watcher) {
    return at(
      x,
      y,
      rect(-67, -80, 135, 80, color) +
        rect(28, -128, 19, 62, color) +
        rect(24, -130, 27, 8, '#fff', 3) +
        path('M-70 -79L0 -136 70 -79Z', color) +
        path('M-83 -73L0 -142 82 -73', 'none', '#e2f4ff', 15) +
        many(3, (i) => at(-44 + 44 * i, -42, windowPane(color, i === watcher ? 1 + (i % 2) : 0))) +
        dot(0, -92, 8, '#ffce68'),
      s,
    )
  }
  function scenery() {
    let seed = 492
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const defs =
      '<defs>' +
      gradient('night', ['#060f32', '#101f4a']) +
      gradient('sky', ['#101f4a', '#264985', '#5da9c0', '#ffb88e']) +
      gradient('glow', ['#ffbf53', '#ff9226'], true) +
      gradient('mist', ['#fff8cb', '#fff2c5'], true) +
      '</defs>'
    const lights = many(26, (i) => {
      const x = 15 + 50 * i,
        t = (x + 60) / 705
      const y = -23 + 87 * (1 - ((t % 1) * 2 - 1) ** 2)
      const color = ['#ffb443', '#ff5b4e', '#72e6c6', '#ffdc68'][i % 4]
      return at(
        x,
        y,
        dot(0, 22, 38, 'url(#glow)') +
          rect(-5, 0, 10, 14, '#15213c', 2) +
          oval(0, 21, 8.5, 12, color) +
          oval(-2, 21, 4, 8, '#fff5bc'),
        1,
        12 * Math.sin(i * 9),
      )
    })
    const sky = svg(
      defs +
        rect(0, -220, 1280, 221, 'url(#night)') +
        rect(0, 0, 1280, 720, 'url(#sky)') +
        many(170, () => dot(next() * 1280, next() * 415, next() * 2 + 0.4, '#c0e4f8')) +
        many(24, () => at(next() * 1280, next() * 290, star, 0.2 + next() * 0.69)) +
        dot(934, 162, 109, 'url(#mist)') +
        path('M953 106 A57 57 0 1 0 985 193 A66 66 0 0 1 953 106', '#fff3bc') +
        path(
          'M0 311L85 240 201 338 392 205 538 291 679 167 861 314 1046 245 1190 302 1280 202 V580H0Z',
          '#467ca3',
        ) +
        path(
          'M532 295L679 167 803 268 704 222 685 244 650 218Z M333 246L392 205 466 259 396 235 377 248 373 238Z M1232 255L1280 202V245Z',
          '#98c6dc',
        ) +
        path('M0 263Q320 410 628 312T1280 307V720H0Z', '#31638b') +
        many(104, (i) =>
          dot((i * 719) % 1280, -1 - ((i * i * 53 + i * 11) % 217), 0.7 + (i % 5) * 0.33, '#c0e4f8'),
        ) +
        many(14, (i) => at((i * 379 + 41) % 1280, -18 - ((i * 83) % 170), star, 0.26 + (i % 4) * 0.15)),
      '0 -220 1280 940',
    )
    const village = svg(
      defs +
        many(44, (i) => forestTree(i * 30, 420 + next() * 59, 0.23 + next() * 0.32, true)) +
        path('M0 412Q330 353 610 405T1280 372V720H0Z', '#a3cadd') +
        many(10, (i) =>
          house(
            i * 146 + 41,
            446 + next() * 27,
            0.55 + next() * 0.41,
            ['#783e51', '#4f3852', '#a15547'][i % 3],
            [null, 1, null, 2, null, 0, null, 1][i],
          ),
        ) +
        path('M0 442Q390 560 790 447T1280 489V720H0Z', '#d7ebfa') +
        forestTree(62, 558, 1.15) +
        forestTree(1213, 535, 1.04) +
        forestTree(1281, 548, 1.45) +
        forestTree(-8, 556, 1.45) +
        path('M0 550Q345 510 685 562T1280 510V720H0Z', '#f0faff') +
        // Two winding trails lead from the village to the front row.
        many(2, (k) =>
          many(12, (j) => {
            const step = j / 11
            const side = j % 2 ? -1 : 1
            const x = 185 + step * 215 + side * (8 + step * 8) + 34 * Math.sin(step * 5)
            return at(
              k ? 1280 - x : x,
              512 + step * 193 + 15 * k,
              oval(0, 2, 7, 13, '#fff') +
                oval(0, 0, 7, 12, '#c3dced') +
                oval(0, -3, 6, 7, '#b2cede') +
                rect(-5, 6, 10, 4, '#b2cede', 2),
              0.45 + 0.83 * step,
              (k ? 1 : -1) * (37 + side * 13 + 21 * Math.cos(step * 5)),
            )
          }),
        ),
    )
    const garland = svg(
      defs + path('M-60 -23Q292.5 151 645 -23Q997.5 151 1350 -23', 'none', '#101b2e', 5) + lights,
    )
    return { sky, village, garland }
  }

  const white = '#fff4db',
    ink = '#281c2a'
  // Cloth, scarf, mitten shadow, songbook and collar style.
  const coats = [
    ['#d5333b', '#ffb333', '#901c35', '#175445', 'stripe'],
    ['#0c8679', '#fba935', '#07515b', '#a52634', 'stripe'],
    ['#32899a', '#46b79e', '#16586b', '#96293a', 'stripe'],
    ['#b32e3b', '#e89927', '#761c38', '#105648', 'stripe'],
    ['#693e86', '#ee95ae', '#462e67', '#184f55', 'knit'],
    ['#285498', '#ed5741', '#1c366b', '#813141', 'shearling'],
    ['#ba4925', '#ffbe49', '#89302b', '#234863', 'knit'],
    ['#234758', '#cf3b48', '#122f49', '#007168', 'bow'],
    ['#db577c', '#83dfca', '#9e3358', '#503975', 'shearling'],
    ['#2f7450', '#e64241', '#114431', '#792735', 'bow'],
  ]
  // Forehead reference line for each drawing. The headbands arch above
  // this line, while the low knit brims sit directly on it.
  const hatBrims = [-55, -55, -68, -55, -85, -62, -82, -59, -78, -69]
  // Follow a line inside the opaque band of each drawing, then let
  // the hair fan back out past the temples. These use headwear coordinates.
  const knit = '-123 -84 H123'
  const hatMasks = [
    '-130 -21 C-160 -204 146 -212 132 -21',
    knit,
    '-125 -76 Q-2 -146 116 -91',
    knit,
    '-137 -80 Q0 -130 137 -80',
    '-124 -59 Q-4 -214 124 -59',
    '-122 -83 Q-5 -126 121 -86',
    '-133 -94 H133',
    '-112 -88 Q-32 -142 115 -109',
    '-121 -83 Q0 -120 121 -83',
  ].map((curve) => 'M-500 700 V65 H-210 Q-155 0 ' + curve + ' Q155 0 210 65 H500 V700 Z')
  const hatCount = hatBrims.length
  function hatPlacement(hat, fit) {
    // The earmuffs and antlers have open arches. Shorten those arches
    // when the crown is low so the band still touches the head.
    const arch = hat === 0 ? 85 : hat === 5 ? 60 : 0
    const height = 0.65 + 0.35 * fit.width
    const limit = arch ? Math.max(0.58, (fit.y - fit.crown) / arch) : height
    return { brim: hatBrims[hat], height: Math.min(height, limit) }
  }
  // Fit a single parabola to the space above the singer. Check the
  // rotating outline across the flight so a tilted pom-pom can peak
  // before the center of the hat without flattening the top of the arc.
  function hatLift(outline, start, end, strength, headroom) {
    let lift = 78 * strength
    for (let j = 1; j < 10; j++) {
      const t = j / 10
      const arc = 4 * t * (1 - t)
      const angle = (end.angle - start.angle) * t + 0.24 * strength * arc
      const sin = Math.sin(angle),
        cos = Math.cos(angle)
      const center = start.y + (end.y - start.y) * t
      for (const p of outline) {
        const y = center + (p.x - start.x) * sin + (p.y - start.y) * cos
        lift = Math.min(lift, (headroom + y - 12) / arc)
      }
    }
    return Math.max(0, lift)
  }
  // Draw unused combinations first. Favor less worn items, so even a
  // small group gets different silhouettes. Re-seating keeps each outfit.
  function dress(members, shuffle = false) {
    const pairs = Array(hatCount * coats.length).fill(0)
    const hatUses = Array(hatCount).fill(0)
    const coatUses = Array(coats.length).fill(0)
    function count({ hat, coat }) {
      pairs[hat * coats.length + coat]++
      hatUses[hat]++
      coatUses[coat]++
    }
    if (!shuffle) for (const member of members) if (member.outfit) count(member.outfit)
    for (const [index, member] of members.entries()) {
      if (!shuffle && member.outfit) continue
      const previous = members[index - 1]?.outfit
      let best = Infinity,
        choice
      // Open bands reveal missing hair or a second hat in the source.
      // Ear flaps can cover the visible eye in a strong side profile.
      const fit = member.fit
      const coverCrown = fit?.headwear || fit?.hat?.cropped
      const profile = Math.abs(fit?.nose?.x) > 68
      let min = Infinity
      for (let id = 0; id < pairs.length; id++) {
        if (pairs[id] > min) continue
        const hat = Math.floor(id / coats.length),
          coat = id % coats.length
        if (coverCrown && (hat === 0 || hat === 5)) continue
        if (profile && (hat === 0 || hat === 7)) continue
        if (pairs[id] < min) {
          min = pairs[id]
          best = Infinity
        }
        const repeat = member.outfit?.hat === hat && member.outfit.coat === coat
        const neighbor = (previous?.hat === hat ? 4 : 0) + (previous?.coat === coat ? 2 : 0)
        const score = hatUses[hat] + coatUses[coat] + neighbor + (repeat ? 100 : 0) + Math.random()
        if (score < best) {
          choice = { hat, coat }
          best = score
        }
      }
      member.outfit = choice
      count(choice)
    }
  }
  const skin = ['#ffbf91', '#ab5a42', '#ffd1aa', '#f3a877']
  const hair = ['#b7421c', '#301d2b', '#261c29', '#673429']
  const holly =
    many(2, (k) =>
      group(
        k ? 'scale(-1 1)' : '',
        path('M0 0Q-8 -17 -4 -30Q-21 -22 -34 -40Q-31 -18 -48 -15Q-24 3 0 0', '#148057') +
          path('M0 0L-28 -24', 'none', '#005846', 3),
      ),
    ) +
    dot(-10, 0, 10, '#d11b38') +
    dot(8, -6, 10, '#f43744') +
    dot(2, 9, 10, '#bc1430') +
    dot(6, -10, 3, '#ffc3a6')
  function headwear(i) {
    if (i === 4)
      return (
        path('M-92 -82L-109 -218Q0 -243 109 -218L90 -82Z', '#21203a') +
        path('M-80 -205L-66 -123', 'none', '#40385c', 17) +
        path('M-98 -149Q-1 -166 98 -149L91 -98H-91Z', '#c82038') +
        path('M-143 -78Q0 -132 143 -78', 'none', '#141a31', 31) +
        at(79, -116, holly, 1.12, 24)
      )
    if (i === 5)
      return (
        many(2, (k) =>
          group(
            k ? 'scale(-1 1)' : '',
            path(
              'M-63 -118Q-118 -159 -103 -244M-102 -204Q-133 -195 -148 -227M-96 -173Q-66 -184 -62 -211',
              'none',
              '#8b4929',
              24,
            ) + path('M-71 -136Q-108 -173 -103 -242', 'none', '#cb7941', 8),
          ),
        ) +
        path('M-125 -54Q-4 -209 125 -54', 'none', '#971630', 24) +
        path('M-124 -61Q-4 -216 124 -61', 'none', '#ee3342', 17) +
        at(-83, -104, holly, 0.82, -32)
      )
    if (i === 6)
      return (
        path('M-123 -88Q-121 -201 -13 -213Q103 -245 150 -153Q101 -180 78 -138L117 -88Z', '#16885e') +
        path('M-99 -161Q-2 -137 89 -209L119 -192Q43 -134 -117 -129Z', '#6fca79') +
        path(
          'M-130 -64L-131 -145L-87 -98L-54 -165L-12 -109L28 -168L70 -103L117 -155L130 -72Q0 -119 -130 -64',
          '#ee3843',
        ) +
        dot(148, -152, 23, '#ffbf38') +
        path('M136 -141L156 -149', 'none', '#9e5421', 5) +
        dot(139, -160, 6, white)
      )
    if (i === 7)
      return (
        path('M-139 -66Q-155 -209 0 -211Q159 -208 139 -52Z', '#3d62a1') +
        path('M-34 -199L-34 -134M34 -199L34 -134', 'none', '#688dce', 9) +
        many(2, (k) =>
          at(
            k ? 128 : -128,
            -55,
            rect(-23, -37, 46, 130, '#233d6f', 22) + rect(-15, -37, 30, 120, '#ffcc85', 15),
          ),
        ) +
        rect(-131, -161, 262, 83, '#ce854c', 29) +
        rect(-131, -169, 262, 82, '#ffdea7', 29) +
        many(11, (k) => dot(k * 21 - 105, -95, 14, '#ffdea7')) +
        at(0, -128, dot(0, 0, 25, '#304c86') + snowflake)
      )
    if (i === 8)
      return at(
        0,
        -119,
        dot(-5, -82, 16, '#752044') +
          path('M-114 13C-197 -89 50 -120 125 -34Q174 8 106 45Z', '#b12458') +
          path('M-90 -34Q-40 -77 38 -49', 'none', '#da4072', 13) +
          path('M-109 23Q0 -9 112 37', 'none', '#751c45', 24) +
          at(-74, 10, holly, 0.92, -20),
        1,
        -9,
      )
    if (i === 9)
      return (
        path('M-123 -75Q-150 -176 -25 -197Q115 -213 125 -87Z', '#5b438a') +
        path('M-116 -137Q0 -176 116 -137', 'none', '#a491d9', 19) +
        path('M-121 -75Q0 -112 121 -75', 'none', '#312757', 38) +
        path('M-122 -85Q0 -122 122 -85', 'none', '#866cca', 42) +
        many(7, (k) => at(k * 36 - 108, -103 + 0.0015 * (k * 36 - 108) ** 2, snowflake, 0.68)) +
        many(2, (k) =>
          at(
            k ? 82 : -82,
            -197,
            dot(0, 0, 36, '#ffabc3') +
              many(10, (j) => dot(32 * Math.cos(j * 0.628), 32 * Math.sin(j * 0.628), 9, '#ffabc3')),
          ),
        )
      )
    if (i === 0)
      return (
        path('M-135 -19C-162 -203 146 -212 135 -15', 'none', '#662631', 27) +
        path('M-135 -10C-151 -205 149 -202 134 -10', 'none', '#ffb633', 17) +
        many(2, (k) =>
          at(
            k ? 129 : -129,
            -19,
            oval(0, 4, 30, 57, '#bc5e29') +
              oval(0, 0, 28, 52, '#ffb32e') +
              oval(0, -14, 21, 31, '#ffcf5e'),
          ),
        )
      )
    if (i === 2)
      return (
        path('M-114 -80Q-35 -264 106 -178Q160 -148 158 -65L114 -98 103 -65Z', '#e92e3b') +
        path('M105 -146L116 -95 69 -93Z', '#b21635') +
        oval(149, -60, 27, 29, white) +
        path('M-124 -68Q-2 -138 116 -83', 'none', '#e0bdad', 42) +
        path('M-126 -76Q-2 -146 116 -91', 'none', white, 44)
      )
    const accent = i === 1 ? '#70d7ae' : '#fff0c5'
    const color = i === 1 ? '#0c8679' : '#e89927'
    const shadow = i === 1 ? '#07515b' : '#b05b21'
    return at(
      0,
      -7,
      path('M-124 -90V-110A124 98 0 0 1 124 -110V-90Z', color) +
        dot(0, -213, 34, accent) +
        many(13, (j) => dot(30 * Math.cos(j * 0.483), -213 + 30 * Math.sin(j * 0.483), 9, accent)) +
        path('M-100 -161Q0 -126 100 -161', 'none', accent, 12) +
        many(9, (j) =>
          at(j * 25 - 100, -116 - 0.0015 * (j * 25 - 100) ** 2, path('M0 -12L8 0 0 12 -8 0Z', white)),
        ) +
        rect(-133, -101, 266, 53, shadow, 18) +
        rect(-133, -109, 266, 52, color, 18) +
        many(21, (j) => rect(-119 + j * 11.7, -102, 5, 37, i === 1 ? '#2cab97' : '#feba43', 3)),
    )
  }
  function behind(i) {
    if (i === 0)
      return (
        many(13, (j) => dot(115 * Math.cos(j * 0.53), -8 + 115 * Math.sin(j * 0.53), 42, '#922e20')) +
        many(13, (j) => dot(119 * Math.cos(j * 0.53), -14 + 119 * Math.sin(j * 0.53), 37, hair[i]))
      )
    if (i === 2)
      return path(
        'M-156 93Q-141 59 -145 -39C-146 -224 152 -218 146 -16Q140 72 160 87Q93 124 0 105Q-82 134 -156 93',
        hair[i],
      )
    return ''
  }
  function portrait(i, closed = false, gaze = null, down = false) {
    const r = 134
    const cheek = ['#ff886c', '#cb7052', '#ff9785', '#ef7859'][i]
    const eyes = many(2, (k) => {
      const dx = k ? 38 : -38
      return at(
        dx,
        -10,
        (closed
          ? path('M-26 0 Q0 18 26 0', 'none', ink, 7)
          : oval(0, 0, 33, 39, '#fffef3') +
            dot(
              (gaze ?? [8, -5, -9, -4][i]) + (k ? -4 : 4),
              down ? 21 : gaze === null ? [4, 0, -4, 2][i] : 0,
              10,
              ink,
            )) +
          (i === 1 ? oval(0, 0, 42, 43, 'none', ink, 7) : '') +
          (!closed && (i === 2 || i === 0)
            ? path(
                k ? 'M22 -27L34 -36 M28 -18L42 -23' : 'M-22 -27L-34 -36 M-28 -18L-42 -23',
                'none',
                ink,
                4,
              )
            : ''),
      )
    })
    return (
      dot(0, 0, r, skin[i]) +
      many(2, (k) => oval(k ? 90 : -90, 27, 27, 15, cheek)) +
      (i === 0
        ? many(7, (j) => dot(-117 + 39 * j, -84 + 20 * Math.cos(j * 0.94), 30, hair[i])) +
          many(6, (j) => dot((j < 3 ? -1 : 1) * (80 + 9 * (j % 3)), 22 + 8 * (j % 2), 3, '#c55632'))
        : '') +
      (i === 2
        ? path(
            'M-121 23Q-105 -56 -44 -70Q-22 -41 103 -42L125 29Q161 -166 -2 -143Q-150 -136 -121 23',
            hair[i],
          )
        : '') +
      eyes +
      (i === 1 ? path('M-133 -19L-81 -16 M81 -16L133 -19 M-4 -9H4', 'none', ink, 7) : '') +
      (i !== 1
        ? path(
            i === 3
              ? 'M-75 -40L-37 -51 M75 -40L37 -51'
              : 'M-67 -49Q-55 -63 -36 -58 M38 -59Q57 -65 70 -50',
            'none',
            hair[i],
            i === 3 ? 11 : 6,
          )
        : '') +
      (i === 3
        ? path('M0 27C-38 -2 -60 53 -95 28Q-72 68 0 48Q65 71 92 28Q64 49 42 26Q24 8 0 27', hair[i])
        : '') +
      oval(0, i === 3 ? 22 : 23, i === 3 ? 27 : 13, i === 3 ? 18 : 10, cheek)
    )
  }
  function coat(i) {
    const [color, accent, shadow, , style] = coats[i]
    let collar
    if (style === 'bow') {
      collar =
        path('M-107 116L-50 205L0 169L53 205L107 116Z', white) +
        many(2, (k) =>
          group(k ? 'scale(-1 1)' : '', path('M0 166Q-89 107 -75 166Q-86 221 0 166', accent)),
        ) +
        rect(-19, 145, 38, 42, shadow, 10) +
        dot(0, 209, 9, '#ffbf40')
    } else if (style === 'shearling') {
      collar =
        path('M-120 113Q0 247 120 113', 'none', white, 54) +
        many(13, (j) => dot(18 * j - 108, 184 - 0.0042 * (18 * j - 108) ** 2, 24, white)) +
        rect(-26, 205, 52, 12, '#efb352', 5)
    } else if (style === 'knit') {
      collar =
        rect(-132, 100, 264, 86, accent, 33) +
        path('M-109 150L-82 174L-55 150L-28 174L0 150L28 174L55 150L82 174L109 150', 'none', white, 10) +
        at(-80, 207, rect(-28, -39, 56, 92, accent, 6) + snowflake, 1, 12)
    } else {
      collar =
        at(
          66,
          201,
          rect(-23, -68, 46, 135, accent, 7) + many(3, (j) => rect(-23, j * 31 - 22, 46, 11, white)),
          1,
          -18,
        ) +
        oval(0, 117, 133, 48, accent) +
        path('M-97 130Q0 175 97 130', 'none', white, 9)
    }
    return (
      // The raised back of the collar stays behind the jaw on a deep lean.
      rect(-79, 44, 158, 113, shadow, 40) +
      rect(-78, 69, 156, 96, style === 'shearling' || style === 'bow' ? white : accent, 32) +
      // The entire silhouette can show between singers in the next row.
      many(2, (k) =>
        group(
          k ? 'scale(-1 1)' : '',
          path('M-104 345H-24V406Q-27 414 -39 414H-126Q-142 414 -139 400Q-136 381 -104 379Z', ink) +
            path('M-128 399Q-124 389 -102 389', 'none', '#785052', 6) +
            rect(-140, 406, 117, 10, '#191727', 5),
        ),
      ) +
      path(
        'M-151 315Q-160 100 0 94Q160 98 151 315V344Q151 376 119 376H-119Q-151 376 -151 344Z',
        shadow,
      ) +
      path('M-151 315Q-160 100 0 94Q160 98 151 315V334Q151 362 119 362H-119Q-151 362 -151 334Z', color) +
      many(2, (j) => at(j ? 120 : -120, 224, snowflake, 0.75)) +
      collar
    )
  }
  function songbook(i, withHands = true) {
    const cover = coats[i][3]
    return (
      at(
        0,
        209,
        many(2, (k) =>
          group(
            k ? 'scale(-1 1)' : '',
            path('M0 6Q-53 -25 -112 -25V82Q-54 80 0 110Z', white, ink, 3) +
              path('M0 12Q-53 -16 -120 -17V92Q-62 91 0 118Z', cover, ink, 3) +
              path('M-11 19Q-54 -1 -108 -6V81Q-51 82 -11 101Z', 'none', '#f7bb63', 3) +
              (k
                ? at(-62, 40, snowflake, 0.87, 9)
                : path('M-73 49V16L-41 23V55', 'none', white, 5) +
                  path('M-73 16L-41 23V33L-73 26Z', white) +
                  oval(-80, 50, 10, 8, white) +
                  oval(-48, 56, 10, 8, white)),
          ),
        ),
      ) + (withHands ? mittens(i) : '')
    )
  }
  function bookPose(pose) {
    const lift = Math.sin(Math.PI * pose.turn)
    const flip = Math.sin(Math.PI * pose.upsideDown)
    // Lift before rotating so even the longest diagonal clears the
    // frame on the lower seats. Keep the hands inside a 180-unit reach.
    return {
      y: 250 - 239 * pose.hide - 29 * pose.adjust - 13 * lift - 90 * pose.checkBook - 33 * flip,
      width: 1 + 0.21 * pose.hide,
      angle: (Math.PI - 0.13 * pose.checkBook) * pose.upsideDown,
      lift,
    }
  }
  // Slide both mittens around the perimeter as the singer rights the
  // book. The grip moves from the ends to the spine and back again.
  function bookGrip(angle, side) {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const radius = (cos ** 6 + sin ** 6) ** (-1 / 6)
    const x = side * 120 * cos * radius
    const y = -side * 56 * sin * radius + 20 * (1 - Math.abs(x) / 120) ** 2
    return { x: x * cos - y * sin, y: x * sin + y * cos }
  }
  function mittens(i) {
    const [color, , shadow] = coats[i]
    return many(2, (k) =>
      group(
        k ? 'scale(-1 1)' : '',
        oval(-122, 250, 25, 35, shadow) +
          oval(-121, 246, 24, 31, color) +
          oval(-100, 237, 12, 18, color),
      ),
    )
  }

  function sleigh() {
    const night = '#111c39'
    const deer =
      path(
        'M-25 -12L-15 -15L-8 -11Q4 -15 14 -11L22 -15 18 -7 11 -4Q9 2 -5 0L-12 -3 -16 -10 -24 -8Z',
        night,
      ) +
      path(
        'M-17 -12L-19 -21 -13 -17 -12 -24 M-17 -13L-9 -19 -6 -25 M-8 -18L-2 -19 M-9 -3L-14 2 -27 1 M-6 -3L-9 6 -18 11 M10 -5L19 3 29 6 M8 -4L10 6 20 14',
        'none',
        night,
        3,
      )
    return svg(
      path('M-69 -6Q-16 10 40 1M-17 -2Q29 15 61 -5', 'none', night, 1.7) +
        at(-64, -6, deer, 1, 6) +
        at(-11, -1, deer, 1, -6) +
        path('M33 -5Q40 2 53 1H77L98 -9Q93 14 82 14H50Q37 11 33 -5', night) +
        path('M32 13Q27 22 48 22H94M52 14V22 M81 14V22', 'none', night, 3) +
        oval(82, -5, 12, 14, night) +
        path('M81 -15L76 -24 88 -21Z', night) +
        dot(59, -16, 8, night) +
        oval(62, -5, 10, 13, night) +
        path('M51 -21L60 -30 73 -25 60 -20Z', night) +
        dot(73, -25, 2.5, night) +
        path('M58 -6L42 -12', 'none', night, 5) +
        dot(-89, -17, 2.8, '#ff5c48'),
      '-105 -42 210 84',
    )
  }

  return {
    dress,
    hatCount,
    hatPlacement,
    hatLift,
    hatMasks,
    coatCount: coats.length,
    scenery,
    positions,
    svg,
    portrait,
    headwear,
    coat,
    songbook,
    bookPose,
    bookGrip,
    mittens,
    sleigh,
    behind,
  }
})()
