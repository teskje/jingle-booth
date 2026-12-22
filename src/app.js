'use strict'
const $ = (id) => document.getElementById(id)
const stage = $('stage'),
  ctx = stage.getContext('2d'),
  crop = $('crop')
const roles = ['Soprano', 'Alto', 'Tenor', 'Bass'],
  standIns = roles.map((_, illustration) => ({ illustration, cut: 59 })),
  singers = [],
  missed = []
let photos = Seating.arrange(singers),
  take
const editor = $('editor'),
  exportDialog = $('export')
let current = 0,
  draft,
  reviewing = false,
  dragging,
  noticeTimer
let audio, volume, backing, choir, orchestra, prelude, recordBus
let playing = false,
  time = 0,
  epoch,
  sources = [],
  frame,
  muted = false
let recorder, saveUrl, exportJob

function message(text) {
  $('notice').textContent = text
  $('notice').hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 5000)
}
function icon(id, symbol, label) {
  $(id)
    .querySelector('use')
    .setAttribute('href', '#' + symbol)
  $(id).setAttribute('aria-label', label)
}
function range(el) {
  el.style.setProperty('--value', (100 * (el.value - el.min)) / (el.max - el.min) + '%')
}
function updateCast(shuffle = false) {
  // Establish stage positions once per cast, including the illustrated quartet.
  const ranked = Seating.arrange(singers)
  if (!take || photos.filter(Boolean).length !== singers.length) take = Seating.firstTake(ranked.length)
  if (shuffle) take = Seating.remix(ranked.length, take)
  // Retire a placeholder's outfit when an uploaded singer takes its seat.
  standIns.forEach((standIn, i) => {
    if (ranked[i]) delete standIn.outfit
  })
  const roster = ranked.map((photo, i) => photo || standIns[i])
  const members = take.order.map((i) => roster[i])
  photos = members.map((person) => (person.illustration === undefined ? person : null))
  // Avoid matching outfits on neighbors in stage order, across voice parts.
  Art.dress(
    take.places.map((i) => members[i]),
    shuffle,
  )
  Stage.sync(members, take)
  $('shuffle').disabled = false
  $('addPhotos').disabled = false
  $('reset').disabled = !singers.length && !missed.length
  $('singerCount').textContent = singers.length || ''
  $('review').hidden = !missed.length
  $('review').textContent =
    'Review ' + missed.length + ' missed ' + (missed.length === 1 ? 'face' : 'faces')
  $('castHint').hidden = singers.length >= 4
  $('castHint').textContent = !singers.length
    ? 'Choose one photo per singer. You can select several at once.'
    : 'Illustrated singers fill the remaining parts.'
  const list = $('cast')
  const scroll = list.scrollTop
  list.replaceChildren()
  list.classList.toggle('crowd', photos.length > 4)
  photos.forEach((_, position) => {
    const i = take.places[position]
    const photo = photos[i]
    const role = roles[i % 4]
    const member = document.createElement(photo ? 'button' : 'div')
    member.className = 'member'
    member.title = photo ? photo.label + ' · ' + role : role
    if (photo) {
      member.setAttribute('aria-label', 'Edit ' + photo.label + ' · ' + role)
      member.onclick = () => {
        pause()
        reviewing = false
        edit(i, photo)
      }
    }
    member.innerHTML =
      '<canvas width="144" height="144"></canvas><span>' +
      (photos.length > 4 ? role[0] : role) +
      '</span>'
    list.append(member)
    Stage.avatar(member.querySelector('canvas'), i)
  })
  list.scrollTop = scroll
  // Show the whole cast before playback without seeking past the intro.
  paint(true)
}
$('addPhotos').onclick = () => {
  pause()
  $('files').click()
}
$('shuffle').onclick = () => {
  if (!exportJob) updateCast(true)
}
$('shots').onchange = () => {
  Stage.setCloseups($('shots').checked)
  paint(true)
}
let analysisId = 0
let testingMouth = false
const initialFit = { x: 0, y: 0, zoom: 1, cut: 56, adjustment: 0 }

function redrawCrop() {
  Stage.editor(crop.getContext('2d'), current, draft, testingMouth)
  $('testMouth').textContent = testingMouth ? 'Show guide' : 'Test mouth'
  $('testMouth').setAttribute('aria-pressed', String(testingMouth))
  for (const id of ['zoom', 'cut']) {
    $(id).value = draft[id]
    range($(id))
  }
}
function edit(i, photo) {
  current = i
  draft = { ...photo }
  testingMouth = false
  $('role').textContent = reviewing ? 'Review photo' : roles[i % 4] + ' face'
  $('processing').hidden = true
  $('adjust').hidden = false
  $('remove').hidden = reviewing
  $('skip').hidden = !reviewing
  $('toggleFit').hidden = !draft.fit || draft.fit.fullFrame === true
  $('toggleFit').textContent = draft.auto ? 'Use circle crop' : 'Use auto cutout'
  $('zoom').min = draft.auto ? 0.8 : 1
  $('zoom').max = draft.auto ? 1.25 : 8
  $('fitHint').textContent = draft.auto
    ? (draft.fit.count > 1 ? 'Largest face selected. ' : '') +
      'Check the dotted line across the lips. Drag to adjust the fit.'
    : (draft.fit ? '' : draft.failure + ' ') + 'Drag and zoom to fit the face, then line up the lips.'
  redrawCrop()
  if (!editor.open) editor.showModal()
}
$('testMouth').onclick = () => {
  testingMouth = !testingMouth
  redrawCrop()
}
$('toggleFit').onclick = () => edit(current, { ...draft, ...initialFit, auto: !draft.auto })
$('refit').onclick = () => edit(current, { ...draft, ...initialFit })
async function readPhoto(file) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
  } finally {
    URL.revokeObjectURL(url)
  }
  let fit = null,
    failure = 'No clear face found.'
  try {
    fit = await Portrait.cutout(image, file.name)
  } catch (err) {
    console.warn('Automatic face fitting unavailable.', err)
    failure = 'Auto cutout unavailable.'
  }
  return { image, fit, auto: !!fit, failure, label: file.name, ...initialFit }
}
async function addPhotos(files) {
  if (!files.length || exportJob || editor.open || $('addPhotos').disabled) return
  pause()
  const id = ++analysisId
  const ready = [],
    pending = []
  let invalid = 0
  $('role').textContent = 'Building your choir'
  $('processing').hidden = false
  $('adjust').hidden = true
  editor.showModal()
  // Work sequentially to bound memory use. Commit the whole batch together
  // so closing the progress dialog never leaves a partially replaced choir.
  for (const [index, file] of files.entries()) {
    $('processing').textContent = 'Fitting photo ' + (index + 1) + ' of ' + files.length + '…'
    try {
      const photo = await readPhoto(file)
      if (photo.fit) ready.push(photo)
      else pending.push(photo)
    } catch {
      invalid++
    }
    if (id !== analysisId || !editor.open) return
  }
  singers.push(...ready)
  missed.push(...pending)
  time = 0
  editor.close()
  if (invalid)
    message(
      'Could not open ' + invalid + (invalid === 1 ? ' file.' : ' files.') + ' Try JPG, PNG or WebP.',
    )
}
$('files').onchange = (e) => {
  const files = Array.from(e.target.files)
  e.target.value = ''
  addPhotos(files)
}
$('review').onclick = () => {
  pause()
  reviewing = true
  reviewNext()
}
function reviewNext() {
  Art.dress([...singers, ...standIns.filter((s) => s.outfit), missed[0]])
  edit(0, missed[0])
}
function finishReview() {
  missed.shift()
  if (missed.length) reviewNext()
  else editor.close()
}
$('skip').onclick = finishReview
$('apply').onclick = () => {
  if (reviewing) {
    singers.push(draft)
    finishReview()
  } else {
    singers[singers.indexOf(photos[current])] = draft
    editor.close()
  }
}
$('remove').onclick = () => {
  singers.splice(singers.indexOf(photos[current]), 1)
  editor.close()
}
editor.onclose = () => {
  // A queued close event may arrive after a new upload reopened the dialog.
  if (editor.open) return
  analysisId++
  crop.getContext('2d').resetTransform()
  crop.getContext('2d').clearRect(0, 0, crop.width, crop.height)
  reviewing = false
  draft = null
  dragging = null
  updateCast()
}
$('reset').onclick = () => {
  pause()
  singers.length = missed.length = 0
  time = 0
  updateCast()
}
for (const id of ['zoom', 'cut'])
  $(id).oninput = (e) => {
    const value = Number(e.target.value)
    if (id === 'cut' && draft.auto) {
      draft.adjustment = value - draft.y - draft.zoom * draft.fit.lip.y
    }
    if (id === 'zoom') {
      draft.x *= value / draft.zoom
      draft.y *= value / draft.zoom
    }
    draft[id] = value
    redrawCrop()
  }
crop.onpointerdown = (e) => {
  crop.setPointerCapture(e.pointerId)
  dragging = { x: e.clientX, y: e.clientY, px: draft.x, py: draft.y }
}
crop.onpointermove = (e) => {
  if (!dragging) return
  const scale = Stage.editorWidth / crop.getBoundingClientRect().width
  draft.x = dragging.px + (e.clientX - dragging.x) * scale
  draft.y = dragging.py + (e.clientY - dragging.y) * scale
  redrawCrop()
}
crop.onlostpointercapture = () => (dragging = null)
crop.onkeydown = (e) => {
  const move = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] }[e.key]
  if (!move) return
  e.preventDefault()
  draft.x += move[0] * (e.shiftKey ? 10 : 2)
  draft.y += move[1] * (e.shiftKey ? 10 : 2)
  redrawCrop()
}
$('player').ondragover = (e) => {
  e.preventDefault()
  $('player').classList.add('drag')
}
$('player').ondragleave = () => $('player').classList.remove('drag')
$('player').ondrop = (e) => {
  e.preventDefault()
  $('player').classList.remove('drag')
  addPhotos(Array.from(e.dataTransfer.files))
}

function initAudio() {
  if (!audio) {
    audio = new AudioContext()
    volume = audio.createGain()
    volume.gain.value = muted ? 0 : 1
    volume.connect(audio.destination)
    backing = audio.createGain()
    backing.gain.value = $('backing').checked ? 1 : 0
    backing.connect(volume)
  }
  return audio.resume()
}
async function loadMusic() {
  // Decode the bundled performance once. Both preview and export use this buffer.
  const decoder = new OfflineAudioContext(2, 1, 44100)
  const bytes = Uint8Array.from(atob(choirMP3), (c) => c.charCodeAt(0))
  const [recording, instruments, pickup] = await Promise.all([
    decoder.decodeAudioData(bytes.buffer),
    Music.accompaniment(),
    Music.prelude(),
  ])
  choir = recording
  function stereo(channels) {
    const buffer = decoder.createBuffer(2, channels[0].length, Music.rate)
    channels.forEach((v, i) => buffer.copyToChannel(v, i))
    return buffer
  }
  orchestra = stereo(instruments)
  prelude = stereo(pickup)
  $('voiceStatus').textContent = 'Transcarpathian Folk Choir'
}
let leadIn, videoDuration
function updateTimeline() {
  leadIn = $('title').value.trim() ? Music.introDuration + Seating.holdDuration : 0
  videoDuration = Math.round((leadIn + Music.duration + Seating.finalHold) * 100) / 100
  $('seek').max = videoDuration
  $('total').textContent = '0:' + Math.floor(videoDuration)
}
$('title').oninput = () => {
  pause()
  time = 0
  updateTimeline()
  paint()
}
function paint(showCast = false) {
  const poster = time === 0 && !playing
  // The recording and the mouth cues retain the same time origin.
  const songTime = showCast && poster ? 0 : time - leadIn
  Stage.paint(ctx, songTime, poster, $('title').value.trim())
  $('elapsed').textContent = '0:' + String(Math.floor(time)).padStart(2, '0')
  $('seek').value = time
  range($('seek'))
  if (recorder) exportProgress.value = time / videoDuration
}
function stopSources() {
  cancelAnimationFrame(frame)
  for (const source of sources) {
    source.stop()
    source.disconnect()
  }
  sources = []
}
function pause() {
  if (!playing || recorder) return
  time = Math.max(0, Math.min(videoDuration, audio.currentTime - epoch))
  stopSources()
  playing = false
  icon('play', 'playIcon', 'Play')
  paint()
}
function tick() {
  time = Math.max(0, Math.min(videoDuration, audio.currentTime - epoch))
  paint()
  if (time < videoDuration) frame = requestAnimationFrame(tick)
  else {
    playing = false
    stopSources()
    icon('play', 'playIcon', 'Replay')
    if (recorder?.state === 'recording') recorder.stop()
  }
}
function start() {
  stopSources()
  if (time >= videoDuration) time = 0
  const when = audio.currentTime + 0.04
  epoch = when - time
  function schedule(data, startTime, bus) {
    const offset = Math.max(0, time - startTime)
    if (offset >= data.duration) return
    const source = audio.createBufferSource()
    source.buffer = data
    source.connect(bus)
    if (recordBus && bus === volume) source.connect(recordBus)
    source.start(Math.max(when, epoch + startTime), offset)
    sources.push(source)
  }
  if (leadIn) schedule(prelude, 0, backing)
  schedule(choir, leadIn, volume)
  schedule(orchestra, leadIn, backing)
  playing = true
  icon('play', 'pauseIcon', 'Pause')
  tick()
}
async function play() {
  if (exportJob || $('play').disabled) return
  if (playing) return pause()
  try {
    await initAudio()
    start()
  } catch {
    message('Could not start audio. Allow sound in this tab and try again.')
  }
}
stage.onclick = $('play').onclick = play
$('seek').oninput = (e) => {
  time = Number(e.target.value)
  if (playing && time < videoDuration) start()
  else if (playing) {
    stopSources()
    playing = false
    icon('play', 'playIcon', 'Replay')
    paint()
  } else {
    paint()
  }
}
$('sound').onclick = () => {
  muted = !muted
  if (volume) volume.gain.value = muted ? 0 : 1
  icon('sound', muted ? 'mute' : 'volume', muted ? 'Unmute preview' : 'Mute preview')
}
$('backing').onchange = () => {
  if (backing) backing.gain.setTargetAtTime($('backing').checked ? 1 : 0, audio.currentTime, 0.012)
}
function screenIcon() {
  const full = document.fullscreenElement || $('player').classList.contains('enlarged')
  icon('fullscreen', full ? 'shrink' : 'expand', full ? 'Exit full screen' : 'Full screen')
}
$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else if ($('player').requestFullscreen) await $('player').requestFullscreen()
  else $('player').classList.toggle('enlarged')
  screenIcon()
}
document.onfullscreenchange = screenIcon
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') {
    $('player').classList.remove('enlarged')
    screenIcon()
  }
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault()
    play()
  }
})

const exportProgress = exportDialog.querySelector('progress')
const offlineSupport = Movie.supported().catch(() => false)

function recordingCredit() {
  const source = $('recordingSource').getAttribute('href')
  const license = $('recordingLicense').href
  const edit = $('backing').checked ? 'Edited, mixed with instrumental backing' : 'Edited'
  return `“Shchedryk” by Mykola Leontovych, performed by the Transcarpathian Folk Choir under Mykhailo Krechko (1969). ${edit} and synchronized to video. Original recording under CC BY 4.0 · ${license} · ${source}`
}

function saveMovie(blob) {
  if (saveUrl) URL.revokeObjectURL(saveUrl)
  saveUrl = URL.createObjectURL(blob)
  $('save').href = saveUrl
  $('save').download = 'Carol-of-the-Bells.' + (blob.type === 'video/mp4' ? 'mp4' : 'webm')
  $('exportTitle').textContent = 'Your video is ready'
  $('exportText').textContent = 'If your download didn’t start, save the video below.'
  exportProgress.value = 1
  $('cancel').hidden = true
  $('save').hidden = false
  $('save').click()
}

async function renderMovie(signal) {
  const title = $('title').value.trim()
  const tracks = [{ buffer: choir, start: leadIn }]
  if ($('backing').checked) {
    if (leadIn) tracks.push({ buffer: prelude, start: 0 })
    tracks.push({ buffer: orchestra, start: leadIn })
  }
  return Movie.render(
    {
      duration: videoDuration,
      tracks,
      draw: (context, seconds) => Stage.paint(context, seconds - leadIn, false, title),
      progress(frame, total) {
        exportProgress.value = frame / total
        $('exportText').textContent =
          frame === total
            ? 'Finishing the MP4…'
            : 'Rendering video · ' + Math.floor((frame * 100) / total) + '%'
      },
    },
    signal,
  )
}

// Browsers without H.264/AAC WebCodecs can still capture the live canvas.
// Keep this path isolated from offline rendering and from the preview volume.
async function recordMovie(signal) {
  if (!window.MediaRecorder || !stage.captureStream) throw Error('No video recorder')
  $('exportText').textContent = 'Recording in real time. Keep this tab visible until the video finishes.'
  exportProgress.value = 0
  await initAudio()
  signal.throwIfAborted()
  const before = time
  const capture = stage.captureStream(30)
  try {
    volume.gain.value = 0
    recordBus = audio.createMediaStreamDestination()
    backing.connect(recordBus)
    capture.addTrack(recordBus.stream.getAudioTracks()[0])
    const mimeType = [
      'video/mp4;codecs=avc1.42E028,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/mp4',
      'video/webm',
    ].find((t) => MediaRecorder.isTypeSupported(t))
    recorder = new MediaRecorder(capture, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 12_000_000,
      audioBitsPerSecond: 192000,
    })
    const chunks = []
    const mp4 = (recorder.mimeType || mimeType)?.includes('mp4')
    await new Promise((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = reject
      recorder.onstop = resolve
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      recorder.start(1000)
      time = 0
      start()
    })
    if (!chunks.length) throw Error('Empty recording')
    return new Blob(chunks, { type: mp4 ? 'video/mp4' : 'video/webm' })
  } finally {
    stopSources()
    playing = false
    icon('play', 'playIcon', 'Play')
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    recorder = null
    if (recordBus) backing.disconnect(recordBus)
    recordBus = null
    capture.getTracks().forEach((track) => track.stop())
    volume.gain.value = muted ? 0 : 1
    time = before
    paint()
  }
}

$('download').onclick = async () => {
  if (exportJob || exportDialog.open) return
  pause()
  exportJob = new AbortController()
  const { signal } = exportJob
  $('save').hidden = true
  $('cancel').hidden = false
  $('exportTitle').textContent = 'Making your 1080p video'
  $('exportText').textContent = 'Mixing audio…'
  exportProgress.value = 0
  exportDialog.showModal()
  try {
    let blob
    if (await offlineSupport) {
      signal.throwIfAborted()
      try {
        blob = await renderMovie(signal)
      } catch (error) {
        signal.throwIfAborted()
        console.warn('Offline video export failed. Trying the live recorder.', error)
      }
    }
    signal.throwIfAborted()
    blob ??= await recordMovie(signal)
    const tagged = await MovieCredit.embed(blob, recordingCredit())
    if (!signal.aborted && exportDialog.open) saveMovie(tagged)
  } catch (error) {
    if (!signal.aborted) {
      exportDialog.close()
      message('Could not make this video. Try a recent Chrome, Safari or Firefox.')
      console.error(error)
    }
  } finally {
    exportJob = null
  }
}
$('cancel').onclick = () => exportDialog.close()
exportDialog.onclose = () => {
  if (!exportDialog.open) exportJob?.abort()
}
document.onvisibilitychange = () => {
  if (document.hidden && recorder) {
    exportDialog.close()
    message('Recording stopped when the tab was hidden. Keep this tab visible and try again.')
  }
}
document.querySelectorAll('.close').forEach((b) => (b.onclick = () => b.closest('dialog').close()))
$('voiceStatus').onclick = () => $('info').showModal()
async function init() {
  await Stage.load()
  updateTimeline()
  $('title').disabled = $('shots').disabled = false
  Stage.setCloseups($('shots').checked)
  updateCast()
  await loadMusic()
  $('play').disabled = $('download').disabled = false
}
init().catch((err) => {
  console.error(err)
  $('voiceStatus').textContent = 'Choir unavailable'
  message('Could not prepare the choir. Reload this page to try again.')
})
