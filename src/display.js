import * as T from 'three'

// Rasterize the original vector once. The transparent border keeps the edges
// clear when the sampler clamps outside the wordmark.
export async function displayMaterial(renderer) {
  const logo = new Image()
  logo.src = './assets/mnemo.svg'
  await logo.decode()
  const mask = document.createElement('canvas')
  mask.width = 1536
  mask.height = 320
  mask.getContext('2d').drawImage(logo, 48, 30, 1440, 259)
  const ink = new T.CanvasTexture(mask)
  ink.flipY = false
  ink.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

  return new T.ShaderMaterial({
    uniforms: {
      ink: { value: ink },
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
      uniform sampler2D ink;
      uniform float turn;

      // Soft radial beams with a narrow luminous core and fine streaks.
      float beam(vec2 p, vec2 focus) {
        vec2 ray = normalize(focus);
        float along = dot(p, ray);
        float across = dot(p, vec2(-ray.y, ray.x));
        float spread = across / max(.15, along);
        float offset = along - length(focus);
        float grain = 1. + .052*sin(93.*spread) + .031*sin(162.*spread + .9)
                         + .022*sin(337.*spread + 1.7);
        vec3 light = exp(-spread*spread*vec3(5., 30., 180.)
                         -offset*offset*vec3(2., 5., 19.));
        return dot(light, vec3(.32, .37, .31)) * grain * smoothstep(.05, .46, along);
      }

      void main() {
        // GLB UVs start at the upper left. Compensate for the display aspect
        // ratio so the logo stays true to its proportions through the hinge.
        vec2 p = (screenUV - .5) * vec2(2.872, 2.);
        vec2 logoUV = p / vec2(1.67, .348) + .5;
        float mark = texture2D(ink, logoUV).a;
        // Coarser mip levels can otherwise repeat the edge of a glyph.
        if (any(greaterThan(abs(logoUV - .5), vec2(.5)))) mark = 0.;
        vec2 q = p - vec2(.075, -.025) * turn;
        vec3 rgb = vec3(.042, .049, .080);
        rgb += vec3(.63, .60, .97) * beam(q, vec2(-.79, -.56 + .095*turn));
        rgb += vec3(.79, .88, 1.) * beam(q, vec2(.93 - .17*turn, -.68));
        rgb += vec3(.69, .80, 1.) * beam(q, vec2(-.85, .50 + .10*turn));
        rgb += vec3(.86, .60, .81) * beam(q, vec2(.85, .47 - .09*turn));
        rgb += vec3(.23, .20, .38) * beam(q, vec2(.56, .86));
        // Both the palette and the logo are authored in display (sRGB) space.
        gl_FragColor = vec4(mix(rgb, vec3(1.), mark), 1.);
      }
    `,
  })
}
