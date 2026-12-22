const Stage = (() => {
  const portraits = [],
    closedPortraits = [],
    staringPortraits = [],
    lookingDown = [],
    covers = [],
    gloves = [],
    lookingLeft = [],
    lookingRight = [],
    snowCaps = [],
    coats = [],
    books = [],
    hats = [],
    cast = []
  let camera,
    closeups = true
  const editorScale = 1.53
  // Keep choreography in 1280 × 720 coordinates. Rasterize SVG layers
  // at twice their design size for the 1080p canvas and camera moves.
  const density = 2
  const toImage = async (markup) => {
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
    await img.decode()
    // Cache a bitmap so every captured frame only composites the layers.
    const bitmap = document.createElement('canvas')
    bitmap.width = img.width * density
    bitmap.height = img.height * density
    bitmap.getContext('2d').drawImage(img, 0, 0, bitmap.width, bitmap.height)
    return bitmap
  }
  let sky, village, garland, sleigh, showoff, reader, secondReader, seats
  async function load() {
    const scene = Art.scenery()
    ;[sky, village, garland, sleigh] = await Promise.all(
      [scene.sky, scene.village, scene.garland, Art.sleigh()].map(toImage),
    )
    const loadLayers = async (count, draw) =>
      Promise.all(Array.from({ length: count }, (_, i) => toImage(draw(i))))
    const illustrations = (closed, gaze = null, down = false) =>
      loadLayers(Art.positions.length, (i) =>
        Art.svg(Art.behind(i) + Art.portrait(i, closed, gaze, down), '-180 -270 360 440'),
      )
    portraits.push(...(await illustrations(false)))
    closedPortraits.push(...(await illustrations(true)))
    staringPortraits.push(...(await illustrations(false, 0)))
    lookingDown.push(...(await illustrations(false, 0, true)))
    lookingLeft.push(...(await illustrations(false, -17)))
    lookingRight.push(...(await illustrations(false, 17)))
    coats.push(...(await loadLayers(Art.coatCount, (i) => Art.svg(Art.coat(i), '-180 0 360 420'))))
    for (const coat of coats) {
      const c = coat.getContext('2d')
      c.save()
      c.globalCompositeOperation = 'source-atop'
      c.translate(coat.width / 2, 116 * density)
      c.scale(density, density * 0.48)
      const shade = c.createRadialGradient(0, 0, 12, 0, 0, 125)
      shade.addColorStop(0, '#25162e70')
      shade.addColorStop(1, '#25162e00')
      c.fillStyle = shade
      c.fillRect(-125, -125, 250, 250)
      c.restore()
    }
    books.push(...(await loadLayers(Art.coatCount, (i) => Art.svg(Art.songbook(i), '-180 0 360 380'))))
    covers.push(
      ...(await loadLayers(Art.coatCount, (i) => Art.svg(Art.songbook(i, false), '-124 180 248 152'))),
    )
    gloves.push(...(await loadLayers(Art.coatCount, (i) => Art.svg(Art.mittens(i), '-150 210 300 80'))))
    hats.push(...(await loadLayers(Art.hatCount, (i) => Art.svg(Art.headwear(i), '-180 -270 360 440'))))
    snowCaps.push(...hats.map(snowOnHat))
  }

  // Scan each illustrated silhouette once. Small drifts collect only on
  // upward-facing edges, including the tips of antlers and pom-poms.
  function snowOnHat(image, hat) {
    const { width, height } = image
    const pixels = image.getContext('2d').getImageData(0, 0, width, height).data
    const surface = []
    for (let x = 0; x < width; x += 6 * density) {
      let y = 0
      while (y < height && pixels[4 * (y * width + x) + 3] < 150) y++
      surface.push(y / density - 270)
    }
    const outline = surface.map((y, j) => ({ x: j * 6 - 180, y })).filter((p) => p.y < 170)
    const levels = Array.from({ length: 21 }, (_, level) => {
      const path = new Path2D()
      const points = []
      for (const [j, y] of surface.entries()) {
        if (y > -95 || Math.abs(y - surface[j - 1]) > 6 || Math.abs(y - surface[j + 1]) > 6) continue
        const phase = hat * 67 + j * 13
        const growth = Math.max(0, level / 20 - 0.25 * (1 + Math.sin(phase)))
        if (!growth) continue
        const x = j * 6 - 180,
          w = 4 + growth * 11,
          h = (7 + 4 * Math.cos(phase * 0.53)) * growth + 1
        points.push({ x, y: y - h * 0.4 })
        path.moveTo(x + w, y - h * 0.4)
        path.ellipse(x, y - h * 0.4, w, h, 0, 0, Math.PI * 2)
      }
      return { path, points }
    })
    return { outline, levels }
  }
  function positionHat(c, photo) {
    const { hat } = photo.outfit
    const fit = photo.auto && photo.fit.hat
    if (fit) {
      // Anchor the brim to the brows, including manual crop adjustments.
      // Only the width needs to follow the full volume of the hair.
      const { x, y, zoom } = photo
      const { brim, height } = Art.hatPlacement(hat, fit)
      c.translate(x + zoom * fit.x, y + zoom * fit.y)
      c.scale(zoom * fit.width, zoom * height)
      c.translate(0, -brim)
    }
  }
  const brimPaths = Art.hatMasks.map((path) => new Path2D(path))
  function tuckHair(c, photo) {
    if (photo.fit?.fullFrame) return
    const transform = c.getTransform()
    positionHat(c, photo)
    const brim = brimPaths[photo.outfit.hat]
    if (photo.auto && photo.fit.lenses) {
      // The brim tapers at the temples. Keep the sunglasses in the clip
      // even when a lens extends past the edge of a turned head.
      const clip = new Path2D()
      clip.addPath(brim, transform.inverse().multiply(c.getTransform()))
      c.setTransform(transform)
      for (const eye of photo.fit.lenses) {
        const x = photo.x + eye.x * photo.zoom
        const y = photo.y + eye.y * photo.zoom
        const rx = 68 * photo.zoom
        clip.moveTo(x + rx, y)
        clip.ellipse(x, y, rx, 46 * photo.zoom, 0, 0, Math.PI * 2)
      }
      c.clip(clip)
      return
    }
    c.clip(brim)
    c.setTransform(transform)
  }
  function drawHat(c, photo, snow = 0) {
    const { hat } = photo.outfit
    c.save()
    positionHat(c, photo)
    c.drawImage(hats[hat], -180, -270, 360, 440)
    const level = Math.round(snow * 20)
    if (level) {
      const cap = snowCaps[hat].levels[level].path
      c.translate(0, 2)
      c.fillStyle = '#cfeaff'
      c.fill(cap)
      c.translate(0, -2)
      c.fillStyle = '#fffefa'
      c.fill(cap)
    }
    c.restore()
  }

  function constrain(photo) {
    if (photo.auto) {
      photo.x = Math.max(-32, Math.min(32, photo.x))
      photo.y = Math.max(-35, Math.min(35, photo.y))
      photo.cut = Math.round(
        Math.max(1, Math.min(120, photo.y + photo.zoom * photo.fit.lip.y + photo.adjustment)),
      )
      return photo.zoom
    }
    const { image, zoom } = photo
    const factor = (268 * zoom) / Math.min(image.width, image.height)
    for (const [axis, size] of [
      ['x', image.width],
      ['y', image.height],
    ]) {
      const limit = Math.max(0, (size * factor - 268) / 2)
      photo[axis] = Math.max(-limit, Math.min(limit, photo[axis]))
    }
    return factor
  }
  function drawPhoto(c, photo) {
    const factor = constrain(photo)
    if (photo.auto) {
      const full = photo.fit.fullFrame
      c.drawImage(
        photo.fit.head,
        photo.x - 180 * factor,
        photo.y - (full ? 270 : 205) * factor,
        360 * factor,
        (full ? 440 : 360) * factor,
      )
      return
    }
    const { image } = photo
    const w = image.width * factor,
      h = image.height * factor
    c.save()
    c.beginPath()
    c.arc(0, 0, 134, 0, Math.PI * 2)
    c.clip()
    c.fillStyle = '#bddace'
    c.fillRect(-134, -134, 268, 268)
    c.drawImage(image, photo.x - w / 2, photo.y - h / 2, w, h)
    c.restore()
  }
  // Side hair follows the head tilt but stays in one piece across the lip seam.
  function drawHairAndEars(c, photo, gap = 0, tilt = 0, swing = 0) {
    if (!photo?.auto) return
    const { zoom, x, y } = photo
    const { hair, ears } = photo.fit
    if (ears)
      c.drawImage(
        ears.image,
        x - 180 * zoom,
        y + ears.top * zoom,
        360 * zoom,
        (ears.image.height / 2) * zoom,
      )
    if (!hair) return
    const { image, top } = hair
    c.save()
    // Keep the roots fixed at the ear. Only the ends need to reach down
    // past the moving jaw. Overlap the two draws to avoid a subpixel seam.
    const left = x - 180 * zoom
    const split = Math.min(image.height, Math.round((photo.fit.lip.y - top) * 2))
    const upper = Math.min(image.height, split + 4)
    c.drawImage(image, 0, 0, image.width, upper, left, y + top * zoom, 360 * zoom, (upper * zoom) / 2)
    const rest = image.height - split
    const length = Math.max(0, Math.min(1, (image.height / 2 + top - 30) / 145))
    c.translate(0, y + (top + split / 2) * zoom)
    c.transform(1, 0, length * (swing + tilt), 1 + gap / 200, 0, 0)
    if (rest > 0) c.drawImage(image, 0, split, image.width, rest, left, 0, 360 * zoom, (rest * zoom) / 2)
    c.restore()
  }
  function drawHead(c, photo) {
    if (photo.illustration !== undefined)
      c.drawImage(portraits[photo.illustration], -180, -270, 360, 440)
    else drawPhoto(c, photo)
  }
  function lipSpan(c, photo, resolution, cut = photo.cut) {
    const width = c.canvas.width
    // Scan the cut in both directions, stopping at the first clear run.
    // Transparent gaps separate the chin from loose hair or earrings.
    const y = (270 + cut) * resolution
    const pixels = c.getImageData(0, y - 1, width, 2).data
    const mid = Math.round((180 + photo.x + photo.zoom * photo.fit.lip.x) * resolution)
    function edge(step) {
      let last = mid
      for (let x = mid; x >= 0 && x < width && Math.abs(x - last) <= 2.5 * resolution; x += step) {
        if (Math.min(pixels[x * 4 + 3], pixels[(x + width) * 4 + 3]) > 128) last = x
      }
      return last / resolution - 180
    }
    const span = { y: cut, left: edge(-1), right: edge(1), center: mid / resolution - 180 }
    const { fit, x, zoom } = photo
    if (fit.oval) {
      const jaw = Portrait.mouthBounds(fit.oval, fit.lips, (cut - photo.y) / zoom, fit.lip.x)
      if (jaw) {
        span.left = Math.max(span.left, x + jaw.left * zoom)
        span.right = Math.min(span.right, x + jaw.right * zoom)
      }
    }
    return span
  }

  function mouthSpan(c, photo, resolution) {
    if (!photo.auto) return null
    const { cut, y, zoom, fit } = photo
    const span = lipSpan(c, photo, resolution)
    if (!fit.lips || Math.abs(y + zoom * fit.lip.y - cut) > 14) return span
    const top = Math.max(cut - 23 * zoom, Math.min(cut, y + zoom * (fit.lips.top - 1.5)))
    const bottom = Math.min(cut + 23 * zoom, Math.max(cut, y + zoom * (fit.lips.bottom + 1.5)))
    const upper = lipSpan(c, photo, resolution, top)
    const lower = lipSpan(c, photo, resolution, bottom)
    if (upper.right - upper.left > 35 && lower.right - lower.left > 35) {
      span.upper = upper
      span.lower = lower
      span.inner = {
        top: y + zoom * fit.lips.innerTop,
        bottom: y + zoom * fit.lips.innerBottom,
      }
    }
    return span
  }
  function renderHead(photo, resolution = 2, depth = 0, bare = false) {
    const canvas = document.createElement('canvas')
    canvas.width = 360 * resolution
    canvas.height = 440 * resolution
    const c = canvas.getContext('2d')
    c.setTransform(resolution, 0, 0, resolution, 180 * resolution, 270 * resolution)
    if (photo.auto && !bare) tuckHair(c, photo)
    drawHead(c, photo)
    // Bake the light into the portrait once per take. Source-atop keeps
    // the shadow off the surrounding sky and clear of the moving jaw.
    if (photo.auto && !photo.fit.fullFrame) {
      c.globalCompositeOperation = 'source-atop'
      if (depth) {
        c.fillStyle = depth > 0 ? '#789ee6' : '#ffb45c'
        c.globalAlpha = Math.abs(depth) * (depth > 0 ? 0.105 : 0.065)
        c.fillRect(-180, -270, 360, 440)
        c.globalAlpha = 1
      }
      if (!bare) {
        c.shadowColor = '#24112e65'
        c.shadowBlur = 10 * resolution
        c.shadowOffsetY = 9 * resolution
        drawHat(c, photo)
      }
    }
    return { canvas, span: bare ? null : mouthSpan(c, photo, resolution) }
  }
  function sync(photos, take) {
    const count = photos.length
    const castPlan = Seating.performance(photos, take)
    const { places } = castPlan
    ;({ camera, showoff, reader, secondReader } = castPlan)
    seats = framing(places)
    // Keep high-resolution heads for close-ups. Only singers whose hats
    // move need a second portrait without the brim shadow.
    const featured = places.filter((i) => {
      const p = castPlan.parts[i]
      return p.toss || p.flipAt || p.reaction?.adjacent || p.wander || p.recoil
    })
    const cached = new Map(cast.map((head) => [head.photo, head]))
    cast.length = count
    photos.forEach((photo, i) => {
      const resolution = count <= 32 || featured.includes(i) ? 2 : count <= 48 ? 1.5 : 1
      const previous = cached.get(photo)
      const part = castPlan.parts[i]
      const reuse =
        previous?.resolution === resolution &&
        previous.outfit.hat === photo.outfit.hat &&
        previous.part.depth === part.depth
      const head = reuse ? previous : renderHead(photo, resolution, part.depth)
      cast[i] = {
        ...head,
        photo,
        outfit: photo.outfit,
        cut: photo.cut,
        resolution,
        bare: part.toss && photo.auto ? renderHead(photo, resolution, part.depth, true).canvas : null,
        part,
      }
    })
  }
  function editor(c, i, photo, test = false) {
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, 720, 720)
    c.setTransform(editorScale, 0, 0, editorScale, 360, 470)
    if (test) {
      puppet(c, i, 0.82, { ...renderHead(photo), cut: photo.cut, photo })
      return
    }
    constrain(photo)
    c.save()
    tuckHair(c, photo)
    drawHairAndEars(c, photo)
    drawHead(c, photo)
    c.restore()
    if (!photo.fit?.fullFrame) drawHat(c, photo)
    c.save()
    c.setLineDash([7, 5])
    c.beginPath()
    c.moveTo(-152, photo.cut)
    c.lineTo(152, photo.cut)
    c.strokeStyle = '#062721'
    c.lineWidth = 5
    c.stroke()
    c.strokeStyle = '#ffde67'
    c.lineWidth = 3
    c.stroke()
    c.restore()
  }
  function animateEyes(c, photo, glance, down, closure = 1) {
    if (!photo.auto || !photo.fit.eyes?.length) return
    c.save()
    c.translate(photo.x, photo.y)
    c.scale(photo.zoom, photo.zoom)
    for (const { x, y, width, height, tilt, lid } of photo.fit.eyes) {
      const w = width * 0.57,
        h = height * 0.62 + 1
      c.save()
      c.translate(x, y)
      c.rotate(tilt)
      if (glance || down) {
        // The clipping window follows the eyelids. The original eye is
        // already tilted, so translate the image without rotating it again.
        c.beginPath()
        c.ellipse(0, 0, w * 0.92, h * 0.91, 0, 0, Math.PI * 2)
        c.clip()
        c.translate(0.29 * w * glance, 0.28 * h * down)
        c.rotate(-tilt)
        c.drawImage(photo.fit.head, -180 - x, -205 - y, 360, 360)
      } else {
        const half = lid.width / 4,
          rise = lid.height / 4
        // The upper lid travels farther than the lower lid. Anchor both
        // corners so the lash follows the edge throughout the blink.
        const corner = w * 0.91
        const upper = h * (2.56 * closure - 1.8)
        const lower = h * (1.8 - 1.04 * closure)
        c.save()
        if (closure < 1) {
          c.beginPath()
          c.rect(-half, -rise, 2 * half, 2 * rise)
          c.moveTo(-corner, 0)
          c.quadraticCurveTo(0, upper, corner, 0)
          c.quadraticCurveTo(0, lower, -corner, 0)
          c.clip('evenodd')
        }
        c.drawImage(lid, -half, -rise, half * 2, rise * 2)
        c.restore()
        c.beginPath()
        c.moveTo(-corner, 0)
        c.quadraticCurveTo(0, upper, corner, 0)
        c.strokeStyle = '#301824d0'
        c.lineWidth = Math.min(2.2, h * 0.32) * closure
        c.lineCap = 'round'
        c.stroke()
      }
      c.restore()
    }
    c.restore()
  }
  // A single flake crosses the brim, settles on the nose, then melts.
  // It travels in the upper face's coordinates, even on an open syllable.
  function noseFlake(c, photo, t) {
    const nose = photo.fit?.nose
    const x = nose ? photo.x + photo.zoom * nose.x : 0
    const y = nose ? photo.y + photo.zoom * nose.y : 23
    const fall = Math.max(0, 1 - t / 0.58)
    const melt = Math.max(0, (t - 1.04) / 0.68)
    const size = 1 - melt ** 2
    c.save()
    c.translate(x + 38 * Math.sin(fall * 4), y - 314 * fall + 6 * melt)
    c.globalAlpha = Math.min(1, t * 8, size * 2)
    c.scale(size, size * (1 - 0.6 * melt))
    c.rotate(fall * 2.2)
    c.fillStyle = '#82b6db'
    c.beginPath()
    c.arc(0, 2, 7, 0, 2 * Math.PI)
    c.fill()
    c.fillStyle = '#fff'
    for (let j = 0; j < 3; j++) {
      c.fillRect(-10, -2.3, 20, 4.6)
      c.rotate(Math.PI / 3)
    }
    c.restore()
  }
  function puppet(c, i, opening, head = cast[i], pose = {}) {
    const { canvas, cut, span, photo } = head
    const illustrated = photo?.illustration !== undefined
    let img = pose.hatOff && head.bare ? head.bare : canvas
    if (illustrated && pose.blink) img = closedPortraits[photo.illustration]
    else if (illustrated && Math.abs(pose.glance) > 0.35)
      img = (pose.glance < 0 ? lookingLeft : lookingRight)[photo.illustration]
    else if (illustrated && pose.checkBook > 0.35) img = lookingDown[photo.illustration]
    else if (illustrated && pose.staring) img = staringPortraits[photo.illustration]
    function accessories() {
      if (pose.blink || pose.glance || pose.checkBook)
        animateEyes(c, photo, pose.glance, pose.checkBook, pose.closure)
      if (!photo.fit?.fullFrame && !pose.hatOff) drawHat(c, photo, pose.snow)
      if (pose.flake >= 0) noseFlake(c, photo, pose.flake)
    }
    const width = Math.sqrt(134 ** 2 - cut ** 2)
    const { left, right, center } = span || { left: -width, right: width, center: 0 }
    const frame = Portrait.mouthFrame(cut, span, opening)
    const { top, bottom, gap, amount } = frame
    const lift = gap - (bottom - top)
    const tilt = jawTilt(i, opening)
    function upperHead() {
      c.translate(0, bottom - gap)
      c.rotate(tilt)
      c.translate(0, -top)
    }
    c.save()
    c.translate(0, lift * 0.2)
    if (photo.auto && (photo.fit.hair || photo.fit.ears)) {
      c.save()
      upperHead()
      if (!pose.hatOff) tuckHair(c, photo)
      drawHairAndEars(c, photo, lift, tilt, pose.hairSwing)
      c.restore()
    }
    if (gap > 0) {
      c.save()
      c.beginPath()
      const edge = (from, to) => from + ((to ?? from) - from) * amount
      const l1 = edge(left, span?.upper?.left)
      const r1 = edge(right, span?.upper?.right)
      const l2 = edge(left, span?.lower?.left)
      const r2 = edge(right, span?.lower?.right)
      c.moveTo(l2, bottom + 1)
      c.lineTo(l1 * Math.cos(tilt), bottom - gap + Math.sin(tilt) * l1 - 1)
      c.lineTo(r1 * Math.cos(tilt), bottom - gap + Math.sin(tilt) * r1 - 1)
      c.lineTo(r2, bottom + 1)
      c.closePath()
      c.clip()
      c.fillStyle = '#301524'
      c.fillRect(-180, bottom - gap * 2 - 2, 360, gap * 2 + 4)
      c.globalAlpha *= Portrait.mouthDetailOpacity(span, frame)
      c.fillStyle = '#f6626d'
      c.beginPath()
      c.ellipse(
        Math.max(left + 25, Math.min(right - 25, center + ((i % 4) - 1.5) * 8)),
        bottom + 3,
        43,
        Math.min(17, 3 + gap * 0.39),
        0,
        0,
        2 * Math.PI,
      )
      c.fill()
      c.translate(0, bottom - gap)
      c.rotate(tilt)
      c.fillStyle = '#fffbea'
      for (let k = 0; k < 2; k++) {
        const x = Math.max(left + 3, Math.min(right - 42, center + (i % 2 ? 1 : -1) * 28)) + 21 * k
        c.fillRect(x, -3, 18, k === i % 2 ? 13 : 10)
      }
      c.restore()
    }
    // Clip the entire moving crown, including loose hair, against the
    // inside of the brim. The uncropped crown returns on the release frame.
    c.save()
    upperHead()
    c.save()
    if (!photo.auto && !pose.hatOff) tuckHair(c, photo)

    if (gap > 0) {
      const split = ((270 + top) / 440) * img.height
      c.drawImage(img, 0, 0, img.width, split, -180, -270, 360, 270 + top)
    } else {
      c.drawImage(img, -180, -270, 360, 440)
    }
    c.restore()
    accessories()
    c.restore()
    if (gap > 0) {
      const split = ((270 + bottom) / 440) * img.height
      c.drawImage(img, 0, split, img.width, img.height - split, -180, bottom, 360, 170 - bottom)
    }
    if (illustrated && gap < 2) {
      c.fillStyle = '#451f2a'
      c.fillRect(-width, cut - 1, 2 * width, 3)
    }
    c.restore()
  }
  function avatar(canvas, i) {
    const c = canvas.getContext('2d')
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.save()
    const scale = canvas.width / 357
    c.translate(canvas.width / 2, canvas.height * 0.6)
    c.scale(scale, scale)
    c.drawImage(coats[cast[i].outfit.coat], -180, 0, 360, 420)
    puppet(c, i, 0.32)
    c.drawImage(books[cast[i].outfit.coat], -180, 0, 360, 380)
    c.restore()
  }
  function scenery(c, time, shot, intro) {
    const travel = closeups && cast.length > 4 ? Math.max(0, Math.min(time, Music.duration)) : 0
    const pan = 0.5 + 0.47 * Math.sin(travel * 0.34 - 0.86)
    const push = 0.035 + Math.min(0.19, 0.14 * (shot.zoom - 1))
    function layer(image, margin, depth, shift) {
      const scale = 1 + margin + push * depth
      // Sky extends above the usual frame. Nearby rooftops move faster
      // than the distant mountains as the camera tilts down.
      const height = image.height / density
      const top = -370 * (scale - 1) - (height - 720) * scale + shift * intro.tilt
      c.save()
      c.translate(-1280 * (scale - 1) * pan, top)
      c.scale(scale, scale)
      c.drawImage(image, 0, 0, 1280, height)
      if (image === sky && time < -4 && time > -8.4) {
        // Cross the moon as the title fades, staying in the sky's coordinates.
        const t = time + 6.18
        const x = 934 - t * 212
        const y = 382 - 22 * t - 23 * t * t
        c.globalAlpha = Math.min(1, (time + 8.4) * 3, (-4 - time) * 1.5)
        c.translate(x, y)
        c.rotate(Math.atan((22 + 46 * t) / 212))
        c.drawImage(sleigh, -105, -42, 210, 84)
        c.fillStyle = '#ffe393'
        for (let k = 0; k < 15; k++) {
          const age = (k / 15 + (t + 3) * 1.7) % 1
          c.globalAlpha = (1 - age) * Math.min(1, (-4 - time) * 1.5)
          c.beginPath()
          c.arc(
            90 + age * 110,
            19 + (6 + age * 13) * Math.sin(k * 31) + age * age * 15,
            2.1 - age,
            0,
            Math.PI * 2,
          )
          c.fill()
        }
      }
      c.restore()
    }
    layer(sky, 0.04, 0.5, 176)
    layer(village, 0.13, 1, 215)
    // The lights stay on, slowly brightening and dimming independently of the score.
    c.save()
    c.globalAlpha = (0.91 + 0.075 * Math.sin((2 * Math.PI * time) / 7)) * intro.reveal
    c.drawImage(garland, 0, 0, 1280, 720)
    c.restore()
  }

  function snowfall(c, time) {
    c.save()
    c.fillStyle = '#fff'
    for (let k = 0; k < 112; k++) {
      const r = 1.4 + ((k * 19) % 13) * 0.26
      const x = (k * 713 + Math.sin(time * 0.88 + k) * 17 + 20) % 1280
      const y = ((738 + k * k * 41 + k * 51 + time * (28 + 10 * r)) % 738) - 9
      c.globalAlpha = 0.38 + (k % 6) * 0.1
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }

  // Fade one composited layer so the shadows, outline and gold details
  // disappear at exactly the same rate as the lettering.
  const titleLayer = document.createElement('canvas')
  titleLayer.width = 1280 * density
  titleLayer.height = 320 * density
  let cachedTitle
  function openingTitle(c, text, opacity) {
    if (text !== cachedTitle) {
      const layer = titleLayer.getContext('2d')
      layer.setTransform(density, 0, 0, density, 0, 0)
      layer.clearRect(0, 0, 1280, 320)
      drawTitle(layer, text)
      cachedTitle = text
    }
    c.save()
    c.globalAlpha = opacity
    c.drawImage(titleLayer, 0, 0, 1280, 320)
    c.restore()
  }

  function drawTitle(c, text) {
    c.save()
    c.textAlign = 'center'
    const maxSize = 100
    c.font = 'bold italic ' + maxSize + 'px Georgia, serif'
    const size = Math.min(maxSize, (maxSize * 1000) / c.measureText(text).width)
    c.font = 'bold italic ' + size + 'px Georgia, serif'
    const half = c.measureText(text).width / 2
    c.translate(640, 198)
    c.shadowColor = '#071532'
    c.shadowBlur = 12 * density
    c.shadowOffsetY = 4 * density
    c.strokeStyle = '#142b52'
    c.lineJoin = 'round'
    c.lineWidth = 3
    c.strokeText(text, 0, size * 0.32)
    c.fillStyle = '#fff5d4'
    c.fillText(text, 0, size * 0.32)
    c.fillStyle = '#ffce67'
    c.shadowBlur = 0
    c.shadowOffsetY = 0
    const y = size * 0.58 + 26
    c.beginPath()
    c.moveTo(0, y - 8)
    c.lineTo(6, y)
    c.lineTo(0, y + 8)
    c.lineTo(-6, y)
    c.fill()
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(16 * side, y - 1.4)
      c.lineTo(Math.min(180, half) * side, y)
      c.lineTo(16 * side, y + 1.4)
      c.fill()
    }
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      c.translate(half + 46, 0)
      c.beginPath()
      c.moveTo(0, -19)
      c.quadraticCurveTo(2, -3, 16, 0)
      c.quadraticCurveTo(2, 3, 0, 19)
      c.quadraticCurveTo(-2, 3, -16, 0)
      c.quadraticCurveTo(-2, -3, 0, -19)
      c.fill()
      c.restore()
    }
    c.restore()
  }

  function framing(places) {
    if (places.length === 4)
      return Art.positions.map(([x, y, angle], position) => ({
        index: places[position],
        x,
        y,
        angle,
        scale: 1,
        row: 0,
      }))
    return camera.seats
  }

  const soleY = 416
  // One continuous snowbank follows the group, leaving the village
  // visible at both sides. The front row already stands below the crop.
  function snowbank(c, seats) {
    if (!seats.at(-1).row) return
    const back = seats.filter((seat) => seat.row === 0)
    const left = back[0].x - 128 * back[0].scale
    const right = back.at(-1).x + 128 * back.at(-1).scale
    const top = Math.min(...back.map(({ y, scale }) => y + 352 * scale))
    const slope = Math.min(220, (720 - top) * 0.68)
    const snow = c.createLinearGradient(0, top, 0, 720)
    snow.addColorStop(0, '#c1dff1')
    snow.addColorStop(1, '#f0faff')
    c.fillStyle = snow
    c.beginPath()
    c.moveTo(left - slope, 720)
    c.bezierCurveTo(left - 32, 632, left - 62, top + 18, left, top)
    c.bezierCurveTo(460, top - 30, 780, top + 10, right, top - 4)
    c.bezierCurveTo(right + 55, top, right + 48, 633, right + slope, 720)
    c.fill()
  }

  // Cache the powder covering each pair of boots between rows.
  const drift = document.createElement('canvas')
  drift.width = 410
  drift.height = 130
  const powder = drift.getContext('2d')
  const snow = powder.createLinearGradient(0, 22, 0, 129)
  snow.addColorStop(0, '#f7fcff')
  snow.addColorStop(0.75, '#dfedf9')
  snow.addColorStop(1, '#dfedf900')
  powder.fillStyle = snow
  powder.moveTo(0, 130)
  powder.quadraticCurveTo(5, 0, 150, 32)
  powder.bezierCurveTo(269, 50, 412, -29, 410, 130)
  powder.fill()

  // Warm air drifts up and spreads out. Paint a soft sprite once for all singers.
  const vapor = document.createElement('canvas')
  vapor.width = vapor.height = 160
  const mist = vapor.getContext('2d')
  const softness = mist.createRadialGradient(80, 80, 0, 80, 80, 80)
  softness.addColorStop(0, '#fff')
  softness.addColorStop(0.52, '#f2fbffa8')
  softness.addColorStop(1, '#eefaff00')
  mist.fillStyle = softness
  mist.fillRect(0, 0, 160, 160)

  function exhale(c, head, t) {
    c.save()
    c.translate(head.span?.center ?? 0, head.cut)
    c.scale(head.part.personality % 2 ? -1 : 1, 1)
    for (let k = 0; k < 4; k++) {
      const age = t - k * 0.065
      if (age < 0) break
      const radius = 13 + age * 54
      const x = age * 121 + Math.sin(k * 2.2) * radius * 0.38
      const y = -age * age * 83 + Math.cos(k * 4.5) * radius * 0.34
      c.globalAlpha = 0.36 * Math.sin(t * Math.PI) ** 0.75
      c.drawImage(vapor, x - radius, y - radius * 0.69, 2 * radius, 1.38 * radius)
    }
    c.restore()
  }

  function turnPage(c, t) {
    // The fold is fixed at the spine. The loose corner rises first and
    // curls over to the left, exposing the reverse halfway through.
    const lift = Math.sin(Math.PI * t)
    const tip = 108
    const curl = 34 * lift
    c.save()
    c.translate(0, -41)
    // Project the whole sheet together so its edges cannot cross as
    // the page passes through the edge-on position.
    c.scale(Math.cos(Math.PI * t), 1)
    c.beginPath()
    c.moveTo(0, 5)
    c.quadraticCurveTo(tip * 0.5 - curl, -25 - 44 * lift, tip, -23 - 60 * lift)
    c.quadraticCurveTo(tip + curl, 4 - 52 * lift, tip * 0.86, 57 - 25 * lift)
    c.quadraticCurveTo(tip * 0.4, 59, 0, 82)
    c.closePath()
    const paper = c.createLinearGradient(0, -70, 0, 78)
    paper.addColorStop(0, '#fffef0')
    paper.addColorStop(1, '#e0c99b')
    c.fillStyle = paper
    c.strokeStyle = '#8d694f'
    c.lineWidth = 1.7
    c.fill()
    c.stroke()
    c.clip()
    c.strokeStyle = '#634c40'
    c.lineWidth = 1.5
    for (let line = 0; line < 5; line++) {
      const y = 11 + line * 6
      c.beginPath()
      c.moveTo(0, y)
      c.quadraticCurveTo(tip * 0.5 - curl * 0.7, y - 15 - 40 * lift, tip + curl, y - 24 - 57 * lift)
      c.stroke()
    }
    c.restore()
  }

  function jawTilt(i, opening) {
    return [0.065, -0.095, 0.08, -0.07][i % 4] * opening
  }
  function movement(seat, time, bar, poster) {
    const { index: i } = seat
    const role = i % 4
    const { part } = cast[i]
    const { personality } = part
    const pose = Seating.motion(
      i,
      time,
      bar,
      showoff,
      bar < 28 ? reader : secondReader,
      part,
      time - Music.duration,
    )
    const swing = Math.PI * bar
    const phase = swing + personality * 1.9
    const lastSway = pose.encore * 2.65 * Math.sin((time - 42) * 6.8)
    const lean = poster ? 0 : Math.sin(phase) * pose.sway + lastSway
    pose.hairSwing = poster
      ? 0
      : 0.028 * pose.sway * Math.cos(phase - 0.55) +
        0.016 * lean +
        0.17 * pose.fling -
        0.08 * pose.windup
    const bounce = poster ? 0 : Math.sin(swing * 2 + personality * 0.43) * pose.sway
    const opening = poster
      ? [0.46, 0.88, 0.34, 0.65][role]
      : Math.min(2.35, Music.mouth(role, time) * pose.emphasis)
    const dx = lean * 9 + 23 * pose.wander + 12 * pose.recoil
    const dy = bounce * 6 - opening * 3
    return { pose, dx, dy, lean, opening }
  }

  function positionHead(c, { index: i, angle }, { pose, lean, opening }, poster) {
    const { personality } = cast[i].part
    c.translate(
      38 * pose.fling - 18 * pose.windup + 12 * pose.glance + 48 * pose.wander + 32 * pose.recoil,
      60 * pose.hide + 78 * pose.fling - 25 * pose.windup + 10 * pose.settle + 14 * pose.landing,
    )
    const tilt = poster
      ? angle
      : angle * pose.entrance +
        pose.glance * 7 -
        11 * pose.checkBook +
        14 * pose.wander +
        11 * pose.recoil +
        (personality % 2 ? 3 : -3) * pose.settle
    c.rotate(
      ((tilt + lean * 5 + (i % 2 ? 1 : -1) * opening * 3 + 32 * pose.fling - 16 * pose.windup) *
        Math.PI) /
        180,
    )
  }

  // Locate the hat pivot in singer coordinates, including the jaw tilt.
  // Sample both endpoints from the score so seeking also lands on the brim.
  function hatAnchor(c, seat, bar) {
    const { index: i } = seat
    const state = movement(seat, Music.timeAt(bar), bar, false)
    const { dx, dy, opening } = state
    const { top, bottom, gap } = Portrait.mouthFrame(cast[i].cut, cast[i].span, opening)
    c.save()
    c.setTransform(1, 0, 0, 1, dx, dy)
    positionHead(c, seat, state, false)
    c.translate(0, top - 0.8 * (gap - (bottom - top)))
    c.rotate(jawTilt(i, opening))
    c.translate(0, -top - 152)
    const { a, b, e, f } = c.getTransform()
    c.translate(0, 152)
    positionHat(c, cast[i].photo)
    const surface = c.getTransform()
    c.restore()
    return { x: e, y: f, angle: Math.atan2(b, a), snow: state.pose.snow, surface }
  }

  function flyingHat(c, seat, time, dx, dy, toss) {
    const age = time - Music.timeAt(toss.at)
    if (age < 0 || age >= 1.16) return
    const { photo } = cast[seat.index]
    const start = hatAnchor(c, seat, toss.at)
    const cap = snowCaps[photo.outfit.hat]
    c.save()
    c.translate(-dx, -dy)
    if (time < Music.timeAt(toss.land)) {
      const end = hatAnchor(c, seat, toss.land)
      const t = age / (Music.timeAt(toss.land) - Music.timeAt(toss.at))
      const arc = 4 * t * (1 - t)
      const { f, d } = c.getTransform()
      const outline = cap.outline.map((point) => start.surface.transformPoint(point))
      const lift = Art.hatLift(outline, start, end, toss.strength, f / d)
      const mix = (a, b) => a + (b - a) * t
      c.save()
      c.translate(mix(start.x, end.x), mix(start.y, end.y) - lift * arc)
      c.rotate(mix(start.angle, end.angle) + 0.24 * toss.strength * arc)
      c.translate(0, 152)
      drawHat(c, photo, start.snow * Math.max(0, 1 - 5 * t))
      c.restore()
    }

    // Start each clump on the fitted hat's snowy outline. Once released,
    // the particles move in stage space, independent of the singer's sway.
    const { points } = cap.levels[Math.round(start.snow * 20)]
    const count = Math.min(points.length, Math.round(25 * toss.strength))
    c.fillStyle = '#fcffff'
    c.globalAlpha = Math.min(1, (1.16 - age) * 1.5)
    c.beginPath()
    for (let j = 0; j < count; j++) {
      const point = points[Math.floor(((j + 0.5) * points.length) / count)]
      const origin = start.surface.transformPoint(point)
      const speed = (0.4 + 0.6 * ((j * 0.618) % 1)) * Math.sqrt(toss.strength)
      const x = origin.x + age * (point.x + 180 * Math.sin(j * 17))
      const y = origin.y - 465 * speed * age + 720 * age * age
      const r = (3 + (j % 6)) * Math.min(1, age * 19)
      c.moveTo(x + r, y)
      c.arc(x, y, r, 0, Math.PI * 2)
    }
    c.fill()
    c.restore()
  }

  function singer(c, seat, time, bar, poster) {
    const { index: i, x, y, scale } = seat
    const current = movement(seat, time, bar, poster)
    const { pose, dx, dy, opening } = current
    const { coat } = cast[i].outfit
    c.save()
    c.translate(x + dx * scale, y + dy * scale)
    c.scale(scale, scale)
    // Let the shoulders follow the head and taper the motion to zero at the soles.
    const standing = y + soleY * scale < 720
    c.save()
    if (standing || pose.wander || pose.recoil) c.transform(1, 0, -dx / soleY, 1 - dy / soleY, 0, 0)
    c.drawImage(coats[coat], -180, 0, 360, 420)
    c.restore()
    const { y: bookY, width, angle, lift } = Art.bookPose(pose)
    const follow = standing ? bookY / soleY : 0
    const bookCenter = bookY - dy * follow
    c.save()
    if (pose.hide) {
      // The chin ducks into the collar as the book rises. Keep the cut
      // inside the cover so a singing mouth can't peek out underneath.
      c.beginPath()
      c.rect(-360, -600, 720, 600 + bookCenter + 34)
      c.clip()
    }
    positionHead(c, seat, current, poster)
    if (poster) pose.blink = false
    puppet(c, i, opening, cast[i], pose)
    if (pose.breath) exhale(c, cast[i], pose.breath)
    c.restore()
    if (pose.toss) flyingHat(c, seat, time, dx, dy, pose.toss)
    c.translate(-dx * follow, bookCenter)
    c.rotate(pose.adjust * (0.1 + 0.06 * Math.sin(time * 21)) - lift * 0.065)
    if (pose.turn) turnPage(c, pose.turn)
    if (pose.upsideDown || pose.hide) {
      // Opening the book towards the camera reveals more of its height.
      // The mittens stay the same size as they follow each outside edge.
      c.save()
      c.rotate(angle)
      c.scale(width, 1 + 0.82 * pose.hide)
      c.drawImage(covers[coat], -124, -70, 248, 152)
      c.restore()
      const pair = gloves[coat]
      for (const side of [-1, 1]) {
        const { x, y } = Art.bookGrip(angle, side)
        const left = side < 0
        c.drawImage(
          pair,
          left ? 0 : pair.width / 2,
          0,
          pair.width / 2,
          pair.height,
          x * width - (left ? 30 : 120),
          y - 40 + 14 * pose.hide,
          150,
          80,
        )
      }
    } else c.drawImage(books[coat], -180, -250, 360, 380)
    c.restore()
  }

  function paint(c, time, poster = false, title = '') {
    c.setTransform(c.canvas.width / 1280, 0, 0, c.canvas.height / 720, 0, 0)
    const bar = Music.measure(time)
    const shot = closeups && !poster ? camera.at(bar) : { zoom: 1, offset: 0, vertical: 0 }
    const intro = Seating.opening(1 + (time + Seating.holdDuration) / Music.introDuration, closeups)
    scenery(c, time, shot, intro)
    if (!intro.reveal) {
      snowfall(c, time)
      if (intro.opacity) openingTitle(c, title, intro.opacity)
      return
    }
    c.save()
    const pivot = cast.length === 4 ? 380 : 360
    c.translate(
      640 + shot.offset,
      720 + (shot.zoom - 1) * (720 - pivot) + 720 * (1 - intro.reveal) + shot.vertical,
    )
    c.scale(shot.zoom, shot.zoom)
    c.translate(-640, -720)
    snowbank(c, seats)
    for (const seat of seats) {
      if (shot.zoom > 1) {
        const dx = (seat.x - 640) * shot.zoom + shot.offset
        const dy = (seat.y - 360) * shot.zoom + shot.vertical
        const size = seat.scale * shot.zoom
        if (Math.abs(dx) > 640 + 360 * size || Math.abs(dy) > 360 + 490 * size) continue
      }
      singer(c, seat, time, bar, poster)
      if (seat.row < seats.at(-1).row) {
        const { x, y, scale } = seat
        c.drawImage(drift, x - 205 * scale, y + 320 * scale, 410 * scale, 130 * scale)
      }
    }
    c.restore()
    snowfall(c, time)
  }
  return {
    load,
    sync,
    setCloseups(value) {
      closeups = value
    },
    editor,
    avatar,
    paint,
    editorWidth: 720 / editorScale,
  }
})()
