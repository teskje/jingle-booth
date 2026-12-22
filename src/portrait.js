// Keep large model assets off the playback path. No image data leaves the page.
const Portrait = (() => {
  let detector, segmenter, runtime, detectorReady, segmenterReady
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
  const size = 720
  const center = { x: 360, y: 410 }

  function loadScript(path) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = path
      script.onload = resolve
      script.onerror = () => reject(Error('Could not load ' + path))
      document.head.append(script)
    })
  }
  function decode(encoded) {
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(encoded)
    const binary = atob(encoded)
    const result = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i)
    return result
  }
  async function inflate(key) {
    const encoded = PortraitVision[key]
    const bytes = decode(encoded)
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  async function initDetector() {
    if (!globalThis.PortraitVision) await loadScript('vendor/vision.js')
    if (!runtime) {
      const wasm = await inflate('wasm')
      runtime = {
        wasmLoaderPath: URL.createObjectURL(
          new Blob([PortraitVision.loader], { type: 'text/javascript' }),
        ),
        wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
      }
      delete PortraitVision.wasm
    }
    detector = await PortraitVision.FaceLandmarker.createFromOptions(runtime, {
      baseOptions: { modelAssetBuffer: await inflate('landmarks') },
      numFaces: 5,
      runningMode: 'IMAGE',
    })
    delete PortraitVision.landmarks
  }
  async function initSegmenter() {
    if (!PortraitVision.selfie) await loadScript('vendor/selfie.js')
    segmenter = await PortraitVision.ImageSegmenter.createFromOptions(runtime, {
      baseOptions: { modelAssetBuffer: await inflate('selfie') },
      outputConfidenceMasks: true,
      outputCategoryMask: false,
      runningMode: 'IMAGE',
    })
    delete PortraitVision.selfie
  }
  function canvas(n) {
    const el = document.createElement('canvas')
    el.width = el.height = n
    return el
  }
  // Work in pixels before measuring tilt so a tall portrait won't skew the angle.
  // Landmarks 33/263 are the outer eyes, 10/152 the forehead and chin, and
  // 234/454 the sides of the face. Points 13/14 sit on the inner lip edges.
  function geometry(points, w, h) {
    const pixels = points.map((p) => ({ x: p.x * w, y: p.y * h }))
    const left = pixels[33],
      right = pixels[263]
    const angle = Math.atan2(right.y - left.y, right.x - left.x)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const upright = pixels.map((p) => ({ x: p.x * cos + p.y * sin, y: p.y * cos - p.x * sin }))
    const height = upright[152].y - upright[10].y
    const width = upright[454].x - upright[234].x
    if (height < 36 || width < 26 || width / height > 1.35) return null
    const scale = Math.min(238 / height, 228 / width)
    // In profile the ears overlap and their midpoint falls far behind the mouth.
    // Recenter a narrow face slightly toward the visible lip, within a fixed limit.
    const mid = (upright[234].x + upright[454].x) / 2
    const offset = ((upright[13].x + upright[14].x) / 2 - mid) * scale
    const profile = width / height < 0.62
    const x = mid + (profile ? clamp(offset * 0.18, -22, 22) / scale : 0)
    const y = upright[152].y - 127 / scale
    const local = upright.map((p) => ({ x: (p.x - x) * scale, y: (p.y - y) * scale }))
    const lip = { x: (local[13].x + local[14].x) / 2, y: (local[13].y + local[14].y) / 2 }
    if (lip.y < 10 || lip.y > 105 || Math.abs(lip.x) > (profile ? 105 : 78)) return null
    // A playful casting cue, in leveled, face-relative units. Open mouths and
    // raised corners get the high parts. Never use names or image metadata.
    const corners = (local[61].y + local[291].y) / 2
    const expression = (lip.y - corners + Math.max(0, local[14].y - local[13].y)) / 238
    // Keep the eyelids in the same upright coordinates as the lip seam.
    const eyes = [
      [33, 133, 159, 145],
      [362, 263, 386, 374],
    ]
      .map(([a, b, top, bottom]) => ({
        x: (local[a].x + local[b].x) / 2,
        y: (local[top].y + local[bottom].y) / 2,
        width: local[b].x - local[a].x,
        height: local[bottom].y - local[top].y,
        tilt: Math.atan2(local[b].y - local[a].y, local[b].x - local[a].x),
      }))
      .filter((eye) => eye.width > 12 && eye.height > 2 && eye.height < eye.width)
    return { area: width * height, angle, scale, x, y, local, lip, expression, eyes }
  }

  // The face contour protects eyes, lips, glasses and facial hair from holes
  // in the semantic mask. It also provides a cutout if segmentation fails.
  function contour(local) {
    const oval = canvas(size)
    const c = oval.getContext('2d')
    c.setTransform(2, 0, 0, 2, center.x, center.y)
    c.beginPath()
    const points = PortraitVision.FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(
      ({ start }) => local[start],
    )
    // Join at the midpoints so the sparse jaw landmarks don't leave corners.
    const first = points[0],
      last = points.at(-1)
    c.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2)
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]
      c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2)
    })
    c.closePath()
    c.fill()
    return oval
  }

  // Use the outside lip contours, including the raised corners of a smile.
  function lipEdges(local) {
    const points = [
      61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 146, 91, 181, 84, 17, 314, 405, 321, 375,
    ].map((i) => local[i])
    return {
      left: Math.min(...points.map((p) => p.x)),
      right: Math.max(...points.map((p) => p.x)),
      top: Math.min(...points.map((p) => p.y)),
      bottom: Math.max(...points.map((p) => p.y)),
      innerTop: Math.min(local[82].y, local[13].y, local[312].y),
      innerBottom: Math.max(local[87].y, local[14].y, local[317].y),
    }
  }

  // Intersect the adjusted mouth line with the face oval. A beard,
  // earring or lock of hair can be opaque well outside the actual jaw.
  function mouthBounds(oval, lips, y, center) {
    const hits = []
    for (let i = 0; i < oval.length; i++) {
      const a = oval[i],
        b = oval[(i + 1) % oval.length]
      if (a.y > y !== b.y > y) hits.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y))
    }
    if (hits.length < 2) return
    const left = Math.min(...hits),
      right = Math.max(...hits)
    // A near-profile oval can double back across the mouth. Use the
    // visible silhouette on the projecting side in this case.
    if (center - left < 12 && right - center < 12) return
    // Inset just inside the jaw. In profile keep the near corner of the lips.
    return {
      left:
        center < -45 || center - left < 12
          ? -180
          : Math.max(left + 3, Math.min(lips.left - 10, center + (left - center) * 0.94)),
      right:
        center > 45 || right - center < 12
          ? 180
          : Math.min(right - 3, Math.max(lips.right + 10, center + (right - center) * 0.94)),
    }
  }

  // Cover the photographed lips by revealing less of each rigid half.
  // The hinge still meets at the original cut when the mouth closes.
  function mouthFrame(cut, span, opening) {
    const distance = opening * 51
    if (!span?.upper) return { top: cut, bottom: cut, gap: distance, amount: 0 }
    const { upper, lower } = span
    const height = lower.y - upper.y
    const amount = Math.min(1, distance / Math.max(1, height))
    const top = cut + (upper.y - cut) * amount
    const bottom = cut + (lower.y - cut) * amount
    const gap = distance + (bottom - top) * 0.32
    return { top, bottom, gap, amount }
  }

  // Wait for the cut to cover the photographed teeth. A broad smile
  // needs more clearance than a portrait with the lips together.
  function mouthDetailOpacity(span, frame) {
    if (!span?.inner) return 1
    const clearance = Math.min(span.inner.top - frame.top, frame.bottom - span.inner.bottom)
    const visible = clamp(clearance / 4, 0, 1)
    return visible * visible * (3 - 2 * visible)
  }

  // Measure the finished cutout once. A median across the temples keeps a
  // loose strand, an earring or a gap in the mask from moving the whole hat.
  function hatFit(local, pixels) {
    const eye = (local[33].y + local[263].y) / 2
    const brow = Math.min(...[70, 105, 107, 336, 334, 300].map((i) => local[i].y))
    const y = clamp(brow - 7, eye - 56, eye - 38)
    const left = [],
      right = []
    for (let j = -2; j <= 2; j++) {
      const row = Math.round(center.y + 2 * (y + j * 9))
      const opaque = (x) => pixels[4 * (row * size + x) + 3] > 150
      let l = 0,
        r = size - 1
      while (l < r && !opaque(l)) l++
      while (r > l && !opaque(r)) r--
      if (r - l < 200) continue
      left.push((l - center.x) / 2)
      right.push((r - center.x) / 2)
    }
    const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
    const l = median(left) ?? local[234].x
    const r = median(right) ?? local[454].x
    const width = clamp((r - l + 24) / 266, 0.84, 1.09)
    // Open headbands also need the height of the crown. A tight crop
    // or a landmark-only cutout may end just above the forehead.
    // Sample out to both temples. Narrow gaps at the sides can stay
    // hidden by the brim until the first airborne frame.
    const boundary = Array.from({ length: 41 }, (_, i) => {
      const col = center.x + 8 * (i - 20)
      let row = 0
      while (row < center.y && pixels[4 * (row * size + col) + 3] <= 150) row++
      return (row - center.y) / 2
    })
    const crown = median([boundary[12], boundary[20], boundary[28]])
    // A broken silhouette can be hidden under the brim right up to the
    // toss. Avoid exposing a steep notch or a crop that ends at the brow.
    const cropped = crown > -130 || boundary.some((y, i) => i > 0 && Math.abs(y - boundary[i - 1]) > 14)
    return { x: clamp((l + r) / 2, -14, 14), y, width, crown, cropped }
  }
  // Leave room below the chin for hair down to the top of the songbook.
  // Both layers use the same scale as the landmarks and overlap at the temples.
  const shoulderRoom = 180
  const margin = shoulderRoom / 2
  // Require a continuous lock down past the jaw. An isolated tuft near
  // the ear should stay with the upper head when the jaw opens.
  function hasLongHair(hair, width, side) {
    let gap = 0,
      solid = 0
    for (let y = 25; y <= 135; y += 5) {
      const start = (center.y + 2 * y) * width + margin + center.x
      let pixels = 0
      for (let x = 78; x < 175; x++) if (hair[start + side * 2 * x] > 0.55) pixels++
      if (pixels < 10) {
        if (++gap >= 3) return false
      } else {
        gap = 0
        if (y >= 100 && pixels >= 16) solid++
      }
    }
    return solid >= 5
  }
  // The temple can sit outside the face oval on a turned head. At the
  // hairline the segmenter splits its confidence between hair and skin.
  // Combine them before thresholding so the sky can't show through.
  function earOpacity(x, y, lip, skin, hair) {
    if (y <= -115 || y >= lip.y + 16 || Math.abs(x) <= 74 || Math.abs(x - lip.x) <= 92) return 0
    return clamp((skin + hair - 0.41) * 5, 0, 1)
  }
  function lobeOpacity(x, y, lipY, inset = 0) {
    const tip = Math.max(0, y - lipY + 9)
    return clamp((Math.abs(x) - 99 - inset - tip * tip * 0.044) / 2, 0, 1)
  }
  // A turned face can put a whole lens beyond the usual temple limit.
  // Extend the accessory mask only in the band around the detected eyes.
  function glassesWidth(eyes, y) {
    let width = 112
    for (const eye of eyes) {
      const distance = Math.max(0, Math.abs(y - eye.y) - 44)
      width = Math.max(width, Math.abs(eye.x) + 73 - distance * 2)
    }
    return Math.min(width, 175)
  }
  function maskedLayer(source, mask, row, height) {
    const layer = canvas(size)
    layer.height = height
    const ctx = layer.getContext('2d')
    ctx.putImageData(mask, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(source, -margin, -row)
    return layer
  }
  // Sample the accessory mask while the segmenter's buffers are live.
  // A broad band at the crown can be a hat in the original photograph.
  function accessories(mask, width, eyes) {
    function coverage(x, y, rx, ry) {
      let count = 0,
        sum = 0
      for (let dy = -ry; dy <= ry; dy += 2) {
        const row = Math.round(center.y + 2 * (y + dy))
        for (let dx = -rx; dx <= rx; dx += 2) {
          const col = Math.round(center.x + margin + 2 * (x + dx))
          sum += mask[row * width + col] ?? 0
          count++
        }
      }
      return sum / count
    }
    const headwear = coverage(0, -139, 62, 34) > 0.35 || coverage(0, -170, 54, 10) > 0.55
    const lenses = eyes.map((e) => coverage(e.x, e.y, e.width * 0.36, e.height * 0.34))
    const obscured = lenses.some((n) => n > 0.55) && lenses.every((n) => n > 0.25)
    return { headwear, obscured }
  }

  // Sample skin above and below the eye, in the eye's own orientation.
  // Average the colors in small patches, then feather the lid at its edges.
  function eyelid(head, eye) {
    const { x, y, width, height, tilt } = eye
    const w = Math.ceil(width * 1.32),
      h = Math.ceil(height * 1.56 + 4)
    const lid = canvas(w * 2)
    lid.height = h * 2
    const ctx = lid.getContext('2d')
    ctx.translate(w, h)
    ctx.rotate(-tilt)
    ctx.drawImage(head, -center.x - x * 2, -center.y - y * 2)
    const pixels = ctx.getImageData(0, 0, 2 * w, 2 * h)
    const data = pixels.data
    function shade(column) {
      const rgb = [0, 0, 0]
      let total = 0
      for (let j = 0; j < 2 * h; j++) {
        if (Math.abs(j - h) < 0.76 * h) continue
        for (let i = Math.max(0, column - 7); i < Math.min(2 * w, column + 8); i++) {
          const index = 4 * (j * 2 * w + i)
          const weight = data[index + 3] / 255
          total += weight
          for (let k = 0; k < 3; k++) rgb[k] += data[index + k] * weight
        }
      }
      return rgb.map((v) => v / Math.max(1, total))
    }
    const colors = [shade(Math.round(w * 0.35)), shade(w), shade(Math.round(w * 1.65))]
    for (let j = 0; j < 2 * h; j++) {
      const v = (j + 0.5 - h) / h
      for (let i = 0; i < 2 * w; i++) {
        const u = (i + 0.5 - w) / w
        const r = Math.hypot(u, v)
        const index = 4 * (j * 2 * w + i)
        const edge = colors[u < 0 ? 0 : 2]
        const light = 0.96 + 0.08 * (1 - r) - 0.04 * v
        const mix = Math.min(1, Math.abs(u) * 1.35)
        for (let k = 0; k < 3; k++) data[index + k] = light * (colors[1][k] * (1 - mix) + edge[k] * mix)
        data[index + 3] *= clamp((1 - r) * 4, 0, 1)
      }
    }
    ctx.putImageData(pixels, 0, 0)
    return lid
  }

  // Allow a little beard below the detected jaw, tapering to nothing at
  // the mouth. In profile the oval can fold back on itself. Keep a rounded
  // area around the actual chin tip for the projecting side of the face.
  function jawLimits(pixels, lip, chin) {
    const limits = new Float32Array(size)
    const seam = Math.round(center.y + lip.y * 2)
    for (let col = 0; col < size; col++) {
      let row = size - 1
      while (row > seam && pixels[(row * size + col) * 4 + 3] < 128) row--
      const jaw = (row - center.y) / 2
      const x = (col - center.x) / 2
      const extension = clamp((jaw - lip.y) * 0.2, 0, 13)
      const tip = chin.y + 10 - ((x - chin.x) / 9) ** 2
      limits[col] = Math.max(jaw + extension, Math.abs(lip.x) > 44 ? tip : 0)
    }
    // Smooth the join between the chin and the sides of the jaw.
    return limits.map((y, col) => {
      let sum = 0
      for (let dx = -16; dx <= 16; dx++) sum += limits[col + dx] ?? y
      return sum / 33
    })
  }

  function addHairAndEars(image, mask, fit) {
    const c = mask.getContext('2d')
    const pixels = c.getImageData(0, 0, size, size)
    const locks = c.createImageData(size, size)
    const { lip, local } = fit
    const profile = clamp((Math.abs(lip.x) - 28) / 16, 0, 1)
    const limits = jawLimits(pixels.data, lip, local[152])
    const temple = Math.abs(local[lip.x > 0 ? 234 : 454].x)
    const earInset = profile * Math.max(0, temple - 80)
    const shortEnd = Math.min(lip.y - 20, 30)
    const earTop = Math.round(lip.y) - 26
    const earRow = center.y + earTop * 2
    const lobes = c.createImageData(size, 84)
    let earPixels = 0
    let covering
    let bottom = 0
    segmenter.segment(image, ({ confidenceMasks }) => {
      // MediaPipe multiclass labels 1, 3 and 5 are hair, face and accessories.
      const [hair, face, other] = [1, 3, 5].map((i) => confidenceMasks[i].getAsFloat32Array())
      covering = accessories(other, image.width, fit.eyes)
      const long = [-1, 1].map((side) => hasLongHair(hair, image.width, side))
      for (let row = 0; row < image.height; row++) {
        const y = (row - center.y) / 2
        const behind = clamp((y + 88) / 32, 0, 1) * clamp((243 - y) / 36, 0, 1)
        const crown = clamp((-y - 4) / 44, 0, 1)
        const jaw = clamp((y - lip.y + 2) / 2, 0, 1)
        const lens = covering.obscured ? glassesWidth(fit.eyes, y) : 112
        const lensExtension = clamp((lens - 112) / 9, 0, 1)
        // On the near side the landmark oval can fall well inside the cheek.
        // Follow the segmented skin round to the chin, clear of the neck.
        const cheekEdge = temple + 24 - 0.011 * Math.max(0, y - 10) ** 2
        const earEdge = cheekEdge + 0.8 * Math.max(0, lip.y - 15 - y) ** 2
        for (let col = 0; col < size; col++) {
          const i = row * image.width + margin + col
          const a = (row * size + col) * 4 + 3
          const x = (col - center.x) / 2
          const edge = clamp((180 - Math.abs(x)) / 14, 0, 1)
          const hangs = long[x < 0 ? 0 : 1]
          // Round short hair into the ear instead of fading out a
          // straight, translucent strip behind it.
          const short = clamp((shortEnd - y - Math.max(0, Math.abs(x) - 100) ** 2 / 28) / 4, 0, 1)
          const strand = clamp((hair[i] - 0.29) * 2.6, 0, 1) * edge
          // Only guard the skin and accessory labels against stray neck,
          // clothing or background. Hair follows its own silhouette.
          if (row < size) {
            const guard = clamp((1.03 - Math.hypot(x / 150, (y + 23) / 169)) * 14, 0, 1)
            const accessory = other[i] * clamp((lens - Math.abs(x)) / 9, 0, 1)
            const coverage = clamp((face[i] + accessory - 0.32) * 2.5, 0, 1)
            const glasses = clamp((accessory - 0.32) * 2.5, 0, 1) * lensExtension
            const ear = hangs ? 0 : earOpacity(x, y, lip, face[i], hair[i] * short) * edge
            // The lower ear may extend below the top lip. Keep that small
            // strip attached to the upper head even at full opening.
            if (ear && row >= earRow && row < earRow + lobes.height && !pixels.data[a]) {
              const outer = lobeOpacity(x, y, lip.y, earInset)
              lobes.data[a - earRow * size * 4] = 255 * ear * outer
              if (y > lip.y - 10) earPixels += outer * ear
            }
            // Soften the top edge if the source fills the entire crop above the hat.
            const top = clamp((y + 204 - 0.002 * x * x) / 9, 0, 1)
            const cheek = profile * clamp((cheekEdge - Math.abs(x)) / 3, 0, 1)
            // Trim the neck behind a turned cheek as it meets the earlobe.
            const neck = row < earRow ? 0 : profile * clamp((x * -Math.sign(lip.x) - earEdge) / 3, 0, 1)
            const lower = jaw && limits[col] > lip.y + 1 ? clamp((limits[col] - y) / 2, 0, 1) : 0
            const skin = coverage * Math.max(lower, guard * Math.max((1 - jaw) * (1 - neck), cheek))
            // Along the hairline a pixel can be half hair and half skin
            // with no background at all. Combine those confidences before
            // thresholding to keep the sky from shining through the seam.
            const hairline = crown * guard * top * clamp((face[i] + hair[i] - 0.32) * 2.5, 0, 1)
            pixels.data[a] = Math.max(
              pixels.data[a],
              255 * hairline,
              255 * glasses * edge * (1 - jaw) * top,
              255 * skin,
              255 * ear * (1 - jaw) * (1 - neck),
              255 * strand * (hangs ? crown : short) * top,
            )
          }
          if (hangs && behind && strand) {
            locks.data[a - shoulderRoom * size * 4] = 255 * strand * behind
            if (strand > 0.1) bottom = row + 1
          }
        }
      }
    })
    c.putImageData(pixels, 0, 0)
    const ears =
      earPixels > 80 ? { image: maskedLayer(image, lobes, earRow, lobes.height), top: earTop } : null
    if (bottom <= center.y - 96) return { hair: null, ears, covering }
    const layer = maskedLayer(image, locks, shoulderRoom, bottom - shoulderRoom)
    const ctx = layer.getContext('2d')
    // Fill a little way behind the cheeks so a wide-open jaw doesn't
    // reveal a sliver of scenery between the ears and the hair.
    ctx.globalCompositeOperation = 'destination-over'
    ctx.drawImage(layer, size * 0.085, 0, size * 0.83, layer.height)
    // A turned cheek pulls farther away from the hair on the near side.
    // Keep the extra overlap local to the mouth so the ends stay loose.
    if (profile) {
      const seam = center.y + lip.y * 2 - shoulderRoom
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(size, 0)
      ctx.lineTo(size, seam + 250)
      ctx.lineTo(center.x, seam - 22)
      ctx.lineTo(0, seam + 250)
      ctx.clip()
      ctx.drawImage(layer, size * 0.23, 0, size * 0.54, layer.height)
    }
    return { hair: { image: layer, top: (shoulderRoom - center.y) / 2 }, ears, covering }
  }
  // Use the upper midtones of the face, away from the background, to
  // gently balance exposure. Keep the darkest and brightest values intact.
  function portraitLight(c) {
    const { width, height } = c.canvas
    const pixels = c.getImageData(0, 0, width, height)
    const data = pixels.data
    const levels = []
    for (let y = center.y - 116; y < center.y + 116; y += 6) {
      for (let x = width / 2 - 110; x < width / 2 + 110; x += 6) {
        const i = 4 * (y * width + x)
        if (data[i + 3] > 220) levels.push(0.21 * data[i] + 0.72 * data[i + 1] + 0.07 * data[i + 2])
      }
    }
    if (!levels.length) return
    levels.sort((a, b) => a - b)
    const shift = clamp((176 - levels[Math.floor(levels.length * 0.8)]) * 0.23, -12, 16)
    // Cool light in shadows, warm light on highlights, applied once on import.
    const curves = [
      [-4, 6],
      [0, 1],
      [7, -5],
    ].map(([shade, light]) =>
      Uint8ClampedArray.from({ length: 256 }, (_, value) => {
        const t = value / 255
        return value + 4 * t * (1 - t) * (shift + shade * (1 - t) + light * t)
      }),
    )
    for (let i = 0; i < data.length; i += 4) {
      data[i] = curves[0][data[i]]
      data[i + 1] = curves[1][data[i + 1]]
      data[i + 2] = curves[2][data[i + 2]]
    }
    c.putImageData(pixels, 0, 0)
  }
  // Pre-aligned transparent illustrations use the whole 360 × 440 head layer.
  // The mouth seam is 325 units from its top, 55 below the pivot.
  function illustration(image, name) {
    if (!/\.choir\.png$/i.test(name) || image.width * 11 !== image.height * 9) return null
    return { head: image, fullFrame: true, lip: { x: 0, y: 55 }, count: 1 }
  }
  async function cutout(image, name = '') {
    const prepared = illustration(image, name)
    if (prepared) return prepared
    // Canceling one editor and opening another can overlap asynchronous startup.
    detectorReady ??= initDetector().catch((err) => {
      detectorReady = null
      throw err
    })
    await detectorReady
    const input = canvas(1)
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height))
    input.width = Math.max(1, Math.round(image.width * scale))
    input.height = Math.max(1, Math.round(image.height * scale))
    input.getContext('2d').drawImage(image, 0, 0, input.width, input.height)
    const results = detector.detect(input).faceLandmarks
    const fit = results
      .map((points) => geometry(points, image.width, image.height))
      .filter(Boolean)
      .sort((a, b) => b.area - a.area)[0]
    if (!fit) return null
    const source = canvas(size + shoulderRoom)
    const c = source.getContext('2d')
    c.translate(center.x + margin, center.y)
    c.scale(fit.scale * 2, fit.scale * 2)
    c.translate(-fit.x, -fit.y)
    c.rotate(-fit.angle)
    c.drawImage(image, 0, 0)
    portraitLight(c)
    const mask = contour(fit.local)
    let hair = null,
      ears = null,
      covering
    try {
      segmenterReady ??= initSegmenter().catch((err) => {
        segmenterReady = null
        throw err
      })
      await segmenterReady
      ;({ hair, ears, covering } = addHairAndEars(source, mask, fit))
    } catch (err) {
      console.warn('Using the landmark contour for this cutout.', err)
    }
    const head = canvas(size)
    const ctx = head.getContext('2d')
    ctx.drawImage(source, -margin, 0)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask, 0, 0)
    return {
      head,
      hair,
      ears,
      nose: fit.local[1],
      oval: PortraitVision.FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(({ start }) => fit.local[start]),
      hat: hatFit(fit.local, ctx.getImageData(0, 0, size, center.y).data),
      lip: fit.lip,
      lips: lipEdges(fit.local),
      headwear: covering?.headwear,
      lenses: covering?.obscured ? fit.eyes : null,
      eyes: covering?.obscured ? [] : fit.eyes.map((eye) => ({ ...eye, lid: eyelid(head, eye) })),
      expression: fit.expression,
      count: results.length,
    }
  }
  return { cutout, mouthFrame, mouthDetailOpacity, mouthBounds }
})()
