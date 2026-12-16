import * as T from 'three'

// Coordinates follow the 1536 × 1024 winter photograph. Mask edges run through
// dark gaps between branches to hide the small amount of uncovered background.
const branches = `M0 0H1536V1024H1385L1324 928L1208 803L1080 768L965 706
L756 488L688 539L538 556L353 646L234 680L0 666Z`
const gap = 'M876 415 L1080 296 L1154 386 L1220 564 L1185 620 L1086 594Z'
const person =
  'M534 1024 L516 912 Q524 734 565 688 Q573 560 650 573 Q713 562 730 691 Q834 706 826 915 L781 1024Z'

function depthMasks(photo) {
  const mask = document.createElement('canvas')
  mask.width = 1536
  mask.height = 1024
  const ctx = mask.getContext('2d')
  const layer = (shape, alpha) => {
    ctx.clearRect(0, 0, 1536, 1024)
    ctx.filter = 'blur(8px)'
    ctx.fillStyle = '#fff'
    ctx.fill(new Path2D(shape), 'evenodd')
    ctx.filter = 'none'
    const layer = document.createElement('canvas')
    layer.width = 1536
    layer.height = 1024
    const c = layer.getContext('2d')
    c.drawImage(photo, 0, 0)
    c.globalCompositeOperation = 'destination-in'
    c.drawImage(mask, 0, 0)
    alpha.globalCompositeOperation = 'destination-out'
    alpha.drawImage(mask, 0, 0)
    return layer
  }
  const distant = document.createElement('canvas')
  distant.width = 1536
  distant.height = 1024
  const c = distant.getContext('2d')
  c.drawImage(photo, 0, 0)
  const tree = layer(branches + ' ' + gap, c)
  const portrait = layer(person, c)
  c.globalCompositeOperation = 'destination-over'
  c.fillStyle = '#060709'
  c.fillRect(0, 0, 1536, 1024)
  return [distant, portrait, tree]
}
function snowfall() {
  const amount = 1350
  const coords = new Float32Array(amount * 3)
  const randoms = new Float32Array(amount)
  for (let i = 0; i < amount; i++) {
    const z = 0.55 + Math.random() * 7.6
    coords.set([(Math.random() - 0.5) * z * 3.2, Math.random(), -z], i * 3)
    randoms[i] = Math.random()
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(coords, 3))
  geo.setAttribute('seed', new T.BufferAttribute(randoms, 1))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, scale: { value: 1 } },
    vertexShader: `
      attribute float seed;
      uniform float clock, scale;
      varying float light, blur;
      void main(){
        vec3 p = position;
        float d = -p.z;
        float t = clock * (0.6 + seed);
        p.x += .082*sin(t*.81+seed*56.) + .02*cos(2.15*t+position.y*30.) + .13*sin(t*.33);
        p.y = (fract(p.y-t*.17/d)-.5)*1.38*d;
        float size = (2.2+9.*seed*seed) / d;
        blur = 1.-smoothstep(.6,2.,d);
        gl_PointSize=clamp(scale*size*(1.+blur*.75),1.25,42.);
        light = (.31+.58*seed) * (1.-blur*.67) * (1.0-.35*smoothstep(4.,8.,d));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float light, blur;
      void main(){
        vec2 xy=gl_PointCoord-.5;
        float radius=length(xy*vec2(1.06,.97));
        float alpha=(1.-smoothstep(.21-.2*blur,.5,radius))*light;
        gl_FragColor=vec4(.85,.91,1.,alpha);
      }`,
  })
  const points = new T.Points(geo, material)
  points.frustumCulled = false
  points.renderOrder = 10
  return points
}
export async function garden(renderer) {
  const source = new Image()
  source.src = './assets/night.webp'
  await source.decode()
  const scene = new T.Scene()
  scene.background = new T.Color(0x050709)
  const camera = new T.PerspectiveCamera(53.13, 1, 0.03, 18)
  const geometry = new T.PlaneGeometry(1.5, 1, 96, 64)
  const depth = [8.3, 5, 3.1]
  const layers = depthMasks(source).map((image, i) => {
    const texture = new T.CanvasTexture(image)
    texture.colorSpace = T.SRGBColorSpace
    const surface = new T.Mesh(
      geometry.clone(),
      new T.MeshBasicMaterial({
        map: texture,
        transparent: i !== 0,
        alphaTest: 0.38,
      }),
    )
    // Reproject onto the curved canopy, portrait and sloping ground. Multiplying
    // both lateral coordinates by Z keeps the original photo at the rest pose.
    const position = surface.geometry.attributes.position
    for (let j = 0; j < position.count; j++) {
      const u = position.getX(j),
        v = position.getY(j)
      let z = depth[i]
      if (i === 0) z -= Math.max(0, -v - 0.27) * 13
      if (i === 2) z += u * 0.74 + v * 0.88 + Math.sin(u * 7 + v * 4) * 0.16
      position.setXYZ(j, u * z, v * z, -z)
    }
    surface.renderOrder = i
    scene.add(surface)
    return surface
  })
  const snow = snowfall()
  scene.add(snow)
  let previousSize = ''
  return (w, h, x, y, time, ratio) => {
    const aspect = w / h
    if (previousSize !== w + 'x' + h) {
      camera.aspect = aspect
      const fit = Math.max(1, aspect / 1.5) * 1.13
      for (const layer of layers) layer.scale.set(fit, fit, 1)
      camera.setViewOffset(w, h, -Math.max(0, fit * 1.5 * h - w) * 0.078, (fit - 1) * h * 0.14, w, h)
      snow.material.uniforms.scale.value = ratio * Math.max(0.72, h / 910)
      previousSize = w + 'x' + h
    }
    camera.position.set(
      x * 0.27 + Math.sin(time * 0.36) * 0.016,
      -y * 0.164 + Math.sin(time * 0.47) * 0.009,
      0.018 * Math.sin(time * 0.48),
    )
    camera.lookAt(x * (aspect < 1 ? 0.39 : 0.08), -y * 0.054, -5.4)
    snow.material.uniforms.clock.value = time
    renderer.render(scene, camera)
  }
}
