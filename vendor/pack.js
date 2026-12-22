// Run with Node 22+ and the source directory described in README.md.
// Classic scripts and Blob URLs work from file:// as well as the local server.
const { readFileSync, writeFileSync, copyFileSync } = require('node:fs')
const { join } = require('node:path')
const { gzipSync } = require('node:zlib')

const input = process.argv[2]
const lib = 'node_modules/@mediapipe/tasks-vision/'
const read = (file) => readFileSync(join(input, file))
const pack = (file) => gzipSync(read(file), { level: 9 }).toString('base64')
const license = '// Google MediaPipe · Apache-2.0 · see vendor/LICENSE and vendor/README.md\n'
const bundle = read(lib + 'vision_bundle.cjs')
  .toString()
  .split('//# sourceMappingURL')[0]
const loader = read(lib + 'wasm/vision_wasm_internal.js').toString()
writeFileSync(
  join(__dirname, 'vision.js'),
  license +
    `
globalThis.PortraitVision = (() => {
  const exports = {}
  ${bundle}
  return exports
})()
globalThis.PortraitVision.loader = ${JSON.stringify(loader)}
globalThis.PortraitVision.wasm = "${pack(lib + 'wasm/vision_wasm_internal.wasm')}"
globalThis.PortraitVision.landmarks = "${pack('face.task')}"
`,
)
writeFileSync(
  join(__dirname, 'selfie.js'),
  license + `globalThis.PortraitVision.selfie = "${pack('selfie.tflite')}"\n`,
)
copyFileSync(join(input, 'LICENSE'), join(__dirname, 'LICENSE'))
