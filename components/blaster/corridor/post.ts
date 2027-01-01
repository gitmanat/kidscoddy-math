export async function createPost({ THREE, renderer, scene, cam, el, resize }: any) {
      const { EffectComposer } = await import('three/examples/jsm/postprocessing/EffectComposer.js')
      const { RenderPass } = await import('three/examples/jsm/postprocessing/RenderPass.js')
      const { UnrealBloomPass } = await import('three/examples/jsm/postprocessing/UnrealBloomPass.js')
      const { OutputPass } = await import('three/examples/jsm/postprocessing/OutputPass.js')
      const { ShaderPass } = await import('three/examples/jsm/postprocessing/ShaderPass.js')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 0.8
      scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.35
      const composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, cam))
      const bloom = new UnrealBloomPass(new THREE.Vector2(el.clientWidth, el.clientHeight), 0.35, 0.35, 0.88)
      composer.addPass(bloom)
      composer.addPass(new OutputPass())
      const lens = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 }, punch: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform float time, hurt, punch; varying vec2 vUv;
          void main(){
            vec2 d = vUv - 0.5;
            float r = dot(d, d);
            vec2 shift = d * (0.002 * r + 0.018 * hurt + punch * (0.008 + 0.05 * r));
            vec3 c = vec3(texture2D(tDiffuse, vUv + shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - shift).b);
            c = (c - 0.5) * 1.08 + 0.5;
            c *= 1.0 - smoothstep(0.12, 0.55, r) * 0.6;
            c = mix(c, vec3(0.5, 0.02, 0.04), hurt * smoothstep(0.05, 0.4, r));
            c += (fract(sin(dot(vUv + fract(time), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.028;
            gl_FragColor = vec4(c, 1.0);
          }`,
      })
      composer.addPass(lens)
      const fit = () => { resize(); composer.setSize(el.clientWidth, el.clientHeight) }
      fit()
      return { composer, bloom, lens, fit }
}
