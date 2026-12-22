# On-device face processing

The files in this directory include Google MediaPipe code and model weights under the [Apache License 2.0](LICENSE).

- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.22-rc.20250304) version 0.10.22-rc.20250304, CommonJS browser bundle and SIMD WebAssembly runtime
- [Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) float16, version 1
- [Selfie Multiclass Image Segmenter](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass) 256 × 256 float32, version 1

`pack.js` wraps the CommonJS exports, embeds the loader and gzip/base64 encodes the binaries in classic scripts for offline use from file URLs. The models are unchanged. The app loads the scripts only when the editor needs them.

To regenerate from the project root, with Node 22+ and npm installed, run the following commands.

```sh
input=$(mktemp -d)
npm install --prefix "$input" --ignore-scripts @mediapipe/tasks-vision@0.10.22-rc.20250304
curl -fL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task -o "$input/face.task"
curl -fL https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite -o "$input/selfie.tflite"
curl -fL https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/LICENSE -o "$input/LICENSE"
node vendor/pack.js "$input"
```

## Video export

[mp4-muxer 5.2.2](https://www.npmjs.com/package/mp4-muxer/v/5.2.2) packages WebCodecs output in the browser under the [MIT license](mp4-muxer.LICENSE). The static bundle works from disk and on GitHub Pages. To regenerate it from the project root, run the following commands.

```sh
input=$(mktemp -d)
npm install --prefix "$input" --ignore-scripts mp4-muxer@5.2.2 esbuild@0.25.12
cp "$input/node_modules/mp4-muxer/LICENSE" vendor/mp4-muxer.LICENSE
"$input/node_modules/.bin/esbuild" "$input/node_modules/mp4-muxer/build/mp4-muxer.js" --minify \
  --banner:js='/*! mp4-muxer 5.2.2 | Copyright (c) 2023 Vanilagy | MIT license in mp4-muxer.LICENSE */' \
  --outfile=vendor/mp4-muxer.js
```
