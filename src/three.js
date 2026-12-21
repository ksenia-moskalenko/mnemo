import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadDisplay } from './display.js'
import { finishRear } from './rear.js'
import { garden } from './garden.js'

const mix = T.MathUtils.lerp
const axis = 0.08305
// HDR studio softboxes reflected in the champagne metal and smoked glass.
function studio(renderer) {
  const width = 512,
    height = 256
  const pixels = new Float32Array(width * height * 4)
  const strips = [
    [0.075, 0.036, 0.72, 0.25, 3],
    [0.168, 0.033, 0.42, 0.24, 1.6],
    [0.301, 0.052, 0.4, 0.45, 1.4],
    [0.39, 0.01, 0.4, 0.63, 5],
    [0.46, 0.082, 0.79, 0.28, 2.6],
    [0.605, 0.024, 0.54, 0.39, 4],
    [0.677, 0.03, 0.76, 0.46, 2],
    [0.72, 0.11, 0.75, 0.15, 3.1],
    [0.812, 0.025, 0.38, 0.28, 2.6],
    [0.888, 0.012, 0.62, 0.48, 7],
    [0.966, 0.075, 0.76, 0.2, 3.8],
  ]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height
      let power = 0.06 + 0.22 * v
      for (const [s, w, t, h, light] of strips) {
        const r = Math.abs((u - s) / w),
          z = Math.abs((v - t) / h)
        if (r < 1 && z < 1) power += light * Math.min(1, 9 * (1 - r), 6 * (1 - z))
      }
      const i = (y * width + x) * 4
      pixels[i] = power
      pixels[i + 1] = power * 0.977
      pixels[i + 2] = power * 0.955
      pixels[i + 3] = 1
    }
  const env = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.FloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.needsUpdate = true
  const generator = new T.PMREMGenerator(renderer)
  const texture = generator.fromEquirectangular(env).texture
  env.dispose()
  generator.dispose()
  return texture
}
async function instrument(renderer, point) {
  const [{ scene: object }, applyDisplay] = await Promise.all([
    new GLTFLoader().loadAsync('./assets/mnemo.glb'),
    loadDisplay(renderer),
  ])
  const scene = new T.Scene()
  scene.environment = studio(renderer)
  scene.environmentIntensity = 0.55
  const root = new T.Group(),
    hinge = new T.Group()
  root.add(hinge)
  scene.add(root)
  const shapes = object.children[0].children.slice()
  for (const part of shapes) {
    if (!part.isMesh) continue
    const name = part.name
    if (['Rear_housing', 'Rounded_bezel', 'Screen_gasket', 'Photograph'].includes(name)) {
      hinge.add(part)
    } else root.add(part)
    if (name === 'Photograph') {
      part.material.map?.dispose()
      part.material.dispose()
      part.material = applyDisplay(part)
    } else {
      if (name === 'Rear_housing') finishRear(part)
      part.geometry = toCreasedNormals(part.geometry, Math.PI * 0.22)
      part.material = part.material.clone()
      if (name === 'Rear_housing') {
        part.material.color.set(0xd0c7b7)
        part.material.roughness = 0.39
      }
      if (name === 'Rounded_bezel') {
        part.material.color.set(0xd9d2cc)
        part.material.roughness = 0.36
        part.material.metalness = 0.22
      }
      if (name === 'Side_module') {
        part.material.metalness = 0.76
        part.material.roughness = 0.23
        part.material.color.set(0x87786c)
      }
      if (name === 'Status_light') part.material = new T.MeshBasicMaterial({ color: 0xe6f1ff })
    }
  }
  scene.add(new T.HemisphereLight(0xfffaf6, 0xb0b2c2, 0.46))
  const key = new T.DirectionalLight(0xfffaf2, 1.2)
  key.position.set(-2.5, 3, 4)
  scene.add(key)
  const camera = new T.PerspectiveCamera(24, 1, 0.01, 10)
  const anchors = [
    new T.Vector3(axis, 0.069, 0.001),
    new T.Vector3(-0.071, -0.032, 0.017),
    new T.Vector3(-0.075, 0.048, -0.0165),
  ]
  return function draw({ W, H, a, b, yaw, selected, compact }, tilt) {
    const width = compact
      ? Math.min(0.84 * W, 0.51 * H)
      : Math.min(W * (0.512 + 0.044 * a - 0.062 * b), H * 0.865)
    const x = compact ? 0.5 - b * 0.032 : 0.454 + a * 0.095 - b * 0.141
    const y = compact ? 0.395 : 0.526
    camera.position.z = 0.019 + (0.19965 * H) / width / (2 * Math.tan((camera.fov * Math.PI) / 360))
    camera.setViewOffset(W, H, W * (0.5 - x), H * (0.5 - y), W, H)
    root.rotation.set(0.064 * a - 0.103 * b, yaw, 0, 'YXZ')
    // The display assembly pivots on the horizontal axis through the
    // centre of the joint. The button and its support stay on the root.
    hinge.rotation.x = -0.56 * tilt
    renderer.render(scene, camera)
    const spot = anchors[selected].clone()
    const parent = selected === 0 ? root : hinge
    parent.localToWorld(spot).project(camera)
    point.style.left = (1 + spot.x) * 50 + '%'
    point.style.top = (1 - spot.y) * 50 + '%'
  }
}

export async function createScene(world, viewer, point) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL 2 недоступен')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  canvas.setAttribute('aria-hidden', 'true')
  const [snow, device] = await Promise.all([garden(renderer), instrument(renderer, point)])
  let inside = false,
    showcase = false,
    reduced = false,
    size,
    pose,
    raf = 0,
    last = 0,
    elapsed = 0
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    tilt = 0
  let lastPose
  function schedule() {
    if (!raf && (inside || showcase) && !document.hidden) raf = requestAnimationFrame(tick)
  }
  function tick(now) {
    raf = 0
    if (!inside && !showcase) return
    const dt = Math.min((now - last) * 0.001, 0.16)
    last = now
    const { W, H } = pose
    // Reserve the higher resolution for the product, which only renders
    // on interaction. Keep the continuously animated garden's existing cap.
    const pixelRatio = inside
      ? Math.min(devicePixelRatio, 1.75, Math.sqrt(2600000 / (W * H)))
      : Math.min(devicePixelRatio, 3, Math.sqrt(5600000 / (W * H)))
    const nextSize = [W, H, pixelRatio].join('/')
    if (size !== nextSize) {
      renderer.setDrawingBufferSize(W, H, pixelRatio)
      size = nextSize
    }
    if (inside) {
      if (canvas.parentNode !== world) world.append(canvas)
      lastPose = null
      const fraction = reduced ? 1 : 1 - Math.exp(-dt * 6.4)
      x = mix(x, tx, fraction)
      y = mix(y, ty, fraction)
      if (!reduced) elapsed += dt
      snow(W, H, x, y, elapsed, pixelRatio)
      if (!reduced) schedule()
    } else {
      if (canvas.parentNode !== viewer) viewer.append(canvas)
      viewer.querySelector('.backup').hidden = true
      const key = [size, pose.yaw, pose.tilt].join('/')
      if (key === lastPose && tilt === pose.tilt) return
      lastPose = key
      tilt = mix(tilt, pose.tilt, reduced ? 1 : 1 - Math.exp(-dt * 7))
      if (Math.abs(tilt - pose.tilt) < 0.002) tilt = pose.tilt
      device(pose, tilt)
      if (tilt !== pose.tilt) schedule()
    }
  }
  document.addEventListener('visibilitychange', schedule)
  return {
    look(u, v) {
      tx = u
      ty = v
      schedule()
    },
    update(inWorld, inModel, state, quiet) {
      inside = inWorld
      showcase = inModel
      pose = state
      reduced = quiet
      schedule()
    },
  }
}
