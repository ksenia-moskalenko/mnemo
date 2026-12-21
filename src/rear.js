import * as T from 'three'

// Work in millimetres, looking at the back of the frame. Every outline has a
// matching inset so the cut catches the studio lights along its bevel.
function letters(inset) {
  const x = 6.25 - inset,
    y = 3.45 - inset,
    w = 1.08 - 2 * inset
  const glyph = (offset, pts) => pts.map(([u, v]) => new T.Vector2(offset + u, 3.6 + v))
  const m = (offset) =>
    glyph(offset, [
      [-x, -y],
      [-x, y],
      [-x + w, y],
      [0, -0.6 + inset],
      [x - w, y],
      [x, y],
      [x, -y],
      [x - w, -y],
      [x - w, y - w * 1.28],
      [0, -0.6 + inset - w * 1.28],
      [-x + w, y - w * 1.28],
      [-x + w, -y],
    ])
  const h = glyph(-16, [
    [-x, -y],
    [-x, y],
    [-x + w, y],
    [-x + w, w / 2],
    [x - w, w / 2],
    [x - w, y],
    [x, y],
    [x, -y],
    [x - w, -y],
    [x - w, -w / 2],
    [-x + w, -w / 2],
    [-x + w, -y],
  ])
  const e = glyph(0, [
    [-x, -y],
    [-x, y],
    [x, y],
    [x, y - w],
    [-x + w, y - w],
    [-x + w, w / 2],
    [x - 1, w / 2],
    [x - 1, -w / 2],
    [-x + w, -w / 2],
    [-x + w, -y + w],
    [x, -y + w],
    [x, -y],
  ])
  return [m(-32), h, e, m(16), oval(32, 3.6, x + 0.25, y + 0.15)]
}
function oval(x, y, rx, ry) {
  return new T.EllipseCurve(x, y, rx, ry, 0, 2 * Math.PI).getPoints(rx > 2 ? 48 : 24).slice(0, -1)
}

// Fine satin finish in panel coordinates, with mipmaps to soften the
// reflections when the panel is small or viewed almost edge-on.
function satin(mesh) {
  const samples = new Uint8Array(256 * 256 * 4)
  let seed = 19
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < samples.length; i += 4) {
    samples[i] = 128 + 9 * (random() - 0.5)
    samples[i + 1] = 128 + 9 * (random() - 0.5)
    samples[i + 2] = samples[i + 3] = 255
  }
  const map = new T.DataTexture(samples, 256, 256)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  mesh.material.normalMap = map
  const { position, normal } = mesh.geometry.attributes
  const uv = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i)
    uv.push(x / 48, y / 48)
    normal.setXYZ(i, x * 0.00035, y * 0.00165, 1)
  }
  mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
}

export function finishRear(part) {
  const shell = part.geometry
  shell.computeBoundingBox()
  const center = shell.boundingBox.getCenter(new T.Vector3())
  const z = shell.boundingBox.min.z
  const pos = shell.attributes.position
  const onBack = (i) => pos.getZ(i) === z
  // Keep the original shoulder and sides. Replace only the flat cap,
  // using the exact perimeter of the GLB so the join stays closed.
  const outline = []
  for (let i = 0; i < pos.count; ++i) {
    if (onBack(i)) outline.push(new T.Vector2((center.x - pos.getX(i)) * 1000, pos.getY(i) * 1000))
  }
  const keep = []
  const indices = shell.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    if (!(onBack(a) && onBack(b) && onBack(c))) keep.push(a, b, c)
  }
  shell.setIndex(keep)

  const panel = new T.Group()
  panel.position.set(center.x, 0, z)
  panel.rotation.y = Math.PI
  panel.scale.setScalar(0.001)
  part.add(panel)
  const face = [],
    bevels = [],
    engraving = [],
    vents = []
  const vertex = (out, p, depth) => out.push(p.x, p.y, -depth)
  function fill(out, border, holes = [], depth = 0) {
    const triangles = T.ShapeUtils.triangulateShape(border, holes)
    const points = border.concat(...holes)
    for (const tri of triangles) for (const i of tri) vertex(out, points[i], depth)
  }
  function bevel(top, bottom, depth, island = false) {
    const reverse = T.ShapeUtils.isClockWise(top) !== island
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length
      const [a, b] = reverse ? [j, i] : [i, j]
      vertex(bevels, top[a], 0)
      vertex(bevels, top[b], 0)
      vertex(bevels, bottom[b], depth)
      vertex(bevels, top[a], 0)
      vertex(bevels, bottom[b], depth)
      vertex(bevels, bottom[a], depth)
    }
  }

  const rims = letters(0),
    beds = letters(0.23)
  const island = oval(32, 3.6, 5.42, 2.52)
  const inner = oval(32, 3.6, 5.65, 2.75)
  fill(face, island)
  bevel(island, inner, 0.24, true)
  rims.forEach((rim, i) => {
    bevel(rim, beds[i], 0.24)
    fill(engraving, beds[i], i === 4 ? [inner] : [], 0.24)
  })
  for (let i = -7; i <= 7; ++i) {
    const rim = oval(i * 3.95, -49.5, 0.94, 0.94)
    const bore = oval(i * 3.95, -49.5, 0.72, 0.72)
    rims.push(rim)
    bevel(rim, bore, 0.24)
    fill(vents, bore, [], 0.24)
  }
  fill(face, outline, rims)

  function layer(positions, color, metalness, roughness) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, metalness, roughness }))
    panel.add(mesh)
    return mesh
  }
  satin(layer(face, 0xdbc7b5, 0.73, 0.51))
  layer(bevels, 0xffe4bf, 0.94, 0.22)
  layer(engraving, 0x78533b, 0.75, 0.38)
  layer(vents, 0x231712, 0.4, 0.8)
}
