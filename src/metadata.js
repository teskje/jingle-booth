// Tag only the containers produced by our muxer and browser recorders.
// Slice around the encoded media so adding the credit doesn't copy the movie.
const MovieCredit = (() => {
  const utf8 = new TextEncoder()
  const bytes = (str) => Uint8Array.from(str, (ch) => ch.charCodeAt(0))
  const uint32 = (value) => {
    const data = new DataView(new ArrayBuffer(4))
    data.setUint32(0, value)
    return data
  }
  const read = async (file, start, length) =>
    new DataView(await file.slice(start, start + length).arrayBuffer())

  function box(type, ...data) {
    const body = new Blob(data)
    return new Blob([uint32(body.size + 8), bytes(type), body])
  }

  // Standard MP4 movie-level comment (moov/udta/meta/ilst/©cmt).
  function comment(text) {
    const handler = box('hdlr', uint32(0), uint32(0), bytes('mdirappl'), new Uint8Array(9))
    const value = box('data', uint32(1), uint32(0), utf8.encode(text))
    const list = box('ilst', box('©cmt', value))
    return box('udta', box('meta', uint32(0), handler, list))
  }

  // MediaRecorder uses fragment-relative sample addresses. When there is a
  // trailing random-access index, its absolute fragment positions move too.
  async function fragments(file, start, shift) {
    const footer = await read(file, file.size - 16, 16)
    if (footer.getUint32(4) !== 0x6d66726f) return file.slice(start) // mfro
    const size = footer.getUint32(12)
    const index = await read(file, file.size - size, size)
    for (let pos = 8; pos < size - 8; ) {
      const length = index.getUint32(pos)
      if (length < 8 || pos + length > size) throw Error('Invalid MP4 index')
      if (index.getUint32(pos + 4) === 0x74667261) {
        // tfra
        const wide = index.getUint8(pos + 8) === 1
        const flags = index.getUint32(pos + 16)
        const suffix = 3 + ((flags >> 4) & 3) + ((flags >> 2) & 3) + (flags & 3)
        const count = index.getUint32(pos + 20)
        let offset = pos + 24 + (wide ? 8 : 4)
        for (let i = 0; i < count; i++) {
          if (wide) index.setBigUint64(offset, index.getBigUint64(offset) + BigInt(shift))
          else index.setUint32(offset, index.getUint32(offset) + shift)
          offset += (wide ? 16 : 8) + suffix
        }
      }
      pos += length
    }
    return new Blob([file.slice(start, file.size - size), index])
  }

  async function mp4(file, text) {
    const tag = comment(text)
    for (let pos = 0; pos + 8 <= file.size; ) {
      const header = await read(file, pos, 16)
      const length = header.getUint32(0) === 1 ? Number(header.getBigUint64(8)) : header.getUint32(0)
      const end = pos + length
      if (length < 8 || end > file.size) break
      if (header.getUint32(4) !== 0x6d6f6f76) {
        // moov
        pos = end
        continue
      }
      const movie = box('moov', file.slice(pos + 8, end), tag)
      const prefix = file.slice(0, pos)
      const next = await read(file, end, 8)
      const type = next.byteLength === 8 ? next.getUint32(4) : 0
      if (type === 0x66726565 && next.getUint32(0) >= tag.size + 8) {
        // free
        // Consume the muxer's reserved space, preserving every media offset.
        return [
          prefix,
          movie,
          uint32(next.getUint32(0) - tag.size),
          bytes('free'),
          file.slice(end + tag.size + 8),
        ]
      }
      if (type === 0x6d6f6f66) return [prefix, movie, await fragments(file, end, tag.size)] // moof
      // For a flat file without padding, keep media in place and move
      // the expanded movie box to the end.
      return [prefix, uint32(length), bytes('free'), file.slice(pos + 8, end), file.slice(end), movie]
    }
    throw Error('Missing MP4 movie box')
  }

  // WebM MediaRecorder writes a streaming Segment with unknown length.
  // Place a global Matroska COMMENT tag before its first Cluster.
  function element(id, ...data) {
    const body = new Blob(data)
    if (body.size >= 0x3fff) throw Error('WebM credit too long')
    return new Blob([Uint8Array.from(id), Uint8Array.of(0x40 | (body.size >> 8), body.size), body])
  }
  async function webm(file, text) {
    const header = await read(file, 0, 4096)
    const sizeWidth = (pos) => Math.clz32(header.getUint8(pos)) - 23
    const headerSize = sizeWidth(4)
    let segment = header.getUint8(4) & (0xff >> headerSize)
    for (let i = 1; i < headerSize; i++) segment = segment * 256 + header.getUint8(4 + i)
    segment += 4 + headerSize
    if (header.getUint32(segment) !== 0x18538067) throw Error('Missing WebM segment')
    const start = segment + 4 + sizeWidth(segment + 4)
    const name = element([0x45, 0xa3], 'COMMENT')
    const value = element([0x44, 0x87], text)
    const simple = element([0x67, 0xc8], name, value)
    const targets = element([0x63, 0xc0]) // Empty targets apply to the entire file.
    const tags = element([0x12, 0x54, 0xc3, 0x67], element([0x73, 0x73], targets, simple))
    return [file.slice(0, start), tags, file.slice(start)]
  }

  async function embed(file, text) {
    const parts = await (file.type === 'video/mp4' ? mp4 : webm)(file, text)
    return new Blob(parts, { type: file.type })
  }
  return { embed }
})()
