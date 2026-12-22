// Render the same scene and audio buffers as the preview on a fixed timeline.
// Only the encoded movie and a small queue of raw frames are kept in memory.
const Movie = (() => {
  const fps = 30,
    rate = 48000,
    packetSize = 1024
  const videoConfig = {
    codec: 'avc1.42E028',
    width: 1920,
    height: 1080,
    bitrate: 12_000_000,
    framerate: fps,
    latencyMode: 'quality',
    avc: { format: 'avc' },
  }
  const audioConfig = {
    codec: 'mp4a.40.2',
    sampleRate: rate,
    numberOfChannels: 2,
    bitrate: 192000,
  }

  async function supported() {
    if (
      !globalThis.VideoEncoder ||
      !globalThis.AudioEncoder ||
      !globalThis.VideoFrame ||
      !globalThis.AudioData ||
      !globalThis.Mp4Muxer
    )
      return false
    const configs = await Promise.all([
      VideoEncoder.isConfigSupported(videoConfig),
      AudioEncoder.isConfigSupported(audioConfig),
    ])
    return configs.every((c) => c.supported)
  }

  function timing(duration) {
    const frames = Math.ceil(duration * fps)
    const packets = Math.ceil((frames * rate) / fps / packetSize)
    return { frames, packets }
  }
  const timestamp = (frame) => Math.round((frame * 1e6) / fps)
  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))

  // With whole input packets, the two local AAC encoders produce three
  // extras. Two precede the music and the last pads the tail. Other
  // encoders may already have removed some or all of the priming.
  function audioOffset(encoded, expected) {
    const extra = encoded - expected
    if (extra < 0 || extra > 3) throw Error('Incomplete AAC soundtrack')
    return Math.min(2, extra)
  }

  async function mix({ tracks, packets }) {
    // Feed only whole packets. Different encoders round partial packets
    // differently, making them indistinguishable from encoder priming.
    const context = new OfflineAudioContext(2, packets * packetSize, rate)
    for (const { buffer, start } of tracks) {
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.start(start)
    }
    return context.startRendering()
  }

  async function encodeAudio(muxer, options, signal) {
    const { packets } = options
    const pcm = await mix(options)
    signal.throwIfAborted()
    const chunks = []
    let failure
    const encoder = new AudioEncoder({
      output: (chunk) => chunks.push(chunk),
      error: (err) => {
        failure = err
      },
    })
    try {
      encoder.configure(audioConfig)
      const block = packetSize * 8
      const data = new Float32Array(2 * block)
      for (let start = 0; start < pcm.length; start += block) {
        while (encoder.encodeQueueSize > 12 && !failure && !signal.aborted) await nextTask()
        signal.throwIfAborted()
        if (failure) throw failure
        const n = Math.min(block, pcm.length - start)
        pcm.copyFromChannel(data.subarray(0, n), 0, start)
        pcm.copyFromChannel(data.subarray(n, n * 2), 1, start)
        const sample = new AudioData({
          format: 'f32-planar',
          sampleRate: rate,
          numberOfChannels: 2,
          numberOfFrames: n,
          timestamp: Math.round((start * 1e6) / rate),
          data: data.subarray(0, n * 2),
        })
        try {
          encoder.encode(sample)
        } finally {
          sample.close()
        }
      }
      await encoder.flush()
      signal.throwIfAborted()
      if (failure) throw failure
      const skip = audioOffset(chunks.length, packets)
      for (let i = 0; i < packets; i++) {
        // The muxer supplies the AAC-LC config from the channel count and
        // sample rate. Some encoders return a full ES descriptor instead.
        muxer.addAudioChunk(chunks[skip + i], undefined, Math.round((i * packetSize * 1e6) / rate))
      }
    } finally {
      if (encoder.state !== 'closed') encoder.close()
    }
  }

  async function encodeVideo(muxer, { frames, draw, progress }, signal) {
    const canvas = document.createElement('canvas')
    canvas.width = videoConfig.width
    canvas.height = videoConfig.height
    const c = canvas.getContext('2d', { alpha: false })
    let failure,
      written = 0
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        if (failure || signal.aborted) return
        try {
          if (Math.abs(chunk.timestamp - timestamp(written)) > 1)
            throw Error('Unexpected video frame order')
          muxer.addVideoChunk(chunk, meta)
          written++
        } catch (err) {
          failure = err
        }
      },
      error: (err) => {
        failure = err
      },
    })
    let lastYield = performance.now()
    try {
      encoder.configure(videoConfig)
      for (let i = 0; i < frames; i++) {
        // Keep the encoder busy without piling up full-size canvas snapshots.
        while (encoder.encodeQueueSize > 6 && !failure && !signal.aborted) await nextTask()
        signal.throwIfAborted()
        if (failure) throw failure
        draw(c, i / fps)
        const frame = new VideoFrame(canvas, {
          timestamp: timestamp(i),
          duration: timestamp(i + 1) - timestamp(i),
        })
        try {
          encoder.encode(frame, { keyFrame: i % (2 * fps) === 0 })
        } finally {
          frame.close()
        }
        if (performance.now() - lastYield > 70) {
          progress(i + 1, frames)
          await nextTask()
          lastYield = performance.now()
        }
      }
      await encoder.flush()
      signal.throwIfAborted()
      if (failure) throw failure
      if (written !== frames) throw Error('Incomplete video')
    } finally {
      if (encoder.state !== 'closed') encoder.close()
      canvas.width = canvas.height = 0
    }
  }

  async function render({ duration, tracks, draw, progress }, signal) {
    const { frames, packets } = timing(duration)
    const target = new Mp4Muxer.ArrayBufferTarget()
    const muxer = new Mp4Muxer.Muxer({
      target,
      video: { codec: 'avc', width: videoConfig.width, height: videoConfig.height, frameRate: fps },
      audio: { codec: 'aac', sampleRate: rate, numberOfChannels: 2 },
      fastStart: { expectedVideoChunks: frames, expectedAudioChunks: packets },
    })
    await encodeAudio(muxer, { tracks, packets }, signal)
    progress(0, frames)
    await encodeVideo(muxer, { frames, draw, progress }, signal)
    progress(frames, frames)
    muxer.finalize()
    return new Blob([target.buffer], { type: 'video/mp4' })
  }
  return { supported, render }
})()
