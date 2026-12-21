import * as T from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'

// Keep the original SVG outlines as geometry. The GPU covers the edges at
// the resolution of the final view, even when the glass is seen obliquely.
function wordmark(paths, bounds) {
  const geometry = new T.ShapeGeometry(
    paths.flatMap((path) => SVGLoader.createShapes(path)),
    16,
  )
  geometry.center()
  geometry.computeBoundingBox()
  const { x: width, y: height } = bounds.getSize(new T.Vector3())
  const scale = (0.745 * width) / geometry.boundingBox.getSize(new T.Vector3()).x
  geometry.scale(scale, -scale, 1)
  const mark = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  bounds.getCenter(mark.position)
  mark.position.x -= 0.01 * width
  mark.position.y += 0.015 * height
  return mark
}

export async function loadDisplay(renderer) {
  const [background, { paths }] = await Promise.all([
    new T.TextureLoader().loadAsync('./assets/display.webp'),
    new SVGLoader().loadAsync('./assets/mnemo.svg'),
  ])
  background.flipY = false
  background.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  return (screen) => {
    screen.geometry.computeBoundingBox()
    const bounds = screen.geometry.boundingBox
    screen.add(wordmark(paths, bounds))
    const { x, y } = bounds.getSize(new T.Vector3())
    return new T.ShaderMaterial({
      uniforms: {
        background: { value: background },
        cropWidth: { value: ((x / y) * background.image.height) / background.image.width },
        panelSize: { value: new T.Vector2(x, y) },
      },
      vertexShader: `
        varying vec2 screenUV;
        varying vec3 eye;
        varying vec3 normalView;
        void main() {
          screenUV = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          eye = -mv.xyz;
          normalView = normalMatrix * vec3(0., 0., 1.);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 screenUV;
        varying vec3 eye;
        varying vec3 normalView;
        uniform sampler2D background;
        uniform float cropWidth;
        uniform vec2 panelSize;

        // Distance in metres from the inside edge of the rounded glass.
        float inset(vec2 uv) {
          const float radius = .00825;
          vec2 q = (abs(uv - .5) - .5) * panelSize + radius;
          return radius - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
        }

        void main() {
          vec3 N = normalize(normalView);
          vec3 V = normalize(eye);
          vec3 R = reflect(-V, N);
          float angle = 1. - clamp(dot(V, N), 0., 1.);
          float fresnel = .035 + .965 * pow(angle, 5.);
          float edge = inset(screenUV);

          // Preserve the dark points of the artwork and lift the midtones.
          vec2 uv = screenUV;
          uv.x = .5 + (uv.x - .5) * cropWidth + .08 * N.x * N.z;
          vec3 rgb = texture2D(background, uv).rgb;
          float luma = dot(rgb, vec3(.213, .715, .072));
          rgb = max(mix(vec3(luma), rgb, 1.18), 0.);
          rgb *= 1. + .46 * (1. - rgb);
          rgb *= smoothstep(.00035, .0011, edge);

          // Reflections of the studio softboxes and polished edge. Work in
          // linear light for the glass so black stays deep and whites hold.
          float reflection = smoothstep(.018, .16, R.y - .32 * R.x)
                           + smoothstep(.13, .32, R.y + .34 * R.x);
          float rim = (edge - .00042) / .00024;
          float bevel = exp(-rim * rim);
          vec3 glass = vec3(.80, .89, 1.) * (.018 + .47 * reflection + 2.4 * bevel);
          vec3 light = mix(pow(rgb, vec3(2.2)), glass, fresnel);
          gl_FragColor = vec4(pow(light, vec3(1. / 2.2)), 1.);
        }
      `,
    })
  }
}
