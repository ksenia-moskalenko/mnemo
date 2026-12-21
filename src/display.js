import * as T from 'three'

// Rasterize the original vector once. The transparent border keeps the edges
// clear when the sampler clamps outside the wordmark.
export async function displayMaterial(renderer) {
  const logo = new Image()
  logo.src = './assets/mnemo.svg'
  const [background] = await Promise.all([
    new T.TextureLoader().loadAsync('./assets/display.webp'),
    logo.decode(),
  ])
  background.flipY = false
  background.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const displayAspect = 141.35 / 98.45
  const mask = document.createElement('canvas')
  mask.width = 1536
  mask.height = 320
  mask.getContext('2d').drawImage(logo, 48, 30, 1440, 259)
  const ink = new T.CanvasTexture(mask)
  ink.flipY = false
  ink.anisotropy = background.anisotropy

  return new T.ShaderMaterial({
    uniforms: {
      background: { value: background },
      cropWidth: { value: displayAspect * background.image.height / background.image.width },
      ink: { value: ink },
      // Allow for the transparent padding around the vector artwork.
      logoWidth: { value: 0.745 * mask.width / 1440 },
      logoAspect: { value: mask.width / mask.height / displayAspect },
      turn: { value: 0 },
    },
    vertexShader: `
      varying vec2 screenUV;
      void main() {
        screenUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 screenUV;
      uniform sampler2D background;
      uniform float cropWidth;
      uniform sampler2D ink;
      uniform float logoWidth;
      uniform float logoAspect;
      uniform float turn;

      void main() {
        // Use the extra width of the landscape artwork for subtle parallax.
        // Both textures use the GLB's top-left origin and display-space RGB.
        vec2 uv = screenUV;
        uv.x = .5 + (uv.x - .5) * cropWidth + .04 * turn;
        vec3 rgb = texture2D(background, uv).rgb;

        vec2 logoUV = (screenUV - vec2(.49, .485)) * vec2(1., logoAspect) / logoWidth + .5;
        float mark = texture2D(ink, logoUV).a;
        // Coarser mip levels can otherwise repeat the edge of a glyph.
        if (any(greaterThan(abs(logoUV - .5), vec2(.5)))) mark = 0.;
        gl_FragColor = vec4(mix(rgb, vec3(1.), mark), 1.);
      }
    `,
  })
}
