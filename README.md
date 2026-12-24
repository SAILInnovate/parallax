# Parallax

[**Try Parallax in your browser**](https://sailinnovate.github.io/parallax/)

I wanted to see what would happen if I could move a camera after taking a picture.

Parallax estimates depth from a still image and turns it into a point cloud you can rotate in the browser. Look just behind the robot. The gap in the floor is where the robot blocked the view.

![An AI-generated inspection robot scene, the rotated point cloud and a relative depth view](assets/preview.jpg)

## Try it locally

From the repository root, run the following command and open [localhost](http://127.0.0.1:8080/).

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

The weights and browser runtime are included. The viewer can run offline through the local server. There is no build step or API key.

- **Choose image** loads a local picture. **Use camera** asks for permission and captures a single frame. Portrait works best because the viewer takes a central 4:5 crop.
- Drag or use the arrow keys to orbit. Scroll to zoom. Choose **Show depth** to see a relative near-to-far colour scale.
- **Record 16-second clip** plays and records the camera move for the current image. Keep the tab visible. Click **Save video** afterwards. Format and frame rate depend on browser support and device performance.
- **Reset** restores the bundled example.

## Inside the experiment

1. [app.js](app.js) handles input, interaction and recording. Your pictures and camera frames stay in the browser. The included example uses an AI-generated still and a cached depth map for instant playback.
2. [infer.js](infer.js) runs Depth Anything V2 Small with ONNX Runtime Web. Each new input is sampled at 518 × 644. The output is clipped at the 0.3rd and 99.7th percentiles and normalised per image.
3. [cloud.js](cloud.js) maps relative inverse depth to display depth, back-projects the samples through a virtual pinhole camera, and renders 333,592 points with a software depth buffer. The orange-and-blue rendering is stylised. The final false-colour view shows relative proximity.

One image gives no observations of hidden surfaces. Some edges stretch or break apart. The focal length and depth scale are display choices. This experiment cannot measure clearances, certify free space or guide a robot.

## Reproduce the sample

Choose `assets/robot.png` through the upload control to recompute the depth in your browser. The bundled `assets/map.bin` stores 518 × 644 little-endian unsigned 16-bit values in row-major order. Minor differences are expected across image resamplers. Run `node check.cjs` to verify the bundled assets and projection maths.

## Credits and licensing

Built by [Charles Charles-Fredrick](https://sail.care). The project code is [MIT licensed](LICENSE). The SAIL name and logo identify the original project. Please replace the logo when branding your own version.

- [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2) by Lihe Yang and collaborators. The bundled model is the [quantised ONNX Community export of Small](https://huggingface.co/onnx-community/depth-anything-v2-small/blob/main/onnx/model_quantized.onnx), used under [Apache 2.0](licenses/Apache-2.0.txt).
- [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0) by Microsoft, [MIT](licenses/onnxruntime.txt). See [third-party notices](licenses/ThirdPartyNotices.txt).
- The robot scene was generated with OpenAI image generation. It depicts a fictional test scene. The point cloud comes from running the depth model on that image.
