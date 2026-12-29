(() => {
  const loadingScreen = document.getElementById('loadingScreen');
  const loadingMessage = document.getElementById('loadingMessage');
  const loadingRetry = document.getElementById('loadingRetry');
  let sceneReady = false, playerLoaded = false, rivalsLoaded = 0;
  let playerLoadError = false, rivalLoadError = false;
  function refreshLoadingScreen() {
    const failed = playerLoadError || rivalLoadError;
    const ready = sceneReady && playerLoaded && rivalsLoaded === 5 && !failed;
    loadingScreen.hidden = ready;
    startBtn.disabled = !ready;
    loadingRetry.hidden = !failed;
    loadingScreen.classList.toggle('load-error', failed);
    loadingMessage.textContent = failed ? 'A required asset failed to load. Please retry.' :
      !sceneReady ? 'Preparing race scene…' :
      !playerLoaded ? 'Loading selected vehicle…' : `Loading rivals… ${rivalsLoaded}/5`;
    if (ready) clearTimeout(window.loadingWatchdog);
  }
  // Restore the local, scrolling highway used before the circuit renderer.
  const ApexCircuit={
    length:2000,
    gridSlots:[{z:-9,lane:4.6},{z:-14,lane:-4.6},{z:-19,lane:0},
      {z:-24,lane:4.6},{z:-29,lane:-4.6}],
    frame:()=>({p:{y:0}}),
    turn:()=>0,
    mapParticle:(x,y,z,out)=>out.set(x,y,z)
  };
  // DOM References
  const container = document.getElementById('sceneContainer');
  const speedVignette = document.getElementById('speedVignette');
  const posVal = document.getElementById('posVal');
  const timeVal = document.getElementById('timeVal');
  const distVal = document.getElementById('distVal');
  const scoreVal = document.getElementById('scoreVal');
  const bestVal = document.getElementById('bestVal');
  const gearVal = document.getElementById('gearVal');
  const speedVal = document.getElementById('speedVal');
  const rpmFill = document.getElementById('rpmFill');
  const nitroFill = document.getElementById('nitroFill');
  const tickGroup = document.getElementById('tachTicks');
  const svgNS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i <= 32; i++) {
    const angle = (150 + i * 7.5) * Math.PI / 180;
    const major = i % 4 === 0;
    const point = r => [120 + Math.cos(angle)*r, 106 + Math.sin(angle)*r];
    const a = point(major ? 76 : 80), b = point(85);
    const tick = document.createElementNS(svgNS, 'line');
    for (const [key, value] of Object.entries({x1:a[0], y1:a[1], x2:b[0], y2:b[1]})) {
      tick.setAttribute(key, value);
    }
    tick.setAttribute('class', i >= 28 ? 'tick redline' : major ? 'tick major' : 'tick');
    tickGroup.append(tick);
    if (major) {
      const label = document.createElementNS(svgNS, 'text');
      const p = point(65);
      label.setAttribute('x', p[0]);
      label.setAttribute('y', p[1]);
      label.setAttribute('class', 'tick-label');
      label.textContent = String(i / 4);
      tickGroup.append(label);
    }
  }
  function setTachRpm(ratio) {
    rpmFill.style.strokeDashoffset = String(100 * (1 - Math.max(0, Math.min(1, ratio))));
  }

  const camBtn = document.getElementById('camBtn');
  const camLabel = document.getElementById('camLabel');
  const weatherBtn = document.getElementById('weatherBtn');
  const weatherLabel = document.getElementById('weatherLabel');
  const transBtn = document.getElementById('transBtn');
  const transLabel = document.getElementById('transLabel');
  const settingsBtn = document.getElementById('settingsBtn');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const settingsPanel = document.getElementById('settingsPanel');
  const soundBtn = document.getElementById('soundBtn');
  const minimapCanvas = document.getElementById('minimapCanvas');
  const minimapCtx = minimapCanvas.getContext('2d');
  const badgeAbs = document.getElementById('badgeAbs');
  const badgeTc = document.getElementById('badgeTc');
  const chkAbs = document.getElementById('chkAbs');
  const chkTc = document.getElementById('chkTc');
  const allowOffTrack = document.getElementById('allowOffTrack');

  const qualitySelect = document.getElementById('qualitySelect');
  const speedBlurToggle = document.getElementById('speedBlur');
  const weatherSelect = document.getElementById('weatherSelect');
  const terrainSelect = document.getElementById('terrainSelect');
  let terrainMode = 'country';
  try {
    const saved = localStorage.getItem('apexTerrain');
    if (['city', 'country', 'forest'].includes(saved)) terrainMode = saved;
  } catch (_) {}
  terrainSelect.value = terrainMode;
  function updateSetupDescriptions() {
    const terrainText={city:'Street circuit',country:'Country circuit',forest:'Woodland circuit',
      grandprix:'F1-style race venue'};
    const qualityText={cinematic:'Full effects',ultra:'High detail',high:'Shadows & reflections',
      medium:'Balanced rendering',low:'Maximum FPS'};
    document.getElementById('terrainDescription').textContent=terrainText[terrainSelect.value] || '';
    document.getElementById('qualityDescription').textContent=qualityText[qualitySelect.value] || '';
  }
  terrainSelect.addEventListener('change',updateSetupDescriptions);
  qualitySelect.addEventListener('change',updateSetupDescriptions);
  updateSetupDescriptions();
  const volMaster = document.getElementById('volMaster');
  const volEngine = document.getElementById('volEngine');
  const volSfx = document.getElementById('volSfx');
  const volEnv = document.getElementById('volEnv');
  const volMasterTxt = document.getElementById('volMasterTxt');
  const volEngineTxt = document.getElementById('volEngineTxt');
  const volSfxTxt = document.getElementById('volSfxTxt');
  const volEnvTxt = document.getElementById('volEnvTxt');

  const countdownOverlay = document.getElementById('countdownOverlay');
  const startOverlay = document.getElementById('startOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const finishBanner = document.getElementById('finishBanner');
  const finishStandings = document.getElementById('finishStandings');
  const crashTitle = gameOverOverlay.querySelector('.crash-title');
  const finalScore = document.getElementById('finalScore');
  const finalTime = document.getElementById('finalTime');
  const finalTopSpeed = document.getElementById('finalTopSpeed');
  const finalBest = document.getElementById('finalBest');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const garageBtn = document.getElementById('garageBtn');
  const carSelect = document.getElementById('carSelect');
  const carPreviewName = document.getElementById('carPreviewName');
  const prevCarBtn = document.getElementById('prevCarBtn');
  const nextCarBtn = document.getElementById('nextCarBtn');

  // Three.js Renderer & Scene
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x9fc2e6, 0.0024);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.15, 900);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.outputEncoding = THREE.sRGBEncoding;
  container.appendChild(renderer.domElement);

  let composer = null;
  let bloomPass = null;
  let motionBlurPass = null;
  let bloomEnabled = true;
  let nextShadowUpdate = 0;
  let shadowInterval = 50;
  let detailBudget = 0;
  let bloomScale = .6;

  const RadialMotionBlurShader = {
    uniforms: {
      tDiffuse: { value: null },
      uStrength: { value: 0.0 },
      uInvResolution: { value: new THREE.Vector2(1,1) },
      uAA: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uStrength;
      uniform vec2 uInvResolution;
      uniform float uAA;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        if (uAA > 0.5) {
          vec2 px = uInvResolution;
          vec3 nw = texture2D(tDiffuse,vUv+vec2(-px.x,px.y)).rgb;
          vec3 ne = texture2D(tDiffuse,vUv+px).rgb;
          vec3 sw = texture2D(tDiffuse,vUv-px).rgb;
          vec3 se = texture2D(tDiffuse,vUv+vec2(px.x,-px.y)).rgb;
          vec3 l = vec3(.299,.587,.114);
          float a=dot(nw,l), b=dot(ne,l), c=dot(sw,l), d=dot(se,l), m=dot(col,l);
          float contrast=max(m,max(max(a,b),max(c,d)))-min(m,min(min(a,b),min(c,d)));
          if (contrast > max(.045,m*.10)) {
            vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));
            float reduce=max((a+b+c+d)*.03125,.0078125);
            dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-6.0),vec2(6.0))*px;
            vec3 edge=.5*(texture2D(tDiffuse,vUv-dir/6.0).rgb+texture2D(tDiffuse,vUv+dir/6.0).rgb);
            col=mix(col,edge,.35);
          }
        }
        if (uStrength > 0.0005) {
          // Peripheral radial blur keeps the car and the road ahead sharp.
          vec2 dir = vUv - vec2(0.5, 0.52);
          float edge = smoothstep(0.20, 0.68, length(dir));
          vec2 stepUv = dir * uStrength * edge;
          vec3 sum = col * 2.0;
          float weight = 2.0;
          for (int i=1; i<=3; i++) {
            float t = float(i) / 3.0;
            sum += texture2D(tDiffuse, clamp(vUv-stepUv*t,0.001,0.999)).rgb;
            sum += texture2D(tDiffuse, clamp(vUv+stepUv*t,0.001,0.999)).rgb;
            weight += 2.0;
          }
          col = sum / weight;
        }
        gl_FragColor = vec4(max(col * 0.84, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        col = gl_FragColor.rgb;
        // Forza Horizon 5 style cinematic grading: rich contrast, cool shadows, warm sunlit highlights
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
        const vec3 lumaWeights = vec3(0.2126, 0.7152, 0.0722);
        float luma = dot(col, lumaWeights);
        float shadows = 1.0 - smoothstep(0.03, 0.30, luma);
        float highlights = smoothstep(0.45, 0.96, luma);
        col *= mix(vec3(1.0), vec3(0.95, 0.98, 1.03), shadows);
        col *= mix(vec3(1.0), vec3(1.04, 1.01, 0.96), highlights);
        float gradedLuma = dot(col, lumaWeights);
        float saturation = max(col.r,max(col.g,col.b)) - min(col.r,min(col.g,col.b));
        float satAmount = 1.12 - 0.14 * smoothstep(0.25, 0.85, saturation);
        col = mix(vec3(gradedLuma), col, satAmount);
        float vigDist = length(vUv - vec2(0.5));
        col *= 1.0 - smoothstep(0.50, 0.98, vigDist) * 0.11;
        // Preserve hue when a channel exceeds the display gamut.
        col = max(col, vec3(0.0));
        col /= max(1.0, max(col.r, max(col.g, col.b)));
        gl_FragColor = vec4(col, 1.0);
        #include <encodings_fragment>
      }
    `,
  };

  if (typeof THREE.EffectComposer === 'function' && typeof THREE.UnrealBloomPass === 'function') {
    composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.035,
      0.15,
      1.5
    );
    const resizeBloom = bloomPass.setSize.bind(bloomPass);
    bloomPass.setSize = (w,h) => resizeBloom(Math.max(1,Math.floor(w*bloomScale)), Math.max(1,Math.floor(h*bloomScale)));
    composer.addPass(bloomPass);
    if (typeof THREE.ShaderPass === 'function') {
      motionBlurPass = new THREE.ShaderPass(RadialMotionBlurShader);
      composer.addPass(motionBlurPass);

    }
  }

  function handleResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    updatePostResolution();
  }
  function updatePostResolution() {
    if (motionBlurPass) motionBlurPass.uniforms.uInvResolution.value.set(
      1 / Math.max(1,renderer.domElement.width), 1 / Math.max(1,renderer.domElement.height));
  }
  window.addEventListener('resize', handleResize);
  handleResize();

  // Load real .hdr skybox if available (HTTP/GitHub Pages), else high-contrast procedural HDRI
  ApexAssets.loadHDRIWithFallback(renderer, scene, 'assets/environments/env.hdr');

  // Atmospheric Scattering Sky Dome Shader
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x1b4b8a) },
    uHorizonColor: { value: new THREE.Color(0xc2dcf2) },
    uSunColor: { value: new THREE.Color(0xfff4d6) },
    uSunDir: { value: new THREE.Vector3(0.42, 0.48, -0.76).normalize() },
    uCloudTint: { value: new THREE.Color(0xffffff) },
    uCloudCover: { value: 0.35 },
    uDaylight: { value: 1 },
  };

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(780, 32, 24),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudTint;
        uniform float uCloudCover;
        uniform float uDaylight;
        varying vec3 vWorldPos;
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float apexCloudNoise2(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1.,0.)), f.x),
                     mix(hash21(i + vec2(0.,1.)), hash21(i + 1.), f.x), f.y);
        }
        float cloudNoise(vec2 p) {
          float n = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++) {
            n += a * apexCloudNoise2(p);
            p = mat2(1.6, 1.2, -1.2, 1.6) * p + 13.7;
            a *= 0.5;
          }
          return n;
        }
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 12.0) * 0.32 * uDaylight;
          col += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.4 * uDaylight;
          col += vec3(.65,.76,1.0) * smoothstep(.9993,.9998,sunDot) * .5 * (1.0-uDaylight);
          vec2 cloudUV = dir.xz / max(0.12, dir.y + 0.08) * 1.8;
          float density = cloudNoise(cloudUV);
          float cloudMask = smoothstep(0.47, 0.70, density) * smoothstep(0.015, 0.16, h);
          vec3 cloudColor = mix(vec3(0.58, 0.65, 0.71), uCloudTint, smoothstep(0.48, 0.75, density));
          cloudColor *= mix(vec3(.035,.055,.11), vec3(1.0), uDaylight);
          col = mix(col, cloudColor, cloudMask * min(1.0, uCloudCover * 2.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // Subtle 3D Volumetric Sunlight Shafts for Atmospheric Volume
  const volShaftGroup = new THREE.Group();
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d6,
    transparent: true,
    opacity: 0.045,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let s = 0; s < 3; s++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(16 + s * 6, 95, 12, 1, true), shaftMat);
    cone.position.set(-22 + s * 22, 32, -85 - s * 45);
    cone.rotation.z = -0.38;
    cone.rotation.x = 0.25;
    volShaftGroup.add(cone);
  }
  // 3D Volumetric Cloud Deck & Valley Mist Layers (soft radial puffs for atmospheric depth)
  function createSoftPuffTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const cx = c.getContext('2d');
    const g = cx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.45, 'rgba(240, 246, 255, 0.42)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const puffTex = createSoftPuffTexture();

  const CLOUD_COUNT = 36;
  const cloudInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(78, 32),
    new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, opacity: 0.52, depthWrite: false, side: THREE.DoubleSide }),
    CLOUD_COUNT
  );
  cloudInst.frustumCulled = false;
  scene.add(cloudInst);
  const cloudData = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    cloudData.push({
      xOff: (Math.random() - 0.5) * 480,
      y: 95 + Math.random() * 55,
      zOff: -80 - Math.random() * 440,
      scale: 0.8 + Math.random() * 1.4,
    });
  }

  const MIST_COUNT = 24;
  const mistInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(145, 28),
    new THREE.MeshBasicMaterial({ map: puffTex, color: 0xdbeafe, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    MIST_COUNT
  );
  mistInst.frustumCulled = false;
  scene.add(mistInst);
  const mistData = [];
  for (let i = 0; i < MIST_COUNT; i++) {
    mistData.push({
      xOff: (i % 2 === 0 ? -1 : 1) * (45 + Math.random() * 90),
      y: 6 + Math.random() * 10,
      zOff: -60 - i * 18,
      scale: 0.9 + Math.random() * 0.8,
    });
  }

  // Hard-edged translucent cones can show through the scenery.
  const hemiLight = new THREE.HemisphereLight(0xd1e3ff, 0x807568, 0.68);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff0d4, 1.85);
  sunLight.position.set(55, 85, -35);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 230;
  sunLight.shadow.bias = -0.00018;
  sunLight.shadow.normalBias = 0.018;
  const d = 54;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight);
  scene.add(sunLight.target);

  const asphaltMaps = window.ApexEnvironment
    ? ApexEnvironmentRuntime.surfaceMaps('asphalt_track') : ApexAssets.createAsphaltPBRMaps();
  const grassMaps = window.ApexEnvironment
    ? ApexEnvironmentRuntime.surfaceMaps('leafy_grass') : ApexAssets.createGrassPBRMaps();
  const forestMaps = window.ApexEnvironment ? ApexEnvironmentRuntime.surfaceMaps('forest_floor') : grassMaps;
  function createPavingMap() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(512, 512);
    let seed = 48391;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = 130 + (seed % 21);
      pixels.data[i] = v; pixels.data[i+1] = v; pixels.data[i+2] = v-2; pixels.data[i+3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.strokeStyle = 'rgba(58,60,59,.55)'; ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 128) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,512); ctx.stroke(); }
    for (let y = 0; y <= 512; y += 128) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(512,y); ctx.stroke(); }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const pavingMap = createPavingMap();
  const barkTex = ApexAssets.createBarkTexture();
  const contactShadowTex = ApexAssets.createContactShadowTexture();
  const foliageTex = ApexAssets.createFoliageTexture();
  const palmFrondTex = ApexAssets.createPalmFrondTexture();
  const grassTuftTex = ApexAssets.createGrassTuftTexture();

  const weatherSurface = { wet: {value:0}, time: {value:0} };
  const cinematicDetail = {value:0};
  const reflectionTarget = new THREE.WebGLRenderTarget(256,128,{type:THREE.UnsignedByteType});
  reflectionTarget.texture.encoding=THREE.LinearEncoding;
  const reflectionMatrix=new THREE.Matrix4();
  const reflectionCamera=new THREE.PerspectiveCamera();
  const reflectionReady={value:0};
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltMaps.map,
    normalMap: asphaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: asphaltMaps.roughnessMap,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.85,
  });

  // A low-frequency, seamless wear field breaks up the repeating aggregate map.
  // The road UVs measure four metres per unit, with U across the carriageway.
  function createRoadWearField() {
    const size = 256, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
    function hash(x, y, n) {
      const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
      return v - Math.floor(v);
    }
    const layers = [4, 8, 16, 32].map(n => ({
      n, values: Array.from({length:n*n}, (_,i) => hash(i%n, Math.floor(i/n), n))
    }));
    function sample(layer, x, y) {
      const n=layer.n, a=x*n, b=y*n, ix=Math.floor(a), iy=Math.floor(b);
      const smooth=t=>t*t*(3-2*t), u=smooth(a-ix), v=smooth(b-iy);
      const at=(i,j)=>layer.values[((j+n)%n)*n+(i+n)%n];
      return (at(ix,iy)*(1-u)+at(ix+1,iy)*u)*(1-v)
        +(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u)*v;
    }
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      let value=0;
      layers.forEach((layer,i)=>value+=sample(layer,x/size,y/size)*[.45,.30,.17,.08][i]);
      const k=(y*size+x)*4, c=Math.round(value*255);
      image.data[k]=image.data[k+1]=image.data[k+2]=c; image.data[k+3]=255;
    }
    ctx.putImageData(image,0,0);
    const texture=new THREE.CanvasTexture(canvas);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=8;
    return texture;
  }
  const roadWearField=createRoadWearField();
  asphaltMat.onBeforeCompile = shader => {
    shader.uniforms.uRoadWear = { value: roadWearField };
    shader.uniforms.uCinematicDetail = cinematicDetail;
    shader.uniforms.uWet = weatherSurface.wet;
    shader.uniforms.uRainTime = weatherSurface.time;
    shader.uniforms.uReflection = {value:reflectionTarget.texture};
    shader.uniforms.uReflectionMatrix = {value:reflectionMatrix};
    shader.uniforms.uReflectionReady = reflectionReady;
    shader.vertexShader = 'uniform mat4 uReflectionMatrix; varying vec4 vReflection;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vReflection = uReflectionMatrix * modelMatrix * vec4(transformed,1.0);
    `);
    shader.fragmentShader = 'uniform float uCinematicDetail; uniform sampler2D uRoadWear; uniform float uWet; uniform float uRainTime; uniform sampler2D uReflection; uniform float uReflectionReady; varying vec4 vReflection;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float wear = texture2D(uRoadWear, vUv / 12.0).r;
      float wear2 = texture2D(uRoadWear, vUv / 27.7 + vec2(.31,.63)).r;
      float laneU = vUv.x - 1.875;
      float laneCenter = clamp(floor(laneU / 1.15 + .5), -1.0, 1.0) * 1.15;
      float wheelDist = abs(abs(laneU - laneCenter) - .22);
      float wheelPolish = (1.0-smoothstep(.035,.13,wheelDist)) * smoothstep(.30,.70,wear2);
      diffuseColor.rgb *= 1.35 * mix(.78,1.19,wear) * mix(.91,1.08,wear2) * (1.0-.12*wheelPolish);
      // Keep very dark aggregate readable under shade.
      diffuseColor.rgb += vec3(.006, .0065, .007);
      // Fine aggregate variation fades before it can shimmer in the distance.
      float detailFade = 1.0-smoothstep(10.0,32.0,length(vViewPosition));
      float stone = texture2D(uRoadWear,vUv*2.3).r;
      diffuseColor.rgb *= 1.0 + (stone-.5)*.28*detailFade*uCinematicDetail;
      float pool = smoothstep(.48,.64,wear2);
      float waterFilm = uWet * mix(.38,1.0,pool);
      diffuseColor.rgb *= 1.0 - .32*waterFilm;

    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      // Expanding, fading rings in pooled water, attenuated in the distance.
      vec2 cellUv = vUv * 2.8;
      vec2 cell = floor(cellUv);
      vec2 rnd = fract(sin(vec2(dot(cell,vec2(127.1,311.7)),
        dot(cell,vec2(269.5,183.3))))*43758.5453);
      vec2 delta = fract(cellUv) - mix(vec2(.27),vec2(.73),rnd);
      float phase = fract(uRainTime * (0.85+rnd.x*.45) + rnd.y);
      float radius = length(delta);
      float ringDistance = (radius-phase*.25)*35.0;
      float ring = exp(-ringDistance*ringDistance) * (1.0-phase);
      vec2 ripple = delta / max(radius,.001) * ring;
      float nearFade = 1.0-smoothstep(18.0,48.0,length(vViewPosition));
      vec3 rippleView = mat3(viewMatrix) * vec3(ripple.x,0.0,ripple.y);
      normal = normalize(mix(normal, normalize(mat3(viewMatrix)*vec3(0.0,1.0,0.0)),
        waterFilm*.68) + rippleView * waterFilm * nearFade * .22);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor * mix(.88,1.12,wear) - .08*wheelPolish,.08,1.0);
      roughnessFactor = mix(roughnessFactor, mix(.32,.085,pool), waterFilm);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
      if (uReflectionReady > 0.5 && vReflection.w > 0.0) {
        vec2 ruv = vReflection.xy / vReflection.w;
        float inFrame = step(0.01,ruv.x)*step(ruv.x,.99)*step(.01,ruv.y)*step(ruv.y,.99);
        ruv += ripple * waterFilm * .003 * nearFade;
        vec2 spread=vec2(.0018,.0038)*(1.15-pool*.7);
        vec3 reflected = texture2D(uReflection,ruv).rgb * .4;
        reflected += texture2D(uReflection,ruv+spread).rgb * .15;
        reflected += texture2D(uReflection,ruv-spread).rgb * .15;
        reflected += texture2D(uReflection,ruv+vec2(spread.x,-spread.y)).rgb * .15;
        reflected += texture2D(uReflection,ruv+vec2(-spread.x,spread.y)).rgb * .15;
        float fresnel=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);
        float localFade=1.0-smoothstep(25.0,65.0,length(vViewPosition));
        outgoingLight=mix(outgoingLight,reflected,
          inFrame * localFade * waterFilm * (.10+.48*fresnel));
      }
      #include <output_fragment>
    `);
  };
  asphaltMat.customProgramCacheKey = () => 'apex-road-wet-reflection-v4';

  const terrainSurfaceUniform = { value: 1 };
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassMaps.map,
    normalMap: grassMaps.normalMap,
    roughnessMap: grassMaps.roughnessMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.96,
    metalness: 0.0,
    vertexColors: true,
  });

  // Broad changes in soil and vegetation break up the small repeating surface map.
  grassMat.onBeforeCompile = shader => {
    shader.uniforms.uTerrainField = { value: roadWearField };
    shader.uniforms.uNaturalTerrain = terrainSurfaceUniform;
    shader.uniforms.uWet = weatherSurface.wet;
    shader.fragmentShader = 'uniform sampler2D uTerrainField; uniform float uNaturalTerrain; uniform float uWet;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float meadow = texture2D(uTerrainField, vUv / 21.3).r;
      float soil = texture2D(uTerrainField, vUv / 7.7 + vec2(.23,.71)).r;
      vec3 variation = mix(vec3(.73,.78,.63), vec3(1.15,1.12,.95), meadow);
      diffuseColor.rgb *= mix(vec3(1.0), variation * mix(.88,1.10,soil), uNaturalTerrain);
      diffuseColor.rgb *= mix(vec3(1.0),vec3(.77,.82,.84),uWet * mix(.55,1.0,soil));
    `);
  };
  grassMat.customProgramCacheKey = () => 'apex-meadow-weather-v2';
  function applyTerrainSurface() {
    terrainSurfaceUniform.value = terrainMode === 'city' ? 0 : 1;
    const maps = terrainMode === 'forest' ? forestMaps : grassMaps;
    grassMat.map = terrainMode === 'city' ? pavingMap : maps.map;
    grassMat.normalMap = terrainMode === 'city' ? null : maps.normalMap;
    grassMat.roughnessMap = terrainMode === 'city' ? null : maps.roughnessMap;
    grassMat.needsUpdate = true;
  }
  applyTerrainSurface();
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x353942,
    normalMap: asphaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.92,
  });

  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.75,
    metalness: 0.05,
  });

  // Track & Physics Constants
  const ROAD_WIDTH = 15;
  const SLICE_COUNT = 120;
  const SLICE_LEN = 4;
  const MAX_SPEED = 72; // ~260 km/h
  const NITRO_MAX_SPEED = 94; // ~338 km/h
  const LAP_DISTANCE = ApexCircuit.length;
  const RACE_DISTANCE = LAP_DISTANCE;
  const LANES = [-4.6, 0, 4.6];

  function getTrackCurve(z) {
    // Keep the starting grid straight, then ease into broad highway bends.
    const t=Math.max(0,Math.min(1,(-z-60)/120));
    const blend=t*t*(3-2*t);
    return blend*(30*Math.sin((-z-60)/95)+12*Math.sin((-z-60)/165));
  }
  function getTrackElevation(z) {
    return 0;
  }
  function getTrackSlopeX(z) {
    const dz = 0.5;
    return (getTrackCurve(z + dz) - getTrackCurve(z - dz)) / (2 * dz);
  }

  // Continuous Deformable Highway Ribbons (zero gaps/seams)
  function createRibbonMesh(material, receiveShadow = true, withVertexColors = false) {
    const geo = new THREE.BufferGeometry();
    const vertCount = (SLICE_COUNT + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];
    for (let i = 0; i < SLICE_COUNT; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (withVertexColors) {
      const cols = new Float32Array(vertCount * 3).fill(1);
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    }
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return geo;
  }

  const roadGeo = createRibbonMesh(asphaltMat, true, false);
  const roadMesh = scene.children[scene.children.length-1];
  const grassGeoL = createRibbonMesh(grassMat, true, true);
  const grassGeoR = createRibbonMesh(grassMat, true, true);
  const shoulderGeoL = createRibbonMesh(shoulderMat, true, false);
  const shoulderGeoR = createRibbonMesh(shoulderMat, true, false);
  const curbGeoL = createRibbonMesh(curbMat, true, false);
  const curbGeoR = createRibbonMesh(curbMat, true, false);

  // Road paint uses world-space segments, independent of the asphalt texture.
  const paintSegment = new THREE.PlaneGeometry(1, 1);
  paintSegment.rotateX(-Math.PI / 2);
  function createRoadPaintTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(64, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        const grain = Math.abs(Math.sin(x * 78.233 + y * 12.9898) * 43758.5453) % 1;
        const shade = 220 + grain * 35;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = shade;
        pixels.data[i + 3] = grain < 0.025 ? 0 : 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }
  const paintCount = SLICE_COUNT * 4;
  const roadPaint = new THREE.InstancedMesh(
    paintSegment,
    new THREE.MeshStandardMaterial({ color: 0xf1eee1, map: createRoadPaintTexture(), alphaTest: 0.35,
      roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2 }),
    paintCount
  );
  roadPaint.frustumCulled = false;
  roadPaint.receiveShadow = true;
  scene.add(roadPaint);
  const paintTransform = new THREE.Object3D();
  function makeRubberMark() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    let seed = 91271;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    const fade = ctx.createLinearGradient(0, 0, 0, 512);
    fade.addColorStop(0, 'rgba(20,18,16,0)');
    fade.addColorStop(0.2, 'rgba(20,18,16,0.5)');
    fade.addColorStop(0.7, 'rgba(20,18,16,0.38)');
    fade.addColorStop(1, 'rgba(20,18,16,0)');
    ctx.fillStyle = fade;
    for (let x = 8; x < 120; x++) {
      ctx.globalAlpha = Math.sin((x - 8) / 112 * Math.PI) ** 1.5 * (0.35 + random() * 0.65);
      ctx.fillRect(x, random() * 45, 1 + random(), 420 + random() * 45);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }
  const markSegments = 12;
  const markCapacity = 64;
  const markGeometry = new THREE.BufferGeometry();
  const markVertices = markCapacity * (markSegments + 1) * 2;
  markGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(markVertices * 3), 3));
  const markUvs = new Float32Array(markVertices * 2);
  const markIndices = [];
  for (let m = 0; m < markCapacity; m++) {
    for (let s = 0; s <= markSegments; s++) {
      const v = m * (markSegments + 1) * 2 + s * 2;
      markUvs[v * 2] = 0; markUvs[v * 2 + 1] = s / markSegments;
      markUvs[(v + 1) * 2] = 1; markUvs[(v + 1) * 2 + 1] = s / markSegments;
      if (s < markSegments) markIndices.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  markGeometry.setAttribute('uv', new THREE.BufferAttribute(markUvs, 2));
  markGeometry.setIndex(markIndices);
  markGeometry.setDrawRange(0, 0);
  const rubberMarks = new THREE.Mesh(markGeometry,
    new THREE.MeshStandardMaterial({
      map: makeRubberMark(), transparent: true, opacity: 0.55, depthWrite: false,
      roughness: 0.76, polygonOffset: true, polygonOffsetFactor: -3
    }));
  rubberMarks.frustumCulled = false;
  rubberMarks.receiveShadow = true;
  scene.add(rubberMarks);
  function updateRoadPaint(baseZ) {
    let index = 0;
    function place(z, offset, width, length) {
      const slope = getTrackSlopeX(z);
      const norm = 1 / Math.sqrt(1 + slope * slope);
      const rise = (getTrackElevation(z + 0.5) - getTrackElevation(z - 0.5)) * norm;
      paintTransform.position.set(
        getTrackCurve(z) + offset * norm,
        getTrackElevation(z) + 0.035,
        z - offset * slope * norm
      );
      paintTransform.rotation.set(-Math.atan(rise), Math.atan(slope), 0, 'YXZ');
      paintTransform.scale.set(width, 1, length);
      paintTransform.updateMatrix();
      roadPaint.setMatrixAt(index++, paintTransform.matrix);
    }
    for (let i = 0; i < SLICE_COUNT; i++) {
      const z = baseZ - (i + 0.5) * SLICE_LEN;
      place(z, -ROAD_WIDTH / 2 + 0.38, 0.14, SLICE_LEN + 0.04);
      place(z, ROAD_WIDTH / 2 - 0.38, 0.14, SLICE_LEN + 0.04);
      if (Math.round(z / SLICE_LEN) % 2 === 0) {
        place(z, -ROAD_WIDTH / 6, 0.12, 3.0);
        place(z, ROAD_WIDTH / 6, 0.12, 3.0);
      }
    }
    roadPaint.count = index;
    roadPaint.instanceMatrix.needsUpdate = true;
    let markIndex = 0;
    const markPositions = markGeometry.attributes.position;
    const first = Math.floor((baseZ - SLICE_COUNT * SLICE_LEN) / 32) * 32;
    for (let z = first; z < baseZ - 5; z += 32) {
      if (z < baseZ - SLICE_COUNT * SLICE_LEN || Math.abs(getTrackSlopeX(z + 12) - getTrackSlopeX(z)) < 0.008) continue;
      const lane = Math.sin(z * 0.13) > 0 ? -2.4 : 2.4;
      const length = 7 + Math.abs(Math.sin(z * 0.73)) * 12;
      for (const wheel of [-0.78, 0.78]) {
        if (markIndex >= markCapacity) break;
        for (let s = 0; s <= markSegments; s++) {
          const t = s / markSegments;
          const pz = z + t * length;
          const slope = getTrackSlopeX(pz);
          const norm = 1 / Math.sqrt(1 + slope * slope);
          const offset = lane + wheel + Math.sin(t * Math.PI) * 0.18;
          for (let edge = 0; edge < 2; edge++) {
            const lateral = offset + (edge ? 1 : -1) * 0.14;
            const v = (markIndex * (markSegments + 1) + s) * 2 + edge;
            markPositions.setXYZ(v, getTrackCurve(pz) + lateral * norm,
              getTrackElevation(pz) + 0.045, pz - lateral * slope * norm);
          }
        }
        markIndex++;
      }
    }
    markGeometry.setDrawRange(0, markIndex * markSegments * 6);
    markPositions.needsUpdate = true;
    markGeometry.computeVertexNormals();
  }

  let lastRibbonBase = null;
  function updateHighwayRibbons(centerZ) {
    const baseZ = Math.floor(centerZ / SLICE_LEN) * SLICE_LEN + 24;
    if (baseZ === lastRibbonBase) return;
    lastRibbonBase = baseZ;
    updateRoadPaint(baseZ);
    const rPos = roadGeo.attributes.position.array;
    const rUv = roadGeo.attributes.uv.array;
    const glPos = grassGeoL.attributes.position.array;
    const glUv = grassGeoL.attributes.uv.array;
    const grPos = grassGeoR.attributes.position.array;
    const grUv = grassGeoR.attributes.uv.array;
    const slPos = shoulderGeoL.attributes.position.array;
    const srPos = shoulderGeoR.attributes.position.array;
    const glCol = grassGeoL.attributes.color.array;
    const grCol = grassGeoR.attributes.color.array;
    const clPos = curbGeoL.attributes.position.array;
    const crPos = curbGeoR.attributes.position.array;

    const halfW = ROAD_WIDTH / 2;
    const shoulderW = 1.6;
    const grassW = 175;

    for (let i = 0; i <= SLICE_COUNT; i++) {
      const z = baseZ - i * SLICE_LEN;
      const cx = getTrackCurve(z);
      const cy = getTrackElevation(z);
      const slope = getTrackSlopeX(z);
      const invLen = 1 / Math.sqrt(1 + slope * slope);
      const nx = invLen;
      const nz = -slope * invLen;

      const idx3 = i * 6;
      const idx2 = i * 4;
      const vCoord = -z / 4;

      rPos[idx3] = cx - nx * halfW;
      rPos[idx3 + 1] = cy;
      rPos[idx3 + 2] = z - nz * halfW;
      rPos[idx3 + 3] = cx + nx * halfW;
      rPos[idx3 + 4] = cy;
      rPos[idx3 + 5] = z + nz * halfW;
      rUv[idx2] = 0;
      rUv[idx2 + 1] = vCoord;
      rUv[idx2 + 2] = (halfW * 2) / 4;
      rUv[idx2 + 3] = vCoord;

      slPos[idx3] = cx - nx * (halfW + shoulderW);
      slPos[idx3 + 1] = cy - 0.02;
      slPos[idx3 + 2] = z - nz * (halfW + shoulderW);
      slPos[idx3 + 3] = cx - nx * halfW;
      slPos[idx3 + 4] = cy - 0.01;
      slPos[idx3 + 5] = z - nz * halfW;

      srPos[idx3] = cx + nx * halfW;
      srPos[idx3 + 1] = cy - 0.01;
      srPos[idx3 + 2] = z + nz * halfW;
      srPos[idx3 + 3] = cx + nx * (halfW + shoulderW);
      srPos[idx3 + 4] = cy - 0.02;
      srPos[idx3 + 5] = z + nz * (halfW + shoulderW);

      // Left & Right Undulating Valley/Hillside Terrain
      const hillL = ApexAssets.fbm(z * 0.015 + 1.2, 0.8, 3) * 14;
      const hillR = ApexAssets.fbm(z * 0.015 + 4.7, 2.3, 3) * 14;
      glPos[idx3] = cx - nx * (halfW + shoulderW + grassW);
      glPos[idx3 + 1] = cy + hillL - 0.5;
      glPos[idx3 + 2] = z - nz * (halfW + shoulderW + grassW);
      glPos[idx3 + 3] = cx - nx * (halfW + shoulderW);
      glPos[idx3 + 4] = cy - 0.03;
      glPos[idx3 + 5] = z - nz * (halfW + shoulderW);
      glUv[idx2] = 0;
      glUv[idx2 + 1] = -z / 4;
      glUv[idx2 + 2] = grassW / 4;
      glUv[idx2 + 3] = -z / 4;

      grPos[idx3] = cx + nx * (halfW + shoulderW);
      grPos[idx3 + 1] = cy - 0.03;
      grPos[idx3 + 2] = z + nz * (halfW + shoulderW);
      grPos[idx3 + 3] = cx + nx * (halfW + shoulderW + grassW);
      grPos[idx3 + 4] = cy + hillR - 0.5;
      grPos[idx3 + 5] = z + nz * (halfW + shoulderW + grassW);
      grUv[idx2] = 0;
      grUv[idx2 + 1] = -z / 4;
      grUv[idx2 + 2] = grassW / 4;
      grUv[idx2 + 3] = -z / 4;

      const variation = 0.04 * Math.sin(z * 0.027);
      const tint = terrainMode === 'city' ? [0.88, 0.88, 0.88] :
        terrainMode === 'forest' ? [0.72, 0.77, 0.64] : [0.76, 0.82, 0.70];
      for (let channel = 0; channel < 3; channel++) {
        glCol[idx3 + channel] = tint[channel] + variation;
        glCol[idx3 + 3 + channel] = tint[channel];
        grCol[idx3 + channel] = tint[channel];
        grCol[idx3 + 3 + channel] = tint[channel] - variation;
      }

      // Raised Concrete Curbs along road edges
      clPos[idx3] = cx - nx * (halfW + 0.25);
      clPos[idx3 + 1] = cy + 0.08;
      clPos[idx3 + 2] = z - nz * (halfW + 0.25);
      clPos[idx3 + 3] = cx - nx * halfW;
      clPos[idx3 + 4] = cy + 0.01;
      clPos[idx3 + 5] = z - nz * halfW;

      crPos[idx3] = cx + nx * halfW;
      crPos[idx3 + 1] = cy + 0.01;
      crPos[idx3 + 2] = z + nz * halfW;
      crPos[idx3 + 3] = cx + nx * (halfW + 0.25);
      crPos[idx3 + 4] = cy + 0.08;
      crPos[idx3 + 5] = z + nz * (halfW + 0.25);
    }

    [roadGeo, grassGeoL, grassGeoR, shoulderGeoL, shoulderGeoR, curbGeoL, curbGeoR].forEach((g) => {
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
    });
    roadGeo.attributes.uv.needsUpdate = true;
    grassGeoL.attributes.uv.needsUpdate = true;
    grassGeoR.attributes.uv.needsUpdate = true;
    grassGeoL.attributes.color.needsUpdate = true;
    grassGeoR.attributes.color.needsUpdate = true;
  }

  // Continuous FBM-Displaced Mountain Terrain Ring (replaces low-poly cones)
  const mountainRing = ApexAssets.createMountainRange();
  scene.add(mountainRing);

  // Instanced Scenery System (THREE.InstancedMesh for high-FPS rendering)
  const PROP_SPACING = 22;
  const PROP_COUNT = 22;
  const sceneryProps = [];
  const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.35 });

  function createOverheadGantry() {
    const g = new THREE.Group();
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 7.8, 8), postMat);
    pL.position.set(-ROAD_WIDTH / 2 - 1.4, 3.9, 0);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = ROAD_WIDTH / 2 + 1.4;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3.2, 0.35, 0.35), postMat);
    beam.position.set(0, 7.6, 0);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.8, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45 })
    );
    signBoard.position.set(0, 7.4, 0.2);
    g.add(pL, pR, beam, signBoard);
    return g;
  }

  // Unique overhead structures (gantries & overpass bridge)
  for (let i = 0; i < PROP_COUNT; i++) {
    const z = 10 - i * PROP_SPACING;
    const group = new THREE.Group();

    if (i % 8 === 0) group.add(createOverheadGantry());
    if (i === 14) group.add(ApexAssets.createOverpassBridge(ROAD_WIDTH));

    scene.add(group);
    sceneryProps.push({ group, z });
  }

  const architecture = ApexBuildings.create(scene);

  // Instanced Chevron Signs (16 signs in 2 draw calls)
  const CHEV_COUNT = 16;
  const chevSignProto = ApexAssets.createChevronSign();
  const chevPostInst = new THREE.InstancedMesh(chevSignProto.children[0].geometry, chevSignProto.children[0].material, CHEV_COUNT);
  const chevBoardInst = new THREE.InstancedMesh(chevSignProto.children[1].geometry, chevSignProto.children[1].material, CHEV_COUNT);
  chevPostInst.frustumCulled = false;
  chevBoardInst.frustumCulled = false;
  scene.add(chevPostInst, chevBoardInst);
  const chevData = [];
  for (let i = 0; i < CHEV_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    chevData.push({ z: 10 - Math.floor(i / 2) * 58, side });
  }

  // Instanced Roadside Shrubs/Bushes (100 deep-forest bushes in 1 draw call)
  const BUSH_COUNT = 100;
  const bushGeo = ApexAssets.createRoadsideRock(2).geometry;
  const bushInst = new THREE.InstancedMesh(
    bushGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 }),
    BUSH_COUNT
  );
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  bushInst.frustumCulled = false;
  // Rock geometry is not foliage. Keep it out of the rendered scene.
  const bushData = [];
  const bushColors = [new THREE.Color(0x1b3315), new THREE.Color(0x223d1b), new THREE.Color(0x2a481e)];
  for (let i = 0; i < BUSH_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    bushData.push({
      z: 14 - i * 4.8,
      xOff: side * (ROAD_WIDTH / 2 + 4.2 + (i % 5) * 2.4),
      scale: 0.55 + (i % 4) * 0.22,
      rotY: i * 1.1,
    });
    bushInst.setColorAt(i, bushColors[i % bushColors.length]);
  }
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;

  // Instanced Embankment Fence Posts (88 posts in 1 draw call)
  const FENCE_COUNT = 88;
  const fencePostInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.07, 0.08, 1.1, 6),
    new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.92 }),
    FENCE_COUNT
  );
  fencePostInst.castShadow = true;
  fencePostInst.frustumCulled = false;
  scene.add(fencePostInst);
  allowOffTrack.addEventListener('change', () => {
    fencePostInst.visible = !allowOffTrack.checked;
  });
  const fenceData = [];
  for (let i = 0; i < FENCE_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    fenceData.push({ z: 16 - Math.floor(i / 2) * 10, side });
  }

  // 1. Instanced Streetlights (22 slots x 2 sides = 44 instances in 2 draw calls)
  const LAMP_COUNT = 22;
  const lampPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 7.2, 8), postMat, LAMP_COUNT);
  const lampBulbInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.75, 0.14, 0.32),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    LAMP_COUNT
  );
  lampPoleInst.castShadow = true;
  lampPoleInst.frustumCulled = false;
  lampBulbInst.frustumCulled = false;
  scene.add(lampPoleInst, lampBulbInst);

  const lampPoolCanvas=document.createElement('canvas');
  lampPoolCanvas.width=lampPoolCanvas.height=128;
  const lampPoolCtx=lampPoolCanvas.getContext('2d');
  const lampPoolGrad=lampPoolCtx.createRadialGradient(64,64,0,64,64,63);
  lampPoolGrad.addColorStop(0,'rgba(255,255,255,.7)');
  lampPoolGrad.addColorStop(.42,'rgba(255,255,255,.36)');
  lampPoolGrad.addColorStop(1,'rgba(255,255,255,0)');
  lampPoolCtx.fillStyle=lampPoolGrad; lampPoolCtx.fillRect(0,0,128,128);
  const lampPoolMat=new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(lampPoolCanvas),color:0xffd29a,transparent:true,
    opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2
  });
  const lampPoolGeo=new THREE.PlaneGeometry(9,14);
  lampPoolGeo.rotateX(-Math.PI/2);
  const lampPools=new THREE.InstancedMesh(lampPoolGeo,lampPoolMat,LAMP_COUNT);
  lampPools.frustumCulled=false; scene.add(lampPools);
  // Local illumination from the nearest street fixtures.
  const streetLights = Array.from({length:2},()=>{
    const light=new THREE.PointLight(0xffd4a1,0,19,2);
    scene.add(light);
    return light;
  });
  const lampData = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    lampData.push({ z: 10 - i * PROP_SPACING, side });
  }

  // 2. Instanced Dense Forest Trees (180 trees extending up the valley slopes)
  const TREE_COUNT = 180;
  const treeTrunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.28, 3.6, 7),
    new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94 }),
    TREE_COUNT
  );
  const treeCanopyGeo = new THREE.PlaneGeometry(4.4, 4.2);
  const treeCanopyInst = new THREE.InstancedMesh(
    treeCanopyGeo,
    new THREE.MeshStandardMaterial({ map: foliageTex, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82 }),
    TREE_COUNT * 4
  );
  treeTrunkInst.castShadow = true;
  treeCanopyInst.castShadow = true;
  treeTrunkInst.frustumCulled = false;
  treeCanopyInst.frustumCulled = false;
  scene.add(treeTrunkInst, treeCanopyInst);

  const treeData = [];
  const treeColors = [
    new THREE.Color(0x6fa358),
    new THREE.Color(0x5b8c48),
    new THREE.Color(0x88b366),
    new THREE.Color(0xb87d3b),
  ];
  for (let i = 0; i < TREE_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const scale = 0.9 + (i % 5) * 0.26;
    treeData.push({
      z: 18 - i * 2.8,
      xOff: side * (ROAD_WIDTH / 2 + 5.5 + (i % 10) * 5.2),
      scale,
      rotY: (i * 1.37) % Math.PI,
    });
    for (let card = 0; card < 4; card++) {
      treeCanopyInst.setColorAt(i * 4 + card, treeColors[i % treeColors.length]);
    }
  }
  if (treeCanopyInst.instanceColor) treeCanopyInst.instanceColor.needsUpdate = true;

  // 3. Instanced Roadside Rocks (44 boulders in 1 draw call)
  const ROCK_COUNT = 44;
  const rockGeo = ApexAssets.createRoadsideRock(0).geometry;
  const rockInst = new THREE.InstancedMesh(
    rockGeo,
    new THREE.MeshStandardMaterial({ color: 0x3b3834, roughness: 0.96, metalness: 0.02 }),
    ROCK_COUNT
  );
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  rockInst.frustumCulled = false;
  scene.add(rockInst);

  const rockData = [];
  for (let i = 0; i < ROCK_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    rockData.push({
      z: 12 - i * 11,
      xOff: side * (ROAD_WIDTH / 2 + 3.6 + (i % 4) * 2.1),
      scale: 0.32 + ((i * .618034) % 1) * 0.72,
      rotY: i * 0.9,
    });
  }

  // 4. Instanced Roadside Grass Tufts (160 tufts in 1 draw call)
  const TUFT_COUNT = 560;
  const tuftInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.1, 0.85),
    new THREE.MeshStandardMaterial({ map: grassTuftTex, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }),
    TUFT_COUNT
  );
  tuftInst.frustumCulled = false;
  scene.add(tuftInst);

  const tuftData = [];
  for (let i = 0; i < TUFT_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    tuftData.push({
      z: 18 - i * 0.85,
      xOff: side * (ROAD_WIDTH / 2 + 2.0 + ((i * 0.6180339) % 1) ** 1.6 * 29),
      scale: 0.7 + (i % 5) * 0.16,
      rotY: (i * 0.75) % Math.PI,
    });
  }

  // 5. Instanced Tropical Palm Trees (32 palms in 2 draw calls)
  const PALM_COUNT = 32;
  const palmTrunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.24, 7.2, 7),
    new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 }),
    PALM_COUNT
  );
  function createCurvedPalmFrond() {
    const geometry = new THREE.PlaneGeometry(1, 1, 12, 2);
    const positions = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < positions.count; i++) {
      const t = uv.getX(i), across = uv.getY(i) * 2 - 1;
      positions.setXYZ(i, t * 2.9, Math.sin(t * Math.PI) * 0.55 - t * t * 0.95 - Math.abs(across) * 0.10, across * 0.65);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const FRONDS_PER_PALM = 14;
  const palmFrondInst = new THREE.InstancedMesh(
    createCurvedPalmFrond(),
    new THREE.MeshStandardMaterial({ map: palmFrondTex, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.78 }),
    PALM_COUNT * FRONDS_PER_PALM
  );
  palmTrunkInst.castShadow = true;
  palmFrondInst.castShadow = true;
  palmTrunkInst.frustumCulled = false;
  palmFrondInst.frustumCulled = false;
  scene.add(palmTrunkInst, palmFrondInst);

  const palmData = [];
  for (let i = 0; i < PALM_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    palmData.push({
      z: 20 - i * 15,
      xOff: side * (ROAD_WIDTH / 2 + 4.4 + (i % 4) * 2.8),
      scale: 0.85 + (i % 4) * 0.16,
      lean: side * 0.08,
    });
  }

  // 6. Instanced Reflective Road Studs (Cat's Eyes along lane lines)
  const STUD_COUNT = 120;
  const studInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.04, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    STUD_COUNT
  );
  studInst.frustumCulled = false;
  scene.add(studInst);
  const studData = [];
  for (let i = 0; i < STUD_COUNT; i++) {
    studData.push({ z: 16 - Math.floor(i / 2) * 8, xOff: i % 2 === 0 ? -2.3 : 2.3 });
  }

  const _dummy = new THREE.Object3D();
  const EXTRA_TREE_COUNT = 120;
  const realPlants = window.ApexEnvironment
    ? ApexEnvironmentRuntime.plants(scene, TREE_COUNT + PALM_COUNT + EXTRA_TREE_COUNT, TUFT_COUNT) : null;
  let lastSceneryCell = null;
  let lastPlantReadiness = '';
  function terrainHeight(z, offset) {
    const ratio = Math.min(1, Math.max(0, (Math.abs(offset) - ROAD_WIDTH / 2 - 1.6) / 175));
    const hill = (offset < 0
      ? ApexAssets.fbm(z * 0.015 + 1.2, 0.8, 3)
      : ApexAssets.fbm(z * 0.015 + 4.7, 2.3, 3)) * 14;
    return getTrackElevation(z) - 0.03 + ratio * (hill - 0.47);
  }

  // Small, irregular grass tussocks add parallax and texture at road level.
  function createMeadowTuft() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    let seed=3719;
    const rand=()=>{ seed=seed*16807%2147483647; return (seed-1)/2147483646; };
    for(let i=0;i<210;i++) {
      const x=18+rand()*220, base=235-rand()*16;
      const height=(25+rand()*135)*(1-Math.abs(x-128)/220);
      const bend=(rand()-.48)*65, w=.7+rand()*2.2;
      const green=75+Math.floor(rand()*48), red=green*.79+rand()*20;
      ctx.fillStyle='rgb('+Math.floor(red)+','+green+','+Math.floor(green*.46)+')';
      ctx.beginPath(); ctx.moveTo(x-w,base);
      ctx.quadraticCurveTo(x+bend*.2,base-height*.65,x+bend,base-height);
      ctx.quadraticCurveTo(x+bend*.25+w,base-height*.48,x+w,base);
      ctx.fill();
      if(i%18===0) {
        ctx.fillStyle='#a39561';
        ctx.beginPath(); ctx.ellipse(x+bend,base-height,1.7,5,-.3,0,Math.PI*2); ctx.fill();
      }
    }
    const texture=new THREE.CanvasTexture(canvas);
    texture.encoding=THREE.sRGBEncoding; texture.anisotropy=4;
    return texture;
  }
  const meadowMaterial=new THREE.MeshStandardMaterial({
    map:createMeadowTuft(), alphaTest:.38, side:THREE.DoubleSide, roughness:1
  });
  const meadowGeometry=new THREE.PlaneGeometry(1,1);
  const meadowA=new THREE.InstancedMesh(meadowGeometry,meadowMaterial,1000);
  const meadowB=new THREE.InstancedMesh(meadowGeometry,meadowMaterial,1000);
  for(const mesh of [meadowA,meadowB]) {
    mesh.count=0; mesh.frustumCulled=false; mesh.receiveShadow=true; scene.add(mesh);
  }
  const meadowTint=new THREE.Color();
  // Gravel collects at the asphalt edge, with a few larger fragments in the verge.
  const gravel=new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true}), 1400);
  gravel.count=0; gravel.frustumCulled=false; gravel.receiveShadow=true; scene.add(gravel);
  const gravelTint=new THREE.Color();
  function updateGravel() {
    let count=0;
    const random=n=>{const v=Math.sin(n*91.7+23.4)*43758.5453;return v-Math.floor(v);};
    const cell=Math.floor(playerZ/8);
    for(let slot=cell-24;slot<=cell+3;slot++) for(const side of [-1,1]) {
      for(let j=0;j<20;j++) {
        const n=slot*43+side*117+j*7, z=slot*8+random(n)*8;
        const offset=side*(ROAD_WIDTH/2+.3+random(n+1)*2.1);
        const size=.012+Math.pow(random(n+2),3)*.065;
        const y=Math.abs(offset)<ROAD_WIDTH/2+1.6 ? getTrackElevation(z)-.015 : terrainHeight(z,offset);
        _dummy.position.set(getTrackCurve(z)+offset,y+size*.15,z);
        _dummy.rotation.set(random(n+3),random(n+4)*6.28,random(n+5));
        _dummy.scale.set(size*1.3,size*.48,size);
        _dummy.updateMatrix(); gravel.setMatrixAt(count,_dummy.matrix);
        const shade=.09+random(n+6)*.12;
        gravelTint.setRGB(shade*1.06,shade,shade*.91);
        gravel.setColorAt(count++,gravelTint);
      }
    }
    gravel.count=count; gravel.instanceMatrix.needsUpdate=true;
    if(gravel.instanceColor) gravel.instanceColor.needsUpdate=true;
  }
  function updateMeadow() {
    let count=0;
    function rand(n) { const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); }
    if(terrainMode !== 'city') {
      const cell=Math.floor(playerZ/8);
      for(let slot=cell-24;slot<=cell+3;slot++) for(const side of [-1,1]) {
        const seed=slot*29+side*103;
        for(let j=0;j<15;j++) {
          const n=seed+j*11;
          const z=slot*8+rand(n+1)*8;
          const offset=side*(9.7+Math.pow(rand(n+2),1.7)*32);
          const size=.32+rand(n+3)*.85;
          const yaw=rand(n+4)*Math.PI;
          _dummy.position.set(getTrackCurve(z)+offset,terrainHeight(z,offset)+size*.28,z);
          _dummy.scale.set(size*1.15,size*.64,1);
          _dummy.rotation.set(0,yaw,0); _dummy.updateMatrix();
          meadowA.setMatrixAt(count,_dummy.matrix);
          _dummy.rotation.y=yaw+Math.PI/2; _dummy.updateMatrix();
          meadowB.setMatrixAt(count,_dummy.matrix);
          const tint=.77+rand(n+5)*.23;
          meadowTint.setRGB(tint,tint*(.94+rand(n+6)*.06),tint*.90);
          meadowA.setColorAt(count,meadowTint); meadowB.setColorAt(count,meadowTint);
          count++;
        }
      }
    }
    for(const mesh of [meadowA,meadowB]) {
      mesh.count=count; mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  }

  function sceneryDetail() {
    // Cinematic keeps the same authored scenery LODs in every terrain.
    return qualitySelect.value==='cinematic' ? 0 : Math.min(2,detailBudget);
  }
  function updateInstancedScenery() {
    const cell = Math.floor(playerZ / SLICE_LEN);
    const readiness = terrainMode + sceneryDetail() + Object.keys(realPlants?.treeVariants || {}).join('') + (realPlants?.grass ? 'g' : '');
    if (cell === lastSceneryCell && readiness === lastPlantReadiness) return;
    lastSceneryCell = cell;
    lastPlantReadiness = readiness;
    updateMeadow();
    updateGravel();
    const spanLamps = PROP_COUNT * PROP_SPACING;
    for (let i = 0; i < LAMP_COUNT; i++) {
      const ld = lampData[i];
      while (ld.z > playerZ + 25) ld.z -= spanLamps;
      while (ld.z < playerZ - spanLamps + 25) ld.z += spanLamps;
      const rx = getTrackCurve(ld.z);
      const ry = getTrackElevation(ld.z);
      const yaw = Math.atan(getTrackSlopeX(ld.z));
      const xPos = rx + ld.side * (ROAD_WIDTH / 2 + 1.6);

      _dummy.position.set(xPos, ry + 3.6, ld.z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      lampPoleInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(xPos - ld.side * 0.85, ry + 7.05, ld.z);
      _dummy.updateMatrix();
      lampBulbInst.setMatrixAt(i, _dummy.matrix);
      _dummy.position.set(xPos-ld.side*1.8,ry+.045,ld.z);
      _dummy.rotation.set(0,yaw,0); _dummy.updateMatrix();
      lampPools.setMatrixAt(i,_dummy.matrix);
    }
    const nearest=lampData.filter(ld=>ld.z<playerZ+25 && ld.z>playerZ-100)
      .sort((a,b)=>Math.abs(a.z-playerZ)-Math.abs(b.z-playerZ));
    for(let i=0;i<streetLights.length;i++) {
      const ld=nearest[i], light=streetLights[i];
      light.visible=!!ld && light.intensity>0 && terrainMode!=='forest';
      if(ld) light.position.set(getTrackCurve(ld.z)+ld.side*(ROAD_WIDTH/2+1.6-.85),
        getTrackElevation(ld.z)+6.95,ld.z);
    }
    lampPools.instanceMatrix.needsUpdate=true;
    lampPoleInst.instanceMatrix.needsUpdate = true;
    lampBulbInst.instanceMatrix.needsUpdate = true;
    lampPoleInst.visible = lampBulbInst.visible = lampPools.visible = terrainMode !== 'forest';

    realPlants?.beginTrees(playerZ,getTrackCurve,sceneryDetail());
    for (const mesh of realPlants?.grass || []) mesh.visible = realPlants.grassVisible && terrainMode !== 'city';
    const spanTrees = TREE_COUNT * 2.8;
    for (let i = 0; i < TREE_COUNT; i++) {
      const td = treeData[i];
      while (td.z > playerZ + 25) td.z -= spanTrees;
      while (td.z < playerZ - spanTrees + 25) td.z += spanTrees;
      const side = i % 2 === 0 ? -1 : 1;
      td.xOff = side * (terrainMode === 'city' ? 10.8 + (i % 3) * .65 :
        terrainMode === 'forest' ? 8 + ((i * .6180339) % 1) * 61 :
        10 + ((i * .6180339) % 1) * 15);
      // Leave gaps and stagger countryside trees into irregular groups.
      const keepTree = terrainMode === 'forest' ||
        (terrainMode === 'city' ? i % 3 === 0 : ((i * .618034) % 1) > .42);
      if (terrainMode === 'country') {
        td.xOff = side * (11.5 + ((i * .7548777) % 1) * 20);
        td.scale = .65 + ((i * .4142136) % 1) * .65;
      }
      const rx = getTrackCurve(td.z);
      const distRatio = Math.min(1, Math.max(0, (Math.abs(td.xOff) - ROAD_WIDTH / 2 - 1.6) / 175));
      const hill = (td.xOff < 0
        ? ApexAssets.fbm(td.z * 0.015 + 1.2, 0.8, 3)
        : ApexAssets.fbm(td.z * 0.015 + 4.7, 2.3, 3)) * 14 * distRatio;
      const ry = getTrackElevation(td.z) + hill;

      if (realPlants?.trees && (terrainMode !== 'city' || i % 3 === 0)) {
        _dummy.position.set(rx + td.xOff, !keepTree ? -10000 : terrainHeight(td.z, td.xOff) - 0.06, td.z);
        _dummy.rotation.set(0, td.rotY, 0);
        _dummy.scale.setScalar(td.scale);
        _dummy.updateMatrix();
        const variant = terrainMode === 'forest' ? ['fir', 'tree', 'fir', 'coastal'][i % 4] :
          terrainMode === 'city' ? 'tree' : ['tree', 'coastal', 'tree', 'fir'][i % 4];
        realPlants.placeTree(i, _dummy.matrix, variant);
      }

      _dummy.position.set(rx + td.xOff, keepTree ? ry + 1.7 * td.scale : -10000, td.z);
      _dummy.rotation.set(0, td.rotY, 0);
      _dummy.scale.set(td.scale, td.scale, td.scale);
      _dummy.updateMatrix();
      treeTrunkInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(rx + td.xOff, keepTree ? ry + 4.3 * td.scale : -10000, td.z);
      _dummy.updateMatrix();
      treeCanopyInst.setMatrixAt(i * 4, _dummy.matrix);

      _dummy.rotation.set(0, td.rotY + Math.PI / 2, 0);
      _dummy.updateMatrix();
      treeCanopyInst.setMatrixAt(i * 4 + 1, _dummy.matrix);
      _dummy.position.set(rx + td.xOff + 0.65 * td.scale, keepTree ? ry + 3.65 * td.scale : -10000, td.z + 0.45 * td.scale);
      _dummy.rotation.set(0.22, td.rotY + 0.7, 0);
      _dummy.scale.setScalar(td.scale * 0.72);
      _dummy.updateMatrix();
      treeCanopyInst.setMatrixAt(i * 4 + 2, _dummy.matrix);
      _dummy.position.set(rx + td.xOff - 0.65 * td.scale, keepTree ? ry + 3.8 * td.scale : -10000, td.z - 0.45 * td.scale);
      _dummy.rotation.set(-0.22, td.rotY - 0.7, 0);
      _dummy.updateMatrix();
      treeCanopyInst.setMatrixAt(i * 4 + 3, _dummy.matrix);
    }
    treeTrunkInst.instanceMatrix.needsUpdate = true;
    treeCanopyInst.instanceMatrix.needsUpdate = true;
    treeTrunkInst.visible = treeCanopyInst.visible = !realPlants?.trees;

    const spanRocks = ROCK_COUNT * 11;
    for (let i = 0; i < ROCK_COUNT; i++) {
      const rk = rockData[i];
      while (rk.z > playerZ + 25) rk.z -= spanRocks;
      while (rk.z < playerZ - spanRocks + 25) rk.z += spanRocks;
      const rx = getTrackCurve(rk.z);
      const rockOffset = rk.xOff + Math.sign(rk.xOff) * (1 + ((i * .618034) % 1) * 5);
      const ry = terrainHeight(rk.z, rockOffset);
      _dummy.position.set(rx + rockOffset, ry + 0.12 * rk.scale, rk.z);
      _dummy.rotation.set(0, rk.rotY, 0);
      _dummy.scale.set(rk.scale * (0.8 + (i % 3) * .25), rk.scale * .72, rk.scale);
      _dummy.updateMatrix();
      rockInst.setMatrixAt(i, _dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    rockInst.visible = terrainMode !== 'city';

    const spanTufts = TUFT_COUNT * 0.85;
    for (let i = 0; i < TUFT_COUNT; i++) {
      const tf = tuftData[i];
      while (tf.z > playerZ + 25) tf.z -= spanTufts;
      while (tf.z < playerZ - spanTufts + 25) tf.z += spanTufts;
      const rx = getTrackCurve(tf.z);
      const ry = getTrackElevation(tf.z);
      _dummy.position.set(rx + tf.xOff, ry + 0.38 * tf.scale, tf.z);
      _dummy.rotation.set(0, tf.rotY, 0);
      _dummy.scale.set(tf.scale, tf.scale, tf.scale);
      _dummy.updateMatrix();
      tuftInst.setMatrixAt(i, _dummy.matrix);
      if (realPlants?.grass) {
        _dummy.position.set(rx + tf.xOff, terrainHeight(tf.z, tf.xOff) - 0.025, tf.z);
        _dummy.rotation.set(0, tf.rotY, 0);
        _dummy.scale.setScalar(tf.scale);
        _dummy.updateMatrix();
        realPlants.place(realPlants.grass, i, _dummy.matrix);
      }
    }
    tuftInst.instanceMatrix.needsUpdate = true;
    tuftInst.visible = !realPlants?.grass && (realPlants?.grassVisible ?? true);

    const spanPalms = PALM_COUNT * 15;
    for (let i = 0; i < PALM_COUNT; i++) {
      const pm = palmData[i];
      while (pm.z > playerZ + 25) pm.z -= spanPalms;
      while (pm.z < playerZ - spanPalms + 25) pm.z += spanPalms;
      const rx = getTrackCurve(pm.z);
      const ry = getTrackElevation(pm.z);
      if (realPlants?.trees && terrainMode !== 'city') {
        _dummy.position.set(rx + pm.xOff, terrainMode === 'city' ? -10000 : terrainHeight(pm.z, pm.xOff) - 0.06, pm.z);
        _dummy.rotation.set(0, i * 2.39996, 0);
        _dummy.scale.setScalar(pm.scale * 1.2);
        _dummy.updateMatrix();
        realPlants.placeTree(TREE_COUNT + i, _dummy.matrix, terrainMode === 'forest' ? 'fir' : 'coastal');
      }
      _dummy.position.set(rx + pm.xOff, ry + 3.5 * pm.scale, pm.z);
      _dummy.rotation.set(0, 0, pm.lean);
      _dummy.scale.set(pm.scale, pm.scale, pm.scale);
      _dummy.updateMatrix();
      palmTrunkInst.setMatrixAt(i, _dummy.matrix);

      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        const upper = f >= 8;
        const angle = (upper ? (f - 8) / 6 : f / 8) * Math.PI * 2 + i * 0.73;
        _dummy.position.set(rx + pm.xOff - pm.lean * 2.8, ry + 7.1 * pm.scale, pm.z);
        _dummy.rotation.set(0, angle, upper ? 0.50 : -0.05, 'YXZ');
        const s = pm.scale * (upper ? 0.72 : 1);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        palmFrondInst.setMatrixAt(i * FRONDS_PER_PALM + f, _dummy.matrix);
      }
    }
    if (realPlants?.trees && terrainMode !== 'city') {
      const spacing = 4;
      const first = Math.floor((playerZ + 28) / spacing);
      for (let i = 0; i < EXTRA_TREE_COUNT; i++) {
        const slot = first - i;
        if (terrainMode === 'country' && i % 5 !== 0) continue;
        const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
        const side = slot % 2 ? 1 : -1;
        const z = slot * spacing + hash(slot + 8) * 2;
        const offset = side * (terrainMode === 'forest' ? 18 + hash(slot + 17) * 80 : 70 + hash(slot + 17) * 35);
        _dummy.position.set(getTrackCurve(z) + offset, terrainHeight(z, offset) - .08, z);
        _dummy.rotation.set(0, hash(slot + 3) * Math.PI * 2, 0);
        _dummy.scale.setScalar(.8 + hash(slot + 4) * .7);
        _dummy.updateMatrix();
        realPlants.placeTree(TREE_COUNT + PALM_COUNT + i, _dummy.matrix,
          terrainMode === 'forest' ? ['fir', 'tree', 'fir', 'coastal'][i % 4] : 'tree');
      }
    }
    realPlants?.endTrees();
    palmTrunkInst.instanceMatrix.needsUpdate = true;
    palmFrondInst.instanceMatrix.needsUpdate = true;
    palmTrunkInst.visible = palmFrondInst.visible = !realPlants?.trees;

    const spanStuds = (STUD_COUNT / 2) * 8;
    for (let i = 0; i < STUD_COUNT; i++) {
      const sd = studData[i];
      while (sd.z > playerZ + 25) sd.z -= spanStuds;
      while (sd.z < playerZ - spanStuds + 25) sd.z += spanStuds;
      const rx = getTrackCurve(sd.z);
      const ry = getTrackElevation(sd.z);
      _dummy.position.set(rx + sd.xOff, ry + 0.025, sd.z);
      _dummy.rotation.set(0, Math.atan(getTrackSlopeX(sd.z)), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      studInst.setMatrixAt(i, _dummy.matrix);
    }
    studInst.instanceMatrix.needsUpdate = true;

    architecture.update(terrainMode, playerZ, getTrackCurve, terrainHeight, sceneryDetail());

    const spanChev = (CHEV_COUNT / 2) * 58;
    for (let i = 0; i < CHEV_COUNT; i++) {
      const cd = chevData[i];
      while (cd.z > playerZ + 25) cd.z -= spanChev;
      while (cd.z < playerZ - spanChev + 25) cd.z += spanChev;
      const rx = getTrackCurve(cd.z);
      const ry = getTrackElevation(cd.z);
      const yaw = Math.atan(getTrackSlopeX(cd.z)) + (cd.side > 0 ? Math.PI : 0);
      const xPos = rx + cd.side * (ROAD_WIDTH / 2 + 2.1);
      _dummy.position.set(xPos, ry + 1.1, cd.z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chevPostInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(xPos, ry + 1.95, cd.z);
      _dummy.updateMatrix();
      chevBoardInst.setMatrixAt(i, _dummy.matrix);
    }
    chevPostInst.instanceMatrix.needsUpdate = true;
    chevBoardInst.instanceMatrix.needsUpdate = true;

    const spanBushes = BUSH_COUNT * 4.8;
    for (let i = 0; i < BUSH_COUNT; i++) {
      const bd = bushData[i];
      while (bd.z > playerZ + 25) bd.z -= spanBushes;
      while (bd.z < playerZ - spanBushes + 25) bd.z += spanBushes;
      const rx = getTrackCurve(bd.z);
      const ry = getTrackElevation(bd.z);
      _dummy.position.set(rx + bd.xOff, ry + 0.35 * bd.scale, bd.z);
      _dummy.rotation.set(0, bd.rotY, 0);
      _dummy.scale.set(bd.scale * 1.2, bd.scale * 0.85, bd.scale * 1.2);
      _dummy.updateMatrix();
      bushInst.setMatrixAt(i, _dummy.matrix);
    }
    bushInst.instanceMatrix.needsUpdate = true;

    const spanFence = (FENCE_COUNT / 2) * 10;
    for (let i = 0; i < FENCE_COUNT; i++) {
      const fd = fenceData[i];
      while (fd.z > playerZ + 25) fd.z -= spanFence;
      while (fd.z < playerZ - spanFence + 25) fd.z += spanFence;
      const rx = getTrackCurve(fd.z);
      const ry = getTrackElevation(fd.z);
      _dummy.position.set(rx + fd.side * (ROAD_WIDTH / 2 + 2.4), ry + 0.55, fd.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      fencePostInst.setMatrixAt(i, _dummy.matrix);
    }
    fencePostInst.instanceMatrix.needsUpdate = true;

    const pRoadX = getTrackCurve(playerZ);
    const pRoadY = getTrackElevation(playerZ);
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const cl = cloudData[i];
      _dummy.position.set(pRoadX + cl.xOff, pRoadY + cl.y, playerZ + cl.zOff);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(cl.scale, cl.scale, 1);
      _dummy.updateMatrix();
      cloudInst.setMatrixAt(i, _dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MIST_COUNT; i++) {
      const ms = mistData[i];
      _dummy.position.set(pRoadX + ms.xOff, pRoadY + ms.y, playerZ + ms.zOff);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(ms.scale, ms.scale, 1);
      _dummy.updateMatrix();
      mistInst.setMatrixAt(i, _dummy.matrix);
    }
    mistInst.instanceMatrix.needsUpdate = true;
  }

  // Player Car (Deep Forza-style Burnt Metallic Orange) & GLTF Asset Pipeline with Fallback
  const playerCar = ApexAssets.createDetailedCarMesh(0xb83b0a, 'sports', true, contactShadowTex);
  playerCar.userData.isFleetPlayer = true;
  let vehicleReady = false, vehicleRequest = 0;
  const fleetStatus = document.getElementById('fleetStatus');
  playerCar.visible = false;
  function loadPlayerVehicle(id) {
    const request = ++vehicleRequest;
    vehicleReady = false;
    playerLoaded = false;
    playerLoadError = false;
    refreshLoadingScreen();
    startBtn.disabled = true;
    playerCar.visible = false;
    fleetStatus.textContent = 'Loading ' + ApexFleet.models[id].name + '…';
    ApexFleet.install(playerCar, id).then(() => {
      if (request !== vehicleRequest) return;
      vehicleReady = true;
      playerLoaded = true;
      playerCar.visible = true;
      refreshLoadingScreen();
    }).catch(() => {
      if (request !== vehicleRequest) return;
      fleetStatus.textContent = 'Vehicle failed to load. Select another car to retry.';
      playerLoadError = true;
      refreshLoadingScreen();
      startBtn.disabled = true;
    });
  }
  loadPlayerVehicle('lamborghini');
  carSelect.addEventListener('change', event => {
    const opt = carSelect.options[carSelect.selectedIndex];
    if (carPreviewName && opt) carPreviewName.textContent = opt.text;
    loadPlayerVehicle(event.target.value);
  });

  function cyclePlayerCar(dir) {
    const len = carSelect.options.length;
    carSelect.selectedIndex = (carSelect.selectedIndex + dir + len) % len;
    carSelect.dispatchEvent(new Event('change'));
  }
  if (prevCarBtn) prevCarBtn.addEventListener('click', () => cyclePlayerCar(-1));
  if (nextCarBtn) nextCarBtn.addEventListener('click', () => cyclePlayerCar(1));
  scene.add(playerCar);

  function createCheckerLine() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 32;
    const cx = c.getContext('2d');
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 2; y++) {
        cx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
        cx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 2.2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const startLineMesh = createCheckerLine();
  const finishLineMesh = createCheckerLine();

  const startGantry = new THREE.Group();
  const gPillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 7.6, 8), postMat);
  gPillarL.position.set(-ROAD_WIDTH / 2 - 1.2, 3.8, 0);
  const gPillarR = gPillarL.clone();
  gPillarR.position.x = ROAD_WIDTH / 2 + 1.2;
  const gBeam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.8, 0.4, 0.4), postMat);
  gBeam.position.set(0, 7.4, 0);
  const lightBox = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.35, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
  );
  lightBox.position.set(0, 7.2, 0.1);
  startGantry.add(gPillarL, gPillarR, gBeam, lightBox);

  const startLightBulbs = [];
  for (let i = 0; i < 3; i++) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 14), bulbMat);
    bulb.position.set(-1.5 + i * 1.5, 7.2, 0.32);
    startGantry.add(bulb);
    startLightBulbs.push(bulbMat);
  }
  scene.add(startGantry);

  // Cockpit Interior Overlay Mesh (visible only in COCKPIT camera)
  const cockpitGroup = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.25, 0.6), dashMat);
  dashTop.position.set(0, 0.92, -0.85);
  const wheelRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.025, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  wheelRing.position.set(-0.34, 0.96, -0.58);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.8 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.08), pillarMat);
  pillarL.position.set(-0.78, 1.25, -0.75);
  pillarL.rotation.z = -0.18;
  const pillarR = pillarL.clone();
  pillarR.position.x = 0.78;
  pillarR.rotation.z = 0.18;
  cockpitGroup.add(dashTop, wheelRing, pillarL, pillarR);
  cockpitGroup.visible = false;
  scene.add(cockpitGroup);

  // 5 AI Rival Racers with Distinct Vehicle Designs
  const rivalSpecs = [
    { model: 'porsche', color: 0x2563eb, type: 'coupe', baseTop: 67, pace: 0.96 },
    { model: 'bmw', color: 0xf59e0b, type: 'coupe', baseTop: 65, pace: 0.93 },
    { model: 'bugatti', color: 0x16a34a, type: 'sports', baseTop: 70, pace: 0.99 },
    { model: 'lamborghini', color: 0x7c3aed, type: 'sports', baseTop: 69, pace: 0.97 },
    { model: 'porsche', color: 0xe2e8f0, type: 'coupe', baseTop: 66, pace: 0.94 },
  ];
  const rivalCars = rivalSpecs.map((spec, idx) => {
    const mesh = ApexAssets.createDetailedCarMesh(spec.color, spec.type, false, contactShadowTex);
    mesh.visible = false;
    ApexFleet.install(mesh, spec.model).then(() => {
      mesh.visible = true;
      rivalsLoaded++;
      refreshLoadingScreen();
    }).catch(error => {
      rivalLoadError = true;
      refreshLoadingScreen();
      console.warn("Rival vehicle failed to load", spec.model, error);
    });
    scene.add(mesh);
    return {
      mesh,
      raceName: spec.model.charAt(0).toUpperCase() + spec.model.slice(1),
      finishTime: null,
      laneOffset: 0,
      targetLane: 0,
      z: 0,
      speed: 0,
      topSpeed: spec.baseTop,
      pace: spec.pace,
      sectorPhase: [0.5, 2.8, 4.6, 1.7, 3.7][idx],
      passCommit: 0,
      defendTime: 0,
      defendCooldown: 0,
      reactionDelay: [0.18, 0.26, 0.12, 0.22, 0.30][idx],
      roll: 0,
      yawOffset: 0,
      hitCooldown: 0,
    };
  });

  // Dynamic Braking & Drift Skid Marks Pool
  const skidPool = [];
  const skidGeo = new THREE.PlaneGeometry(0.24, 1.3);
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x090a0d, transparent: true, opacity: 0.55, depthWrite: false });
  function spawnSkidMarks() {
    const ry = getTrackElevation(playerZ) + 0.03;
    [-0.92, 0.92].forEach((wx) => {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = carYaw;
      m.position.set(carX + Math.cos(carYaw) * wx, ry, playerZ - Math.sin(carYaw) * wx);
      scene.add(m);
      skidPool.push({ mesh: m, life: 3.5 });
      if (skidPool.length > 90) {
        const old = skidPool.shift();
        scene.remove(old.mesh);
      }
    });
  }

  // Spark particles in local track coordinates, rendered on the circuit spline.
  const sparkPool = [];
  const sparkCapacity=180;
  let barrierSparkCooldown=0;
  function spawnSparks(x, y, z, count = 14, wallSide = 0) {
    for (let i = 0; i < count && sparkPool.length<sparkCapacity; i++) {
      const life=.20+Math.random()*.38;
      sparkPool.push({
        x:x+(Math.random()-.5)*.3, y, z:z+(Math.random()-.5)*.5,
        vx: wallSide ? -wallSide*(1+Math.random()*6) : (Math.random()-.5)*12,
        vy: 1+Math.random()*5, vz: 2+Math.random()*Math.min(25,5+speed*.35),
        life, maxLife:life, size:.018+Math.random()*.025,
      });
    }
  }

  // 3D Falling Rain Streaks (LineSegments — realistic motion-blurred streaks)
  const RAIN_COUNT = 900;
  const rainPositions = new Float32Array(RAIN_COUNT * 6);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const x = (Math.random() - 0.5) * 68;
    const y = Math.random() * 30;
    const z = (Math.random() - 0.5) * 85;
    rainPositions[i * 6] = x;
    rainPositions[i * 6 + 1] = y;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x - 0.08;
    rainPositions[i * 6 + 4] = y - 1.35;
    rainPositions[i * 6 + 5] = z + 0.55;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainPoints = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.42 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  // World-space tire mist persists after each car passes. A fixed pool avoids
  // allocating objects during a race.
  const sprayCapacity=1800;
  const sprayPos=new Float32Array(sprayCapacity*3);
  const spraySize=new Float32Array(sprayCapacity);
  const sprayAlpha=new Float32Array(sprayCapacity);
  const sprayParticles=Array.from({length:sprayCapacity},()=>({
    age:-1, life:1, x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0
  }));
  const sprayGeometry=new THREE.BufferGeometry();
  sprayGeometry.setAttribute('position',new THREE.BufferAttribute(sprayPos,3));
  sprayGeometry.setAttribute('aSize',new THREE.BufferAttribute(spraySize,1));
  sprayGeometry.setAttribute('aAlpha',new THREE.BufferAttribute(sprayAlpha,1));
  const sprayCanvas=document.createElement('canvas');
  sprayCanvas.width=sprayCanvas.height=64;
  const sprayCtx=sprayCanvas.getContext('2d');
  const sprayGradient=sprayCtx.createRadialGradient(32,32,0,32,32,31);
  sprayGradient.addColorStop(0,'rgba(255,255,255,.8)');
  sprayGradient.addColorStop(.45,'rgba(255,255,255,.35)');
  sprayGradient.addColorStop(1,'rgba(255,255,255,0)');
  sprayCtx.fillStyle=sprayGradient; sprayCtx.fillRect(0,0,64,64);
  const sprayMaterial=new THREE.ShaderMaterial({
    uniforms:{uSprite:{value:new THREE.CanvasTexture(sprayCanvas)},uHeight:{value:window.innerHeight}},
    vertexShader:`
      attribute float aSize;
      attribute float aAlpha;
      uniform float uHeight;
      varying float vAlpha;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(aSize*uHeight*projectionMatrix[1][1]*.5/max(1.0,-mv.z),1.0,90.0);
        vAlpha=aAlpha * (1.0-smoothstep(35.0,75.0,-mv.z));
      }`,
    fragmentShader:`
      uniform sampler2D uSprite;
      varying float vAlpha;
      void main(){
        float a=texture2D(uSprite,gl_PointCoord).a*vAlpha;
        gl_FragColor=vec4(.66,.73,.79,a);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    transparent:true,depthWrite:false
  });
  const sprayPoints=new THREE.Points(sprayGeometry,sprayMaterial);
  sprayPoints.frustumCulled=false; sprayPoints.visible=false; scene.add(sprayPoints);
  let sprayCursor=0;
  const sprayRates=Array(6).fill(0);
  function updateTireSpray(dt) {
    const wet=weatherSurface.wet.value;
    if(wet<.015) {
      sprayPoints.visible=false;
      for(const p of sprayParticles) p.age=-1;
      sprayRates.fill(0);
      return;
    }
    sprayPoints.visible=true;
    sprayMaterial.uniforms.uHeight.value=container.clientHeight || window.innerHeight;
    function emit(x,z,yaw,velocity,index) {
      if(velocity<3) return;
      sprayRates[index]+=dt*wet*Math.min(130,velocity*2.0);
      const amount=Math.floor(sprayRates[index]); sprayRates[index]-=amount;
      const sin=Math.sin(yaw), cos=Math.cos(yaw);
      for(let j=0;j<amount;j++) {
        const p=sprayParticles[sprayCursor++ % sprayCapacity];
        const side=j%2 ? -.88 : .88;
        p.x=x+cos*side+sin*1.15;
        p.z=z-sin*side+cos*1.15;
        p.y=getTrackElevation(p.z)+.08;
        p.age=0; p.life=.35+Math.random()*.48;
        const outward=Math.sign(side)*(1+Math.random()*3);
        p.vx=cos*outward+sin*(2+Math.random()*3);
        p.vz=-sin*outward+cos*(2+Math.random()*4);
        p.vy=.7+Math.random()*2.3;
        p.size=.06+Math.random()*.13;
      }
    }
    if(gameState==='playing') {
      emit(carX,playerZ,carYaw,speed,0);
      rivalCars.forEach((rc,i)=>emit(rc.mesh.position.x,rc.z,rc.mesh.rotation.y,rc.speed,i+1));
    }
    for(let i=0;i<sprayCapacity;i++) {
      const p=sprayParticles[i];
      if(p.age<0) { sprayAlpha[i]=0; continue; }
      p.age+=dt;
      if(p.age>=p.life) {p.age=-1; sprayAlpha[i]=0; continue;}
      const t=p.age/p.life;
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
      p.vy-=3.2*dt; p.vx*=Math.exp(-1.8*dt);
      sprayPos[i*3]=p.x; sprayPos[i*3+1]=Math.max(getTrackElevation(p.z)+.04,p.y);
      sprayPos[i*3+2]=p.z;
      spraySize[i]=p.size*(1+5*t);
      sprayAlpha[i]=wet*.24*(1-t)*(1-t);
    }
    sprayGeometry.attributes.position.needsUpdate=true;
    sprayGeometry.attributes.aSize.needsUpdate=true;
    sprayGeometry.attributes.aAlpha.needsUpdate=true;
  }

  // Weather & Time-of-Day System
  const WEATHER_MODES = ['clear', 'cloudy', 'sunset', 'night', 'rain', 'storm'];
  const WEATHER_CFG = {
    clear: {
      label: 'CLEAR', icon: '☀️', top: 0x16427d, horizon: 0xb6d3eb, fogColor: 0x9ec0de,
      fogDensity: 0.0016, sunInt: 1.15, hemiInt: 0.68, clouds: 0.25, roadRough: 0.85, roadEnv: 0.65, rain: false, storm: false, night: false,
    },
    cloudy: {
      label: 'CLOUDY', icon: '⛅', top: 0x3b5978, horizon: 0xb6c7d6, fogColor: 0xaabbc9,
      fogDensity: 0.0032, sunInt: 0.95, hemiInt: 0.85, clouds: 0.68, roadRough: 0.82, roadEnv: 0.8, rain: false, storm: false, night: false,
    },
    sunset: {
      label: 'SUNSET', icon: '🌅', top: 0x1e2952, horizon: 0xf59e56, fogColor: 0xd98254,
      fogDensity: 0.0024, sunInt: 1.55, hemiInt: 0.72, clouds: 0.45, roadRough: 0.78, roadEnv: 1.05, rain: false, storm: false, night: false,
    },
    night: {
      label: 'NIGHT', icon: '🌙', top: 0x030712, horizon: 0x0f172a, fogColor: 0x0b1120,
      fogDensity: 0.0038, sunInt: 0.18, hemiInt: 0.22, clouds: 0.18, roadRough: 0.72, roadEnv: 0.65, rain: false, storm: false, night: true,
    },
    rain: {
      label: 'RAIN', icon: '🌧️', top: 0x1e293b, horizon: 0x64748b, fogColor: 0x526070,
      fogDensity: 0.0038, sunInt: 0.52, hemiInt: 0.36, clouds: 0.92, roadRough: 0.24, roadEnv: 0.95, rain: true, storm: false, night: false,
    },
    storm: {
      label: 'STORM', icon: '⛈️', top: 0x0f172a, horizon: 0x334155, fogColor: 0x2b3648,
      fogDensity: 0.0048, sunInt: 0.32, hemiInt: 0.28, clouds: 0.98, roadRough: 0.22, roadEnv: 0.95, rain: true, storm: true, night: true,
    },
  };
  const environmentLightLevels = new Map();
  function updateEnvironmentLighting(discover = false) {
    const cfg=WEATHER_CFG[currentWeather];
    const level=cfg?.night ? .16 : currentWeather==='rain' ? .47 : currentWeather==='cloudy' ? .72 : 1;
    if(discover) scene.traverse(obj=>{
      if(!obj.material) return;
      for(const mat of (Array.isArray(obj.material) ? obj.material : [obj.material])) {
        if(!mat || !mat.isMeshStandardMaterial) continue;
        if(!environmentLightLevels.has(mat)) environmentLightLevels.set(mat,mat.envMapIntensity);
      }
    });
    for(const [mat,base] of environmentLightLevels) mat.envMapIntensity=base*level;
  }
  const weatherMaterialState = new Map();
  let surfaceRefresh = 0;
  let materialRefreshTimer;
  window.addEventListener('apex-model-loaded',()=>{
    clearTimeout(materialRefreshTimer);
    materialRefreshTimer=setTimeout(()=>{
      updateEnvironmentLighting(true);
      updateWeatherSurfaces(weatherSurface.wet.value,true);
    },250);
  });
  function updateWeatherSurfaces(wet, discover = false) {
    if(discover) scene.traverse(obj => {
      if(!obj.material) return;
      const list=Array.isArray(obj.material) ? obj.material : [obj.material];
      for(const mat of list) {
        if(!mat.userData.weatherSurface || weatherMaterialState.has(mat)) continue;
        weatherMaterialState.set(mat,{color:mat.color?.clone(),roughness:mat.roughness});
      }
    });
    for(const [mat,base] of weatherMaterialState) {
      if(base.color) {
        mat.color.copy(base.color);
        mat.color.r *= 1-.12*wet;
        mat.color.g *= 1-.09*wet;
        mat.color.b *= 1-.06*wet;
      }
      if(base.roughness !== undefined) mat.roughness=THREE.MathUtils.lerp(base.roughness,
        Math.max(.16,base.roughness*.68),wet);
    }
  }
  let currentWeather = 'clear';
  let lightningTimer = 4;
  let lightningFlash = 0;

  function applyWeather(mode) {
    currentWeather = mode;
    const cfg = WEATHER_CFG[mode] || WEATHER_CFG.clear;
    skyUniforms.uTopColor.value.setHex(cfg.top);
    skyUniforms.uHorizonColor.value.setHex(cfg.horizon);
    skyUniforms.uCloudCover.value = cfg.clouds;
    skyUniforms.uDaylight.value = cfg.night ? 0 : mode === 'rain' ? .28 : mode === 'cloudy' ? .55 : 1;
    lampPoolMat.opacity=cfg.night ? .32 : mode==='rain' ? .10 : 0;
    for(const light of streetLights) {
      light.intensity=cfg.night ? 28 : mode==='rain' ? 8 : 0;
      light.visible=light.intensity>0 && terrainMode!=='forest';
    }
    // Unlit cloud and mist sprites also need weather-dependent colors.
    cloudInst.material.color.setHex(cfg.night ? 0x253753 : mode==='rain' ? 0x788697 : 0xffffff);
    mistInst.material.color.setHex(cfg.night ? 0x394b65 : mode==='rain' ? 0x8898a8 : 0xdbeafe);
    mistInst.material.opacity=cfg.night ? .075 : .16;
    lampBulbInst.material.color.setHex(cfg.night || mode==='rain' ? 0xffd497 : 0xbcb9a8);

    fog.color.setHex(cfg.fogColor);
    fog.density = cfg.fogDensity;
    sunLight.intensity = cfg.sunInt;
    hemiLight.intensity = cfg.hemiInt;
    sunLight.color.setHex(cfg.night ? 0xa9c6ff : mode==='sunset' ? 0xffb66f : 0xfff0d4);
    hemiLight.color.setHex(cfg.night ? 0x92aee5 : 0xd1e3ff);
    hemiLight.groundColor.setHex(cfg.night ? 0x292d40 : 0x807568);
    updateEnvironmentLighting(true);
    updateWeatherSurfaces(weatherSurface.wet.value,true);

    asphaltMat.roughness = cfg.roadRough;
    asphaltMat.envMapIntensity = cfg.roadEnv;
    rainPoints.visible = cfg.rain;

    weatherLabel.textContent = cfg.label;
    weatherBtn.firstChild.textContent = cfg.icon + ' ';
    weatherSelect.value = mode;
  }

  // Camera Modes & Driving Assists
  const CAMERA_MODES = ['CHASE', 'HOOD', 'COCKPIT', 'BUMPER', 'CINEMATIC'];
  let camModeIdx = 0;
  let manualTrans = false;
  let manualGear = 1;
  let absEnabled = true;
  let tcEnabled = true;

  // Game State
  let gameState = 'menu';
  let countdownTimer = 0;
  let lastBeepStep = 4;
  let raceTime = 0;
  let finishElapsed = 0;
  let playerFinishTime = null;
  let playerZ = 0;
  let carX = 0;
  let carYaw = 0;
  let playerOffset = 0;
  let steerAngle = 0;
  let bodyRoll = 0;
  let suspPitch = 0;
  let speed = 0;
  let prevSpeed = 0;
  let nitro = 100;
  let score = 0;
  let topSpeedKmh = 0;
  let bestScore = Number(localStorage.getItem('apex_horizon_best') || 0);
  let lastTime = 0;
  let hudElapsed = 1;
  let shakeTime = 0;
  let lastGear = 0;

  bestVal.textContent = bestScore.toLocaleString();
  const keys = { left: false, right: false, up: false, down: false, nitro: false };

  // Professional Web Audio API Mixer & Multi-Layer Sound Engine
  let audioCtx = null;
  let masterGain = null;
  let engineBus = null;
  let sfxBus = null;
  let envBus = null;
  let engOsc1 = null;
  let engOsc2 = null;
  let engFilter = null;
  let engOutGain = null;
  let tireRollGain = null;
  let tireScreechGain = null;
  let windGain = null;
  let rainGain = null;
  let soundEnabled = true;

  function createNoiseBuffer(ctx) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioCtx = new AudioContext();

    masterGain = audioCtx.createGain();
    engineBus = audioCtx.createGain();
    sfxBus = audioCtx.createGain();
    envBus = audioCtx.createGain();

    engineBus.connect(masterGain);
    sfxBus.connect(masterGain);
    envBus.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    applyMixerVolumes();

    // Multi-harmonic Engine (sawtooth cylinder + sub-bass exhaust triangle)
    engOsc1 = audioCtx.createOscillator();
    engOsc2 = audioCtx.createOscillator();
    engFilter = audioCtx.createBiquadFilter();
    engOutGain = audioCtx.createGain();
    engOsc1.type = 'sawtooth';
    engOsc2.type = 'triangle';
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;
    engOutGain.gain.value = 0;
    engOsc1.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engOutGain);
    engOutGain.connect(engineBus);
    engOsc1.start();
    engOsc2.start();

    const noiseBuf = createNoiseBuffer(audioCtx);

    // Tire Rolling Noise
    const rollSrc = audioCtx.createBufferSource();
    rollSrc.buffer = noiseBuf;
    rollSrc.loop = true;
    const rollFilter = audioCtx.createBiquadFilter();
    rollFilter.type = 'bandpass';
    rollFilter.frequency.value = 320;
    tireRollGain = audioCtx.createGain();
    tireRollGain.gain.value = 0;
    rollSrc.connect(rollFilter);
    rollFilter.connect(tireRollGain);
    tireRollGain.connect(sfxBus);
    rollSrc.start();

    // Tire Screech Noise
    const screechSrc = audioCtx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;
    const screechFilter = audioCtx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 6.5;
    tireScreechGain = audioCtx.createGain();
    tireScreechGain.gain.value = 0;
    screechSrc.connect(screechFilter);
    screechFilter.connect(tireScreechGain);
    tireScreechGain.connect(sfxBus);
    screechSrc.start();

    // Wind Rush Noise
    const windSrc = audioCtx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 500;
    windGain = audioCtx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(envBus);
    windSrc.start();

    // Rain Ambience
    const rainSrc = audioCtx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainFilter = audioCtx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1800;
    rainGain = audioCtx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(envBus);
    rainSrc.start();
  }

  function applyMixerVolumes() {
    if (!audioCtx) return;
    masterGain.gain.setTargetAtTime(soundEnabled ? volMaster.value / 100 : 0, audioCtx.currentTime, 0.04);
    engineBus.gain.setTargetAtTime(volEngine.value / 100, audioCtx.currentTime, 0.04);
    sfxBus.gain.setTargetAtTime(volSfx.value / 100, audioCtx.currentTime, 0.04);
    envBus.gain.setTargetAtTime(volEnv.value / 100, audioCtx.currentTime, 0.04);
  }

  function updateDynamicAudio(speedRatio, rpmRatio, isBoosting, isScreeching, onGrass) {
    if (!audioCtx || !engOutGain) return;
    const active = soundEnabled && (gameState === 'playing' || gameState === 'countdown');
    const t = audioCtx.currentTime;
    if (!active) {
      engOutGain.gain.setTargetAtTime(0, t, 0.05);
      tireRollGain.gain.setTargetAtTime(0, t, 0.05);
      tireScreechGain.gain.setTargetAtTime(0, t, 0.05);
      windGain.gain.setTargetAtTime(0, t, 0.05);
      rainGain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }

    const baseFreq = 46 + rpmRatio * 125 + (isBoosting ? 28 : 0);
    engOsc1.frequency.setTargetAtTime(baseFreq, t, 0.04);
    engOsc2.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);
    engFilter.frequency.setTargetAtTime(260 + rpmRatio * 720, t, 0.05);
    engOutGain.gain.setTargetAtTime(0.06 + speedRatio * 0.06, t, 0.05);

    const rollVol = gameState === 'playing' ? speedRatio * (onGrass ? 0.14 : 0.05) : 0;
    tireRollGain.gain.setTargetAtTime(rollVol, t, 0.06);
    tireScreechGain.gain.setTargetAtTime(isScreeching ? 0.075 : 0, t, 0.04);
    windGain.gain.setTargetAtTime(speedRatio * speedRatio * 0.08, t, 0.08);
    rainGain.gain.setTargetAtTime((currentWeather === 'rain' || currentWeather === 'storm') ? 0.09 : 0, t, 0.15);
  }

  function playGearShiftThump() {
    if (!audioCtx || !soundEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, audioCtx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.09, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(engineBus);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.09);
  }

  function playBeep(freq, duration = 0.14) {
    if (!audioCtx || !soundEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(audioCtx.currentTime + duration + 0.02);
  }

  function playBumpSound(intensity = 0.5) {
    if (!audioCtx || !soundEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + intensity * 60, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(32, audioCtx.currentTime + 0.18);
    gain.gain.setValueAtTime(Math.min(0.32, 0.1 + intensity * 0.2), audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(sfxBus);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.19);
  }

  function playCrashSound() {
    if (!audioCtx || !soundEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(26, audioCtx.currentTime + 0.48);
    gain.gain.setValueAtTime(0.28, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.48);
    osc.connect(gain);
    gain.connect(sfxBus);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
  }

  function positionWorld(dt = 0) {
    // The finish camera looks back toward approaching cars. Keep the road
    // extending behind the line even after the player has coasted past it.
    const ribbonCenter = gameState === 'finishing' ? -RACE_DISTANCE + 100 : playerZ;
    updateHighwayRibbons(ribbonCenter);
    updateInstancedScenery();

    const totalSpan = PROP_COUNT * PROP_SPACING;
    for (const prop of sceneryProps) {
      while (prop.z > playerZ + 25) prop.z -= totalSpan;
      while (prop.z < playerZ - totalSpan + 25) prop.z += totalSpan;
      prop.group.position.set(getTrackCurve(prop.z), getTrackElevation(prop.z), prop.z);
      prop.group.rotation.y = Math.atan(getTrackSlopeX(prop.z));
    }

    const pRoadX = getTrackCurve(playerZ);
    const pRoadY = getTrackElevation(playerZ);
    skyDome.position.set(pRoadX, pRoadY, playerZ);
    mountainRing.position.set(pRoadX, pRoadY, playerZ);
    volShaftGroup.position.set(pRoadX, pRoadY, playerZ);
    volShaftGroup.visible = !WEATHER_CFG[currentWeather]?.night && !WEATHER_CFG[currentWeather]?.rain;

    if (rainPoints.visible) {
      rainPoints.position.set(carX, pRoadY, playerZ - 16);
    }

    const startZ = -30;
    startLineMesh.position.set(getTrackCurve(startZ), getTrackElevation(startZ) + 0.03, startZ);
    startLineMesh.rotation.z = Math.atan(getTrackSlopeX(startZ));
    startGantry.position.set(getTrackCurve(startZ), getTrackElevation(startZ), startZ);
    startGantry.rotation.y = Math.atan(getTrackSlopeX(startZ));

    const finishZ = -RACE_DISTANCE;
    finishLineMesh.position.set(getTrackCurve(finishZ), getTrackElevation(finishZ) + 0.03, finishZ);
    finishLineMesh.rotation.z = Math.atan(getTrackSlopeX(finishZ));

    for (const rc of rivalCars) {
      const roadX = getTrackCurve(rc.z);
      const roadY = getTrackElevation(rc.z);
      const slope = getTrackSlopeX(rc.z);
      rc.mesh.position.set(roadX + rc.laneOffset, roadY, rc.z);
      rc.mesh.rotation.y = Math.atan(slope) + rc.yawOffset;
      rc.mesh.rotation.z = rc.roll;
    }

    playerCar.position.set(carX, pRoadY, playerZ);
    playerCar.rotation.y = carYaw;

    const ud = playerCar.userData;
    ud.chassisGroup.rotation.z = bodyRoll * 0.12;
    ud.chassisGroup.rotation.x = suspPitch;

    for (const w of ud.wheels) w.rotation.x -= speed * dt / 0.36;
    for (const w of ud.fleetWheels || []) w.rotation.x -= speed * dt / 0.36;
    if (ud.fleetModel) {
      ud.fleetModel.rotation.z = bodyRoll * 0.12;
      ud.fleetModel.rotation.x = suspPitch;
    }
    for (const pivot of ud.frontPivots) pivot.rotation.y = -steerAngle * 0.42;

    const lightingWeather=WEATHER_CFG[currentWeather] || WEATHER_CFG.clear;
    const headlightsOn=lightingWeather.rain || lightingWeather.night;
    const braking=gameState === 'playing' && keys.down && speed > 0.5;
    ApexFleet.updateLights(playerCar,headlightsOn,braking,lightingWeather.rain);
    for(const rc of rivalCars) {
      ApexFleet.updateLights(rc.mesh,headlightsOn,!!rc.braking,lightingWeather.rain);
    }
    ud.tailMat.emissiveIntensity = braking ? 2.8 : 0.7;
    const blinkOn = Math.floor(performance.now() / 220) % 2 === 0;
    ud.indMatL.color.setHex(keys.left && blinkOn ? 0xf59e0b : 0x332200);
    ud.indMatR.color.setHex(keys.right && blinkOn ? 0xf59e0b : 0x332200);

    const isBoosting = gameState === 'playing' && keys.nitro && nitro > 0 && speed > 10;
    ud.flameL.visible = isBoosting;
    ud.flameR.visible = isBoosting;
    if (isBoosting) {
      const s = 0.8 + Math.random() * 0.6;
      ud.flameL.scale.set(1, 1, s);
      ud.flameR.scale.set(1, 1, s);
    }

    sunLight.position.set(pRoadX + 55, pRoadY + 85, playerZ - 35);
    sunLight.target.position.set(pRoadX, pRoadY, playerZ - 20);
  }

  let smoothCamDist = 7.2;
  let menuOrbitAngle = 0.55;
  let menuOrbitTarget = 0.55;
  let isDraggingShowroom = false;
  let lastDragX = 0;

  container.addEventListener('pointerdown', (e) => {
    if (gameState !== 'menu') return;
    isDraggingShowroom = true;
    lastDragX = e.clientX;
  });
  window.addEventListener('pointermove', (e) => {
    if (!isDraggingShowroom || gameState !== 'menu') return;
    const dx = e.clientX - lastDragX;
    lastDragX = e.clientX;
    menuOrbitTarget -= dx * 0.008;
  });
  window.addEventListener('pointerup', () => { isDraggingShowroom = false; });
  window.addEventListener('pointercancel', () => { isDraggingShowroom = false; });
  window.addEventListener('blur', () => { isDraggingShowroom = false; });

  function updateCamera(dt, snap = false) {
    const mode = CAMERA_MODES[camModeIdx];
    const speedRatio = speed / MAX_SPEED;
    const isBoosting = gameState === 'playing' && keys.nitro && nitro > 0 && speed > 10;
    const pRoadY = getTrackElevation(playerZ);

    if (gameState === 'menu') {
      playerCar.visible = true;
      cockpitGroup.visible = false;
      if (!isDraggingShowroom) menuOrbitTarget += 0.32 * dt;
      menuOrbitAngle += (menuOrbitTarget-menuOrbitAngle)*(1-Math.exp(-14*dt));
      const dist = 6.2;
      if(Math.abs(camera.fov-50)>.01) {
        camera.fov += (50 - camera.fov) * (snap ? 1 : 1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
      camera.position.set(
        carX + Math.sin(carYaw + menuOrbitAngle) * dist,
        pRoadY + 1.85,
        playerZ + Math.cos(carYaw + menuOrbitAngle) * dist
      );
      camera.lookAt(carX, pRoadY + 0.72, playerZ);
      return;
    }

    playerCar.visible = mode !== 'COCKPIT';
    cockpitGroup.visible = mode === 'COCKPIT';

    const targetFov = mode === 'CHASE' ? 58 + Math.min(1, speedRatio) * 2
      : mode === 'CINEMATIC' ? 48 + Math.min(1, speedRatio) * 2
      : 66 + Math.min(1, speedRatio) * 8 + (isBoosting ? 3 : 0);
    camera.fov += (targetFov - camera.fov) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    camera.updateProjectionMatrix();

    if (mode === 'CHASE') {
      const targetDist = 7.2;
      smoothCamDist += (targetDist - smoothCamDist) * (snap ? 1 : 1 - Math.exp(-8 * dt));
      const camHeight = 2.62;
      // Follow the road heading so steering does not swing the camera around the car.
      const roadYaw = Math.atan(getTrackSlopeX(playerZ));
      const viewYaw = roadYaw + (carYaw - roadYaw) * 0.22;
      const targetCamX = carX + Math.sin(viewYaw) * smoothCamDist;
      const targetCamY = pRoadY + camHeight;

      const damp = snap ? 1 : 1 - Math.exp(-14 * dt);
      camera.position.x += (targetCamX - camera.position.x) * damp;
      camera.position.y += (targetCamY - camera.position.y) * damp;
      camera.position.z = playerZ + Math.cos(viewYaw) * smoothCamDist;

      if (shakeTime > 0) {
        const phase=raceTime*65, amplitude=Math.min(.08,shakeTime*.45);
        camera.position.x += Math.sin(phase)*amplitude;
        camera.position.y += Math.cos(phase*1.31)*amplitude;
      }

      camera.lookAt(
        carX - Math.sin(viewYaw) * 16,
        getTrackElevation(playerZ - 16) * 0.4 + pRoadY * 0.6 + 1.05,
        playerZ - Math.cos(viewYaw) * 16
      );
      camera.rotation.z += (-bodyRoll * 0.035 - camera.rotation.z) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    } else if (mode === 'HOOD') {
      camera.position.set(carX - Math.sin(carYaw) * 0.35, pRoadY + 1.38, playerZ - Math.cos(carYaw) * 0.35);
      camera.lookAt(carX - Math.sin(carYaw) * 20, pRoadY + 1.15, playerZ - Math.cos(carYaw) * 20);
      camera.rotation.z = -bodyRoll * 0.025;
    } else if (mode === 'BUMPER') {
      camera.position.set(carX - Math.sin(carYaw) * 2.1, pRoadY + 0.58, playerZ - Math.cos(carYaw) * 2.1);
      camera.lookAt(carX - Math.sin(carYaw) * 22, pRoadY + 0.55, playerZ - Math.cos(carYaw) * 22);
      camera.rotation.z = -bodyRoll * 0.02;
    } else if (mode === 'CINEMATIC') {
      // Rear three-quarter view reveals the side profile and rear bodywork.
      const angle = 0.72 + Math.sin(performance.now() * 0.00035) * 0.12;
      const dist = 6.1;
      camera.position.set(
        carX + Math.sin(carYaw + angle) * dist,
        pRoadY + 1.85,
        playerZ + Math.cos(carYaw + angle) * dist
      );
      camera.lookAt(carX, pRoadY + 0.85, playerZ);
    } else {
      // COCKPIT
      cockpitGroup.position.set(carX, pRoadY, playerZ);
      cockpitGroup.rotation.y = carYaw;
      wheelRing.rotation.z = -steerAngle * 0.85;
      camera.position.set(carX - Math.sin(carYaw) * 0.15, pRoadY + 1.18, playerZ - Math.cos(carYaw) * 0.15);
      camera.lookAt(carX - Math.sin(carYaw) * 20, pRoadY + 1.1, playerZ - Math.cos(carYaw) * 20);
    }

    // Radial Speed Motion Blur
    if (motionBlurPass) {
      const highSpeed = Math.max(0, Math.min(1, (speedRatio - 0.58) / 0.42));
      const blurTarget = gameState === 'playing' && speedBlurToggle.checked
        ? highSpeed * highSpeed * (isBoosting ? 0.065 : 0.042)
        : 0;
      motionBlurPass.uniforms.uStrength.value += (blurTarget - motionBlurPass.uniforms.uStrength.value) * (snap ? 1 : 1 - Math.exp(-6 * dt));
    }

    // Speed Vignette
    const vigOpacity = Math.max(0, Math.min(1, (speedRatio - 0.55) * 1.8 + (isBoosting ? 0.35 : 0)));
    speedVignette.style.opacity = String(vigOpacity.toFixed(2));
  }

  function resetStartingGrid() {
    const gridSlots = ApexCircuit.gridSlots;
    for (let i = 0; i < rivalCars.length; i++) {
      const rc = rivalCars[i];
      const slot = gridSlots[i];
      rc.z = slot.z;
      rc.laneOffset = slot.lane;
      rc.targetLane = slot.lane;
      rc.speed = 0;
      rc.roll = 0;
      rc.yawOffset = 0;
      rc.hitCooldown = 0;
      rc.finishTime = null;
      rc.passCommit = 0;
      rc.defendTime = 0;
      rc.defendCooldown = 0;
    }
  }

  function resetPlayerGridPosition() {
    // The player has a separate slot behind the five AI cars.
    playerZ=0;
    playerOffset=0;
    carX=getTrackCurve(playerZ)+playerOffset;
    carYaw=Math.atan(getTrackSlopeX(playerZ));
  }

  function getPlayerPosition() {
    let rank = 1;
    for (const rc of rivalCars) {
      if (rc.z < playerZ) rank++;
    }
    return rank;
  }
  function trackDelta(a,b) {
    return a-b;
  }
  // Shared longitudinal model keeps the player and rivals on comparable machinery.
  function engineAcceleration(v) {
    return 15 / (1 + v / 40);
  }
  function airResistance(v) {
    return 0.00065 * v * v;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(1).padStart(4, '0');
    return `${String(m).padStart(2, '0')}:${s}`;
  }

  function drawMinimap() {
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    minimapCtx.clearRect(0,0,w,h);
    minimapCtx.strokeStyle='#8497aa'; minimapCtx.lineWidth=5;
    minimapCtx.beginPath(); minimapCtx.moveTo(w/2,h-12); minimapCtx.lineTo(w/2,12); minimapCtx.stroke();
    const dot=(z,color,r)=>{
      const y=h-12-Math.max(0,Math.min(1,-z/ApexCircuit.length))*(h-24);
      minimapCtx.fillStyle=color; minimapCtx.beginPath();
      minimapCtx.arc(w/2,y,r,0,Math.PI*2); minimapCtx.fill();
    };
    rivalCars.forEach(r=>dot(r.z,'#38bdf8',3)); dot(playerZ,'#f97316',4.5);
  }
  function playThunder() {
    if (!audioCtx || !soundEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(24, audioCtx.currentTime + 1.1);
    gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.1);
    osc.connect(gain);
    gain.connect(envBus);
    osc.start();
    osc.stop(audioCtx.currentTime + 1.15);
  }

  function update(dt) {
    const wetTarget=WEATHER_CFG[currentWeather]?.rain ? 1 : 0;
    weatherSurface.wet.value += (wetTarget-weatherSurface.wet.value)*(1-Math.exp(-1.8*dt));
    weatherSurface.time.value += dt;
    surfaceRefresh -= dt;
    if(surfaceRefresh <= 0) {
      updateWeatherSurfaces(weatherSurface.wet.value);
      surfaceRefresh = .5;
    }

    // Lightning & Thunder in Storm mode
    if (WEATHER_CFG[currentWeather]?.storm) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 4 + Math.random() * 6;
        lightningFlash = 0.28;
        playThunder();
      }
      if (lightningFlash > 0) {
        lightningFlash = Math.max(0, lightningFlash - dt);
        sunLight.intensity = lightningFlash > 0.14 ? 4.5 : WEATHER_CFG.storm.sunInt;
      }
    }

    // Animate 3D rain streaks
    if (rainPoints.visible) {
      const arr = rainGeo.attributes.position.array;
      const dy = 42 * dt;
      const dz = (18 + speed * 0.45) * dt;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const idx = i * 6;
        arr[idx + 1] -= dy;
        arr[idx + 2] += dz;
        arr[idx + 4] -= dy;
        arr[idx + 5] += dz;
        if (arr[idx + 1] < 0) {
          const ny = 28 + Math.random() * 4;
          const nz = (Math.random() - 0.5) * 85;
          arr[idx + 1] = ny;
          arr[idx + 2] = nz;
          arr[idx + 4] = ny - 1.35;
          arr[idx + 5] = nz + 0.55;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (gameState === 'countdown') {
      countdownTimer -= dt;
      const step = Math.ceil(countdownTimer);
      if (step < lastBeepStep && step >= 1) {
        lastBeepStep = step;
        countdownOverlay.textContent = String(step);
        countdownOverlay.classList.remove('go');
        countdownOverlay.style.animation = 'none';
        void countdownOverlay.offsetWidth;
        countdownOverlay.style.animation = '';
        const litCount = 4 - step;
        startLightBulbs.forEach((m, idx) => m.color.setHex(idx < litCount ? 0xef4444 : 0x334155));
        playBeep(520, 0.14);
      }

      const revRpm = keys.up ? 0.68 : 0.18;
      setTachRpm(revRpm);
      updateDynamicAudio(0.05, revRpm, false, false, false);
      positionWorld(dt);
      updateCamera(dt);

      if (countdownTimer <= 0) {
        gameState = 'playing';
        countdownOverlay.textContent = 'GO!';
        countdownOverlay.classList.add('go');
        countdownOverlay.style.animation = 'none';
        void countdownOverlay.offsetWidth;
        countdownOverlay.style.animation = '';
        startLightBulbs.forEach((m) => m.color.setHex(0x22c55e));
        playBeep(880, 0.28);
        setTimeout(() => countdownOverlay.classList.add('hidden'), 650);
      }
      return;
    }

    if (gameState === 'finishing') {
      updateFinishScene(dt);
      return;
    }
    if (gameState !== 'playing') {
      positionWorld(dt);
      updateCamera(dt);
      return;
    }

    raceTime += dt;
    const onShoulder = Math.abs(playerOffset) > ROAD_WIDTH / 2 - 1.1;
    const onGrass = Math.abs(playerOffset) > ROAD_WIDTH / 2 + 1.5;
    const isBoosting = keys.nitro && nitro > 0 && speed > 8;
    const currentMax = isBoosting ? NITRO_MAX_SPEED : MAX_SPEED;

    if (isBoosting) {
      nitro = Math.max(0, nitro - 28 * dt);
    } else {
      nitro = Math.min(100, nitro + 8 * dt);
    }

    prevSpeed = speed;
    const speedKmhNow = speed * 3.6;
    const aeroDrag = airResistance(speed);
    const activeGear = manualTrans ? manualGear : (speedKmhNow < 5 ? 0 : Math.min(6, Math.floor(speedKmhNow / 44) + 1));
    const gearMaxSpd = activeGear === 0 ? 15 : activeGear * 12.5;
    const torqueCurve = manualTrans && speed > gearMaxSpd ? 0.35 : 1.0;

    if (keys.up || isBoosting) {
      const traction = onGrass ? 0.78 : !tcEnabled && (currentWeather === 'rain' || currentWeather === 'storm') ? 0.72 : 1.0;
      const engineAccel=engineAcceleration(speed);
      speed += ((engineAccel + (isBoosting ? 9 : 0)) * torqueCurve * traction - aeroDrag) * dt;
    } else if (keys.down) {
      const brakePower = absEnabled ? 13.5 : 10.5;
      speed -= (brakePower + aeroDrag) * dt;
    } else {
      speed -= (1.1 + aeroDrag) * dt;
    }

    // Loose ground adds resistance at speed. It must still allow the engine
    // to pull away while the accelerator is held.
    const offRoad = Math.max(0, Math.min(1, (Math.abs(playerOffset) - (ROAD_WIDTH / 2 - 1.1)) / 2.6));
    const groundResistance = Math.min(24, Math.max(0, speed - 20) * 1.8);
    speed -= groundResistance * offRoad * dt;

    speed = Math.max(0, Math.min(currentMax, speed));
    const accelDelta = (speed - prevSpeed) / Math.max(0.001, dt);
    const targetPitch = Math.max(-0.045, Math.min(0.045, -accelDelta * 0.0012));
    suspPitch += (targetPitch - suspPitch) * Math.min(1, 8 * dt);

    const speedRatio = speed / MAX_SPEED;
    const targetSteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const steerRate = targetSteer !== 0 ? 7.5 : 11.0;
    steerAngle += (targetSteer - steerAngle) * Math.min(1, steerRate * dt);

    const wetGrip = currentWeather === 'rain' || currentWeather === 'storm' ? 0.85 : 1.0;
    const downforceGrip = 1.0 + 0.15 * Math.min(1, speedRatio);
    // Reduce steering lock with speed and cap yaw by available lateral grip.
    const steeringLock=.52/(1+Math.pow(speed/24,2));
    const requestedYaw=speed/2.75*Math.tan(steerAngle*steeringLock);
    const lateralGrip=17*wetGrip*downforceGrip;
    const maxYawRate=lateralGrip/Math.max(1,speed);
    carYaw -= Math.max(-maxYawRate,Math.min(maxYawRate,requestedYaw))*dt;

    carX -= Math.sin(carYaw) * speed * dt;
    playerZ -= Math.cos(carYaw) * speed * dt;

    const roadCenterX = getTrackCurve(playerZ);
    const roadYaw = Math.atan(getTrackSlopeX(playerZ));
    playerOffset = carX - roadCenterX;

    // Resolve contact as a slide along the track. Never reflect the heading
    // across the wall, which would throw the car back into traffic.
    const barrierOffset = terrainMode === 'city' || terrainMode === 'country' ? 1.25 : 5;
    const maxOffset = allowOffTrack.checked
      ? (terrainMode === 'city' ? 26 : 55)
      : ROAD_WIDTH / 2 + barrierOffset - 1.05;
    barrierSparkCooldown=Math.max(0,barrierSparkCooldown-dt);
    if (Math.abs(playerOffset) > maxOffset) {
      const wallSide = Math.sign(playerOffset);
      playerOffset = wallSide * maxOffset;
      carX = roadCenterX + playerOffset;
      const headingError = Math.atan2(Math.sin(carYaw-roadYaw), Math.cos(carYaw-roadYaw));
      const inwardHeading = -wallSide * headingError;
      if (inwardHeading > 0) {
        const impact = Math.min(1, Math.abs(Math.sin(headingError)));
        if(speed>4 && barrierSparkCooldown<=0) {
          spawnSparks(wallSide*(maxOffset+.95),.55,playerZ,Math.round(8+impact*18),wallSide);
          barrierSparkCooldown=.075;
        }
        // Remove the inward component and retain forward momentum.
        carYaw = roadYaw + headingError * Math.exp(-18 * dt);
        speed = Math.max(0, speed * (1 - impact * 0.035) - impact * 5 * dt);
        shakeTime = Math.max(shakeTime, impact * 0.045);
      }
    }
    carYaw = Math.max(roadYaw - 0.65, Math.min(roadYaw + 0.65, carYaw));

    const targetRoll = Math.max(-1.2, Math.min(1.2, steerAngle * speedRatio * 1.1));
    bodyRoll += (targetRoll - bodyRoll) * Math.min(1, 8 * dt);

    const kmh = Math.round(speed * 3.6);
    if (kmh > topSpeedKmh) topSpeedKmh = kmh;
    score += Math.round(speed * dt * 1.8);

    if (-playerZ >= RACE_DISTANCE) {
      finishRace();
      return;
    }

    // Intelligent AI Racers: Corner Braking + Overtaking + Two-Way Collision Physics
    for (let i = 0; i < rivalCars.length; i++) {
      const rc = rivalCars[i];
      const previousRivalSpeed = rc.speed;
      if (rc.hitCooldown > 0) rc.hitCooldown = Math.max(0, rc.hitCooldown - dt);

      // Look ahead for bends and brake early enough to reach a safe corner speed.
      const roadHeading=z=>Math.atan(getTrackSlopeX(z));
      // Drivers carry different pace through each section of the road.
      // The variation is tied to distance, so it stays consistent at any FPS.
      const sectorPace = Math.sin(-rc.z / 105 + rc.sectorPhase);
      let targetSpd = rc.topSpeed - 5 + sectorPace * 3;
      rc.passCommit = Math.max(0, rc.passCommit - dt);
      rc.defendTime = Math.max(0, rc.defendTime - dt);
      rc.defendCooldown = Math.max(0, rc.defendCooldown - dt);
      const cornerGrip=(currentWeather==='rain' || currentWeather==='storm') ? 11 : 17;
      for(const ahead of [0,25,50,90,140]) {
        const z=rc.z-ahead;
        const curvature=Math.abs(roadHeading(z-12)-roadHeading(z))/12;
        const cornerSpeed=Math.sqrt(cornerGrip/Math.max(.0001,curvature));
        targetSpd=Math.min(targetSpd,Math.sqrt(cornerSpeed*cornerSpeed+2*10*ahead));
      }
      // Choose an open passing lane before closing on a slower car.
      const traffic = [{ z: playerZ, lane: playerOffset, speed },
        ...rivalCars.filter((_, j) => j !== i).map(other => ({
          z: other.z, lane: other.laneOffset, speed: other.speed
        }))];
      const lead = traffic.filter(other => rc.z-other.z > 0 &&
        rc.z-other.z < Math.max(15, rc.speed*0.95) &&
        Math.abs(other.lane-rc.laneOffset) < 2.1)
        .sort((a,b) => b.z-a.z)[0];
      if (lead && lead.speed < targetSpd + 1) {
        // Slipstream gives a following car some headroom to pull alongside.
        targetSpd = Math.min(rc.topSpeed, targetSpd + 4);
        // Check where traffic will be as the pass develops, including cars
        // approaching from behind in the proposed lane.
        const passingLane = LANES.filter(lane =>
          Math.abs(lane-rc.laneOffset) > 2 &&
          traffic.every(other => {
            if (Math.abs(other.lane-lane) > 2.2) return true;
            const aheadNow = rc.z-other.z;
            const aheadSoon = aheadNow + (other.speed-rc.speed)*0.8;
            return Math.abs(aheadNow) > 8 && Math.abs(aheadSoon) > 9 &&
              Math.sign(aheadNow) === Math.sign(aheadSoon);
          }))
          .sort((a,b) => Math.abs(a-rc.laneOffset)-Math.abs(b-rc.laneOffset))[0];
        if (passingLane !== undefined && rc.passCommit <= 0 &&
            Math.abs(rc.targetLane-rc.laneOffset) < 0.5) {
          rc.targetLane = passingLane;
          rc.passCommit = 3.0;
          rc.defendTime = 0;
        }
        const gap = rc.z-lead.z;
        const safeFollowingSpeed = Math.max(0, lead.speed + (gap-7-rc.speed*0.22)*0.7);
        targetSpd = Math.min(targetSpd, safeFollowingSpeed);
      }
      // A defender can cover one side once per encounter. Leave room for
      // an alongside car and avoid repeated weaving in front of a challenger.
      if (rc.defendTime <= 0 && rc.defendCooldown <= 0 && rc.passCommit <= 0 && !lead) {
        const challenger = traffic.filter(other => {
          const gap = other.z-rc.z;
          return gap > 6 && gap < 24 && other.speed > rc.speed + 1 &&
            Math.abs(other.lane-rc.laneOffset) < 3.2;
        }).sort((a,b) => a.z-b.z)[0];
        if (challenger) {
          const laneCenter = LANES.reduce((a,b) =>
            Math.abs(a-rc.laneOffset) < Math.abs(b-rc.laneOffset) ? a : b);
          const side = Math.sign(challenger.lane-laneCenter) ||
            (getTrackSlopeX(rc.z-35) >= 0 ? 1 : -1);
          const defensiveLine = laneCenter + side * 0.85;
          if (traffic.every(other => Math.abs(other.z-rc.z) > 6 ||
              Math.abs(other.lane-defensiveLine) > 2.2)) {
            rc.targetLane = defensiveLine;
            rc.defendTime = 1.8;
            rc.defendCooldown = 5;
          }
        }
      }
      if (rc.defendTime <= 0 && rc.defendCooldown > 0 && rc.passCommit <= 0 && !lead) {
        rc.targetLane = LANES.reduce((a,b) =>
          Math.abs(a-rc.targetLane) < Math.abs(b-rc.targetLane) ? a : b);
      }
      if (rc.speed < targetSpd && raceTime >= rc.reactionDelay) {
        const acceleration = engineAcceleration(rc.speed) * rc.pace - airResistance(rc.speed);
        rc.speed = Math.min(targetSpd, rc.speed + Math.max(0, acceleration) * dt);
      } else if (rc.speed > targetSpd) {
        rc.speed = Math.max(targetSpd, rc.speed - 13.5 * dt);
      }

      const previousZ = rc.z;
      rc.z -= rc.speed * dt;
      if (rc.finishTime === null && rc.z <= -RACE_DISTANCE) {
        const fraction = (previousZ + RACE_DISTANCE) / Math.max(0.00001, previousZ - rc.z);
        rc.finishTime = raceTime - dt + Math.max(0, Math.min(1, fraction)) * dt;
      }
      for (const w of rc.mesh.userData.wheels) w.rotation.x -= (rc.speed * dt) / 0.36;
      for (const w of rc.mesh.userData.fleetWheels || []) w.rotation.x -= (rc.speed * dt) / 0.36;

      const prevLane = rc.laneOffset;
      rc.laneOffset += (rc.targetLane - rc.laneOffset) * Math.min(1, 2.2 * dt);
      const laneVel = (rc.laneOffset - prevLane) / Math.max(0.001, dt);
      const targetYaw = Math.max(-0.18, Math.min(0.18, -laneVel * 0.032));
      rc.yawOffset += (targetYaw - rc.yawOffset) * Math.min(1, 7 * dt);
      rc.roll += (Math.max(-0.08, Math.min(0.08, laneVel * 0.015)) - rc.roll) * Math.min(1, 6 * dt);
      for (const piv of rc.mesh.userData.frontPivots || []) {
        piv.rotation.y = targetYaw * 1.4;
      }

      for (let j = i + 1; j < rivalCars.length; j++) {
        const other = rivalCars[j];
        if (Math.abs(trackDelta(rc.z,other.z)) < 4.5 && Math.abs(rc.laneOffset - other.laneOffset) < 2.1) {
          const push = rc.laneOffset >= other.laneOffset ? 0.35 : -0.35;
          rc.laneOffset += push;
          other.laneOffset -= push;
          rc.speed *= 0.96;
          other.speed *= 0.96;
        }
      }

      const dz = trackDelta(rc.z,playerZ);
      const dx = rc.laneOffset - playerOffset;
      if (Math.abs(dz) < 3.7 && Math.abs(dx) < 1.75 && rc.hitCooldown <= 0) {
        const relSpeed = Math.abs(speed - rc.speed);
        // Reserve a wreck for a strong closing impact, not a side scrape.
        if (dz < -2.2 && Math.abs(dx) < 1.25 && speed-rc.speed > 38 && speed > 30) {
          spawnSparks((carX + getTrackCurve(rc.z) + rc.laneOffset) / 2, getTrackElevation(playerZ) + 0.8, playerZ + dz / 2, 26);
          triggerGameOver(false);
          return;
        }

        rc.hitCooldown = 0.14;
        const impactNorm = Math.min(1, Math.max(0.25, relSpeed / 25));
        spawnSparks((carX + getTrackCurve(rc.z) + rc.laneOffset) / 2, getTrackElevation(playerZ) + 0.7, playerZ + dz / 2, 12);
        playBumpSound(impactNorm);
        shakeTime = Math.max(shakeTime, 0.12 + impactNorm * 0.12);

        if (Math.abs(dz) > 2.4 && Math.abs(dx) < 1.45) {
          if (dz < 0 && speed > rc.speed) {
            const transfer = (speed - rc.speed) * 0.55;
            rc.speed = Math.min(NITRO_MAX_SPEED, rc.speed + transfer);
            speed = Math.max(0, speed - transfer * 0.85);
            rc.z -= 0.7;
            rc.yawOffset += dx >= 0 ? -0.18 : 0.18;
          } else if (dz > 0 && rc.speed > speed) {
            const transfer = (rc.speed - speed) * 0.55;
            rc.speed = Math.max(0, rc.speed - transfer * 0.9);
            speed = Math.min(NITRO_MAX_SPEED, speed + transfer * 0.6);
            rc.z += 0.7;
          }
        } else {
          const pushDir = dx >= 0 ? 1 : -1;
          rc.laneOffset += pushDir * 0.55;
          rc.targetLane = rc.laneOffset;
          carX -= pushDir * 0.55;
          playerOffset = carX - roadCenterX;
          rc.roll = pushDir * 0.22;
          bodyRoll -= pushDir * 0.35;
          rc.yawOffset = -pushDir * 0.14;
          carYaw += pushDir * 0.06;
          speed = Math.max(0, speed * 0.91);
          rc.speed = Math.max(0, rc.speed * 0.9);
        }
      }
      rc.braking = rc.speed < previousRivalSpeed - 0.05;
    }

    // Gear & RPM Calculation
    const gear = manualTrans ? manualGear : (kmh < 5 ? 0 : Math.min(6, Math.floor(kmh / 44) + 1));
    if (gear > lastGear && lastGear > 0) playGearShiftThump();
    lastGear = gear;
    const gearMin = gear <= 1 ? 0 : (gear - 1) * 44;
    const gearSpan = 44;
    const rpmRatio = gear === 0 ? 0.15 : Math.min(1, 0.28 + ((kmh - gearMin) / gearSpan) * 0.72);
    const isScreeching = Math.abs(steerAngle) > 0.65 && speedRatio > 0.48;
    const isHardBraking = keys.down && speed > 22 && !absEnabled;
    if ((isScreeching || isHardBraking) && !onGrass) {
      spawnSkidMarks();
    }
    for (let i = skidPool.length - 1; i >= 0; i--) {
      skidPool[i].life -= dt;
      if (skidPool[i].life <= 0) {
        scene.remove(skidPool[i].mesh);
        skidPool.splice(i, 1);
      }
    }

    positionWorld(dt);
    updateCamera(dt);
    updateDynamicAudio(speedRatio, rpmRatio, isBoosting, isScreeching, onGrass);
    hudElapsed += dt;
    if (hudElapsed < 0.05) return;
    hudElapsed = 0;
    drawMinimap();

    // HUD Update
    posVal.textContent = `${getPlayerPosition()}/6`;
    timeVal.textContent = formatTime(raceTime);
    distVal.textContent = `${(Math.max(0,-playerZ)/1000).toFixed(2)} / ${(RACE_DISTANCE/1000).toFixed(1)} km`;
    scoreVal.textContent = score.toLocaleString();
    speedVal.textContent = kmh;
    gearVal.textContent = gear === 0 ? 'N' : String(gear);
    setTachRpm(rpmRatio);
    nitroFill.style.width = `${nitro}%`;
  }

  // A low-resolution mirrored scene captures actual nearby cars and buildings.
  // The local road plane approximates the track elevation around the player.
  const reflectionPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const reflectionBias=new THREE.Matrix4().set(
    .5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
  const reflectDir=new THREE.Vector3(), reflectUp=new THREE.Vector3(), reflectLook=new THREE.Vector3();
  let nextReflection=0, reflectionInterval=200;
  function renderWetReflection(timestamp) {
    // A second scene render during the garage orbit causes periodic frame spikes.
    const enabled=weatherSurface.wet.value>.02 && qualitySelect.value!=='low'
      && gameState!=='menu';
    reflectionReady.value=enabled ? 1 : 0;
    if(!enabled || timestamp<nextReflection) return;
    nextReflection=timestamp+reflectionInterval;
    const y=ApexCircuit.frame(-playerZ).p.y+.015;
    const renderCamera=circuit.camera;
    reflectionCamera.copy(renderCamera);
    reflectionCamera.position.copy(renderCamera.position);
    reflectionCamera.position.y=2*y-camera.position.y;
    renderCamera.getWorldDirection(reflectDir); reflectDir.y*=-1;
    reflectLook.copy(reflectionCamera.position).add(reflectDir);
    reflectUp.set(0,1,0).applyQuaternion(renderCamera.quaternion); reflectUp.y*=-1;
    reflectionCamera.up.copy(reflectUp); reflectionCamera.lookAt(reflectLook);
    reflectionCamera.updateMatrixWorld(true);
    reflectionMatrix.copy(reflectionBias).multiply(reflectionCamera.projectionMatrix)
      .multiply(reflectionCamera.matrixWorldInverse);
    reflectionPlane.constant=-y;
    const previousTarget=renderer.getRenderTarget(), planes=renderer.clippingPlanes;
    const wasVisible=circuit.road.visible;
    const shadowUpdate=renderer.shadowMap.needsUpdate;
    try {
      circuit.road.visible=false;
      renderer.clippingPlanes=[reflectionPlane];
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(reflectionTarget);
      renderer.clear(); renderer.render(circuit.scene,reflectionCamera);
    } finally {
      renderer.setRenderTarget(previousTarget); renderer.clippingPlanes=planes;
      renderer.shadowMap.needsUpdate=shadowUpdate;
      circuit.road.visible=wasVisible;
    }
  }
  // Advance driving physics in fixed 60 Hz steps and interpolate the rendered
  // camera and vehicle poses between steps at the display refresh rate.
  const physicsStep=1/60, renderCamera=camera.clone();
  let physicsAccumulator=0, previousDrivePose=null;
  function captureDrivePose() {
    return {
      z:playerZ, offset:playerOffset, yaw:carYaw,
      cameraPosition:camera.position.clone(), cameraRotation:camera.quaternion.clone(), fov:camera.fov,
      rivals:rivalCars.map(r=>({z:r.z,laneOffset:r.laneOffset,yawOffset:r.yawOffset}))
    };
  }
  const lerp=(a,b,t)=>a+(b-a)*t;
  document.addEventListener('visibilitychange',()=>{
    lastTime=0; physicsAccumulator=0; previousDrivePose=null;
  });
  function animate(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.1, Math.max(0,(timestamp - lastTime) / 1000));
    lastTime = timestamp;
    if(gameState==='playing' || gameState==='finishing') {
      physicsAccumulator=Math.min(.1,physicsAccumulator+dt);
      while(physicsAccumulator>=physicsStep && (gameState==='playing' || gameState==='finishing')) {
        previousDrivePose=captureDrivePose();
        shakeTime=Math.max(0,shakeTime-physicsStep);
        update(physicsStep);
        physicsAccumulator-=physicsStep;
      }
    } else {
      physicsAccumulator=0; previousDrivePose=null;
      shakeTime=Math.max(0,shakeTime-dt);
      update(dt);
    }
    updateCollisionSparks(dt);
    updateTireSpray(dt);
    let drawZ=playerZ, drawOffset=playerOffset, drawYaw=carYaw, drawRivals=rivalCars;
    renderCamera.copy(camera);
    if((gameState==='playing' || gameState==='finishing') && previousDrivePose) {
      const t=Math.min(1,physicsAccumulator/physicsStep), prev=previousDrivePose;
      drawZ=lerp(prev.z,playerZ,t);
      drawOffset=lerp(prev.offset,playerOffset,t);
      drawYaw=prev.yaw+Math.atan2(Math.sin(carYaw-prev.yaw),Math.cos(carYaw-prev.yaw))*t;
      renderCamera.position.copy(prev.cameraPosition).lerp(camera.position,t);
      renderCamera.quaternion.copy(prev.cameraRotation).slerp(camera.quaternion,t);
      renderCamera.fov=lerp(prev.fov,camera.fov,t);
      renderCamera.updateProjectionMatrix();
      drawRivals=rivalCars.map((r,i)=>({
        mesh:r.mesh, z:lerp(prev.rivals[i].z,r.z,t),
        laneOffset:lerp(prev.rivals[i].laneOffset,r.laneOffset,t),
        yawOffset:lerp(prev.rivals[i].yawOffset,r.yawOffset,t)
      }));
    }
    circuit.update({virtualCamera:renderCamera,player:playerCar,playerZ:drawZ,playerOffset:drawOffset,
      playerYaw:drawYaw,roadYaw:Math.atan(getTrackSlopeX(drawZ)),
      virtualCenter:new THREE.Vector3(getTrackCurve(drawZ),getTrackElevation(drawZ),drawZ),
      rivals:drawRivals,terrain:terrainMode});
    // The HDR environment supplies reflections without six extra scene renders.
    if (timestamp >= nextShadowUpdate) {
      renderer.shadowMap.needsUpdate = true;
      // The showroom camera orbits a stationary scene.
      nextShadowUpdate = timestamp + (gameState==='menu' ? 1500 : shadowInterval);
    }
    updateFrameBudget(timestamp);
    renderWetReflection(timestamp);
    if (composer && motionBlurPass) {
      bloomPass.enabled = bloomEnabled;
      composer.render();
    } else {
      renderer.render(circuit.scene, circuit.camera);
    }
    requestAnimationFrame(animate);
  }

  function startGame() {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    keys.left = keys.right = keys.up = keys.down = keys.nitro = false;

    resetPlayerGridPosition();
    steerAngle = 0;
    bodyRoll = 0;
    suspPitch = 0;
    speed = 0;
    prevSpeed = 0;
    lastGear = 0;
    nitro = 100;
    score = 0;
    raceTime = 0;
    finishElapsed = 0;
    playerFinishTime = null;
    finishBanner.classList.add('hidden');
    finishStandings.classList.add('hidden');
    topSpeedKmh = 0;

    resetStartingGrid();
    positionWorld();
    updateCamera(0.016, true);

    posVal.textContent = '6/6';
    timeVal.textContent = '00:00.0';
    distVal.textContent = `0.00 / ${(RACE_DISTANCE/1000).toFixed(1)} km`;
    scoreVal.textContent = '0';
    speedVal.textContent = '0';
    gearVal.textContent = 'N';
    setTachRpm(0.15);
    nitroFill.style.width = '100%';
    startLightBulbs.forEach((m) => m.color.setHex(0x334155));

    countdownTimer = 3.2;
    lastBeepStep = 4;
    gameState = 'countdown';
    document.body.classList.remove('showroom-mode');
    settingsPanel.classList.add('hidden');
    settingsBtn.style.display = 'none';
    settingsPanel.querySelectorAll('select, input').forEach((el) => { el.disabled = true; });
    countdownOverlay.classList.remove('hidden', 'go');
    startOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
  }

  function finishRace() {
    const rank = getPlayerPosition();
    score += (7 - rank) * 500;
    playerFinishTime = raceTime;
    finishElapsed = 0;
    gameState = 'finishing';
    keys.left = keys.right = keys.up = keys.down = keys.nitro = false;
    finishBanner.classList.remove('hidden');
    playBeep(920, 0.35);
  }

  function updateFinishScene(dt) {
    finishElapsed += dt;
    const finishZ = -RACE_DISTANCE;
    // Let the player coast clear while the finish-line camera watches traffic.
    speed = Math.max(0, speed - 8 * dt);
    if (playerZ > finishZ - 40) {
      playerZ = Math.max(finishZ - 40, playerZ - speed * dt);
      carX = getTrackCurve(playerZ) + playerOffset;
    }
    for (const rc of rivalCars) {
      const oldZ = rc.z;
      if (rc.finishTime === null) {
        rc.z -= rc.speed * dt;
        if (rc.z <= finishZ) {
          const fraction = (oldZ-finishZ) / Math.max(0.00001, oldZ-rc.z);
          rc.finishTime = playerFinishTime + finishElapsed - dt + Math.max(0, Math.min(1, fraction))*dt;
        }
      } else if (rc.z > finishZ - 40) {
        rc.speed = Math.max(0, rc.speed - 8*dt);
        rc.z = Math.max(finishZ-40, rc.z-rc.speed*dt);
      }
      rc.braking = rc.finishTime !== null;
      for (const w of rc.mesh.userData.wheels) w.rotation.x -= rc.speed*dt/0.36;
      for (const w of rc.mesh.userData.fleetWheels || []) w.rotation.x -= rc.speed*dt/0.36;
    }
    const x = getTrackCurve(finishZ), y = getTrackElevation(finishZ);
    camera.position.set(x + ROAD_WIDTH/2 + 4, y + 3.4, finishZ - 7);
    camera.lookAt(x, y + 0.8, finishZ + 12);
    positionWorld(dt);
    const complete = rivalCars.filter(rc => rc.finishTime !== null).length;
    finishBanner.querySelector('span').textContent = `Cars finished: ${complete + 1}/6`;
    if ((complete === rivalCars.length && finishElapsed >= 2) || finishElapsed >= 20) {
      showFinishStandings();
    }
  }

  function showFinishStandings() {
    const rows = [{ name: carSelect.selectedOptions[0]?.textContent || 'Player', time: playerFinishTime, player: true },
      ...rivalCars.map(rc => ({ name: rc.raceName, time: rc.finishTime, z: rc.z }))];
    rows.sort((a,b) => a.time === null ? (b.time === null ? a.z-b.z : 1) :
      b.time === null ? -1 : a.time-b.time);
    const rank = rows.findIndex(row => row.player) + 1;
    finishStandings.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = 'Race standings';
    finishStandings.append(heading);
    rows.forEach((row, i) => {
      const item = document.createElement('div');
      if (row.player) item.className = 'your-result';
      const name = document.createElement('span');
      name.textContent = `${i+1}. ${row.name}${row.player ? ' (You)' : ''}`;
      const time = document.createElement('strong');
      time.textContent = row.time === null ? 'Still racing' : formatTime(row.time);
      item.append(name, time);
      finishStandings.append(item);
    });
    finishBanner.classList.add('hidden');
    finishStandings.classList.remove('hidden');
    raceTime = playerFinishTime;
    const ordinals = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];
    triggerGameOver(true, `FINISHED ${ordinals[rank-1]}!`);
  }

  function triggerGameOver(isFinish = false, titleText = 'WRECKED!') {
    gameState = 'gameover';
    countdownOverlay.classList.add('hidden');
    if (!isFinish) {
      shakeTime = 0.4;
      playCrashSound();
    } else {
      playBeep(920, 0.35);
    }
    updateDynamicAudio(0, 0, false, false, false);

    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('apex_horizon_best', String(bestScore));
      bestVal.textContent = bestScore.toLocaleString();
    }

    crashTitle.textContent = titleText;
    crashTitle.style.color = isFinish ? '#4ade80' : '#f43f5e';
    finalScore.textContent = score.toLocaleString();
    finalTime.textContent = formatTime(raceTime);
    finalTopSpeed.textContent = topSpeedKmh + ' km/h';
    finalBest.textContent = bestScore.toLocaleString();
    settingsBtn.style.display = 'flex';
    settingsPanel.querySelectorAll('select, input').forEach((el) => { el.disabled = false; });
    gameOverOverlay.classList.remove('hidden');
  }

  // UI & Keyboard Listeners
  function cycleCamera() {
    camModeIdx = (camModeIdx + 1) % CAMERA_MODES.length;
    camLabel.textContent = CAMERA_MODES[camModeIdx];
  }
  function cycleWeather() {
    const idx = (WEATHER_MODES.indexOf(currentWeather) + 1) % WEATHER_MODES.length;
    applyWeather(WEATHER_MODES[idx]);
  }
  function toggleMute() {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? '🔊' : '🔇';
    applyMixerVolumes();
  }

  function toggleTrans() {
    manualTrans = !manualTrans;
    transLabel.textContent = manualTrans ? 'MT' : 'AT';
    if (manualTrans) manualGear = Math.max(1, lastGear || 1);
  }
  transBtn.addEventListener('click', toggleTrans);
  chkAbs.addEventListener('change', () => {
    absEnabled = chkAbs.checked;
    badgeAbs.classList.toggle('active', absEnabled);
  });
  chkTc.addEventListener('change', () => {
    tcEnabled = chkTc.checked;
    badgeTc.classList.toggle('active', tcEnabled);
  });

  camBtn.addEventListener('click', cycleCamera);
  weatherBtn.addEventListener('click', cycleWeather);
  soundBtn.addEventListener('click', toggleMute);
  settingsBtn.addEventListener('click', () => {
    if (gameState === 'playing' || gameState === 'countdown') return;
    settingsPanel.classList.toggle('hidden');
  });
  closeSettingsBtn.addEventListener('click', () => settingsPanel.classList.add('hidden'));
  document.getElementById('showroomSettingsBtn').addEventListener('click', () => {
    settingsPanel.classList.toggle('hidden');
  });
  weatherSelect.addEventListener('change', (e) => applyWeather(e.target.value));
  terrainSelect.addEventListener('change', (e) => {
    terrainMode = e.target.value;
    try { localStorage.setItem('apexTerrain', terrainMode); } catch (_) {}
    applyTerrainSurface();
    // Reapply the selected preset as on an explicit quality selection.
    applyGraphicsPreset();
    lastRibbonBase = null;
    lastSceneryCell = null;
    renderer.shadowMap.needsUpdate=true;
    // New terrain materials and models may compile during the first frames.
    renderer.shadowMap.needsUpdate=true;
    nextShadowUpdate=0;
  });

  const adaptiveResolution = document.getElementById('adaptiveResolution');
  const frameStats = document.getElementById('frameStats');
  const graphicsPresets = {
    low:       { ratio: .9, pixels: 1000000, shadows: false, shadowSize: 1024, shadowMs: 100, effects: false },
    medium:    { ratio: 1,  pixels: 1500000, shadows: true,  shadowSize: 1024, shadowMs: 50, effects: false },
    high:      { ratio: 1.1,pixels: 2200000, shadows: true,  shadowSize: 1024, shadowMs: 42, effects: true },
    ultra: { ratio: 1.15, pixels: 2400000, shadows: true, shadowSize: 1024, shadowMs: 80, effects: true },
    cinematic: { ratio: 1.4, pixels: 3600000, shadows: true, shadowSize: 2048, shadowMs: 120, effects: true }
  };
  let renderRatio = 1, maxRenderRatio = 1, frameSamples = 0, budgetStart = 0;
  let slowSamples=0, fastSamples=0, timingLevel=0;
  let resolutionFastSamples=0;
  let presetShadowInterval=80;
  function setRenderRatio(ratio) {
    if(Math.abs(renderRatio-ratio)<.001) return;
    renderRatio=ratio;
    renderer.setPixelRatio(ratio);
    if(composer) composer.setPixelRatio(ratio);
    updatePostResolution();
  }
  function setShadowSize(size) {
    if(sunLight.shadow.mapSize.x===size) return;
    sunLight.shadow.map?.dispose();
    sunLight.shadow.map=null;
    sunLight.shadow.mapSize.set(size,size);
    renderer.shadowMap.needsUpdate=true;
  }
  function applyGraphicsPreset() {
    const q=qualitySelect.value, preset=graphicsPresets[q] || graphicsPresets.high;
    cinematicDetail.value=q==='cinematic' ? 1 : 0;
    const width=container.clientWidth || window.innerWidth;
    const height=container.clientHeight || window.innerHeight;
    const cappedRatio=Math.min(window.devicePixelRatio || 1,preset.ratio,
      Math.sqrt(preset.pixels/Math.max(1,width*height)));
    maxRenderRatio=cappedRatio;
    setRenderRatio(maxRenderRatio);
    detailBudget=q==='low' || q==='medium' ? 2 : q==='high' ? 1 : 0;
    bloomScale=q==='cinematic' ? .75 : .5;
    if(composer) composer.setSize(width,height);
    renderer.shadowMap.enabled=preset.shadows;
    setShadowSize(preset.shadowSize);
    const reflectionSize=q==='cinematic' ? 512 : 256;
    if(reflectionTarget.width!==reflectionSize) reflectionTarget.setSize(reflectionSize,reflectionSize/2);
    presetShadowInterval=Math.max(preset.shadowMs,40);
    shadowInterval=presetShadowInterval;
    reflectionInterval=200;
    timingLevel=slowSamples=fastSamples=0;
    nextShadowUpdate=nextReflection=0;
    renderer.shadowMap.needsUpdate=true;
    bloomEnabled=preset.effects;
    if(motionBlurPass) motionBlurPass.uniforms.uAA.value=q==='low' ? 0 : 1;
    if(realPlants) {
      realPlants.grassVisible=q!=='low';
      for(const mesh of realPlants.grass || []) mesh.visible=realPlants.grassVisible && terrainMode!=='city';
    }
    tuftInst.visible=q!=='low' && !realPlants?.grass;
    palmFrondInst.visible=q!=='low' && !realPlants?.trees;
    lastSceneryCell=null;
    frameSamples=budgetStart=resolutionFastSamples=0;
  }
  function updateFrameBudget(timestamp) {
    if(!budgetStart || document.hidden) { budgetStart=timestamp; frameSamples=0; return; }
    frameSamples++;
    if(timestamp-budgetStart<1500) return;
    const ms=(timestamp-budgetStart)/Math.max(1,frameSamples);
    // Adjust only pixel density during racing. Keep the selected assets and
    // effects intact, and resize infrequently to avoid oscillation.
    if(gameState==='playing' && qualitySelect.value!=='low') {
      const floor=Math.min(maxRenderRatio,Math.max(.55,maxRenderRatio*.7));
      if(ms>21 && renderRatio>floor+.025) {
        setRenderRatio(Math.max(floor,renderRatio*.92));
        resolutionFastSamples=0;
      } else if(ms<17.2 && renderRatio<maxRenderRatio-.025) {
        resolutionFastSamples++;
        if(resolutionFastSamples>=3) {
          setRenderRatio(Math.min(maxRenderRatio,renderRatio+.025));
          resolutionFastSamples=0;
        }
      } else resolutionFastSamples=0;
    }
    frameStats.textContent=Math.round(1000/ms)+' FPS · '+Math.round(renderRatio*100)+'% render scale';
    // Optional scheduling only. Resolution, model detail and effects remain fixed.
    if(adaptiveResolution.checked) {
      slowSamples=ms>22 ? slowSamples+1 : 0;
      fastSamples=ms<17.5 ? fastSamples+1 : 0;
      if(slowSamples>=2) { timingLevel=Math.min(2,timingLevel+1); slowSamples=0; }
      if(fastSamples>=6) { timingLevel=Math.max(0,timingLevel-1); fastSamples=0; }
    } else timingLevel=slowSamples=fastSamples=0;
    shadowInterval=presetShadowInterval*[1,1.5,2][timingLevel];
    reflectionInterval=[200,300,450][timingLevel];
    budgetStart=timestamp; frameSamples=0;
  }
  qualitySelect.addEventListener('change',applyGraphicsPreset);
  adaptiveResolution.addEventListener('change',()=>{
    timingLevel=slowSamples=fastSamples=0;
    shadowInterval=presetShadowInterval; reflectionInterval=200;
  });
  window.addEventListener('resize', applyGraphicsPreset);
  applyGraphicsPreset();

  [
    [volMaster, volMasterTxt],
    [volEngine, volEngineTxt],
    [volSfx, volSfxTxt],
    [volEnv, volEnvTxt],
  ].forEach(([slider, label]) => {
    slider.addEventListener('input', () => {
      label.textContent = `${slider.value}%`;
      applyMixerVolumes();
    });
  });

  const pressedDriveKeys = new Set();
  function handleKey(e, isDown) {
    const code = e.code;
    const driveKeys = ['ArrowLeft','KeyA','ArrowRight','KeyD','ArrowUp','KeyW','ArrowDown','KeyS'];
    if (driveKeys.includes(code)) {
      if (isDown) pressedDriveKeys.add(code);
      else pressedDriveKeys.delete(code);
      keys.left = pressedDriveKeys.has('ArrowLeft') || pressedDriveKeys.has('KeyA');
      keys.right = pressedDriveKeys.has('ArrowRight') || pressedDriveKeys.has('KeyD');
      keys.up = pressedDriveKeys.has('ArrowUp') || pressedDriveKeys.has('KeyW');
      keys.down = pressedDriveKeys.has('ArrowDown') || pressedDriveKeys.has('KeyS');
      if (gameState === 'playing' || gameState === 'countdown') e.preventDefault();
    }
    if (code === 'Space') {
      keys.nitro = isDown;
      if (gameState === 'playing') e.preventDefault();
    }
    if (isDown && !e.repeat) {
      if (code === 'KeyC') cycleCamera();
      if (code === 'KeyV') cycleWeather();
      if (code === 'KeyM') toggleMute();
      if (code === 'KeyT') toggleTrans();
      if (code === 'KeyE' && manualTrans) { manualGear = Math.min(6, manualGear + 1); playGearShiftThump(); }
      if (code === 'KeyQ' && manualTrans) { manualGear = Math.max(1, manualGear - 1); playGearShiftThump(); }
    }
  }
  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));
  window.addEventListener('blur', () => {
    pressedDriveKeys.clear();
    keys.left = keys.right = keys.up = keys.down = keys.nitro = false;
  });

  function bindTouch(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    const pointers = new Set();
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      pointers.add(e.pointerId);
      el.setPointerCapture(e.pointerId);
      keys[key] = true;
      el.classList.add('pressed');
    });
    const release = e => {
      pointers.delete(e.pointerId);
      keys[key] = pointers.size > 0;
      el.classList.toggle('pressed', pointers.size > 0);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    window.addEventListener('blur', () => {
      pointers.clear();
      el.classList.remove('pressed');
    });
  }
  bindTouch('btnLeft', 'left');
  bindTouch('btnRight', 'right');
  bindTouch('btnGas', 'up');
  bindTouch('btnBrake', 'down');
  bindTouch('btnNitro', 'nitro');

  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const gameWrapper = document.querySelector('.game-wrapper');
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  fullscreenBtn.addEventListener('click', async () => {
    try {
      if (fullscreenElement()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) await exit.call(document);
      } else {
        const enter = gameWrapper.requestFullscreen || gameWrapper.webkitRequestFullscreen;
        if (!enter) {
          fullscreenBtn.textContent = 'Fullscreen unavailable';
          return;
        }
        await enter.call(gameWrapper);
        try { await screen.orientation?.lock?.('landscape'); } catch (_) {}
      }
    } catch (_) {
      fullscreenBtn.textContent = 'Fullscreen unavailable';
    }
  });
  function syncFullscreenButton() {
    fullscreenBtn.textContent = fullscreenElement() ? '⛶ Exit fullscreen' : '⛶ Fullscreen';
    if (!fullscreenElement()) {
      try { screen.orientation?.unlock?.(); } catch (_) {}
    }
  }
  document.addEventListener('fullscreenchange', syncFullscreenButton);
  document.addEventListener('webkitfullscreenchange', syncFullscreenButton);

  startBtn.addEventListener('click', () => { if (vehicleReady) startGame(); });
  restartBtn.addEventListener('click', startGame);
  function returnToGarage() {
      gameState = 'menu';
      finishBanner.classList.add('hidden');
      finishStandings.classList.add('hidden');
      setRenderRatio(maxRenderRatio);
      resolutionFastSamples=0;
      sparkPool.length=0;
      barrierSparkCooldown=0;
      document.body.classList.add('showroom-mode');
      keys.left = keys.right = keys.up = keys.down = keys.nitro = false;
      countdownOverlay.classList.add('hidden');
      updateDynamicAudio(0, 0, false, false, false);
      resetPlayerGridPosition();
      speed = 0;
      resetStartingGrid();
      positionWorld();
      updateCamera(0.016, true);
      gameOverOverlay.classList.add('hidden');
      startOverlay.classList.remove('hidden');
      settingsPanel.classList.remove('hidden');
      settingsBtn.style.display = 'flex';
      settingsPanel.querySelectorAll('select, input').forEach((el) => { el.disabled = false; });
  }
  garageBtn.addEventListener('click', returnToGarage);
  document.getElementById('exitRaceBtn').addEventListener('click', returnToGarage);

  const circuit={
    scene, camera:camera.clone(), road:roadMesh,
    update({virtualCamera,player,playerZ,playerOffset,playerYaw,rivals}) {
      this.camera.copy(virtualCamera);
      player.position.set(getTrackCurve(playerZ)+playerOffset,getTrackElevation(playerZ),playerZ);
      player.rotation.y=playerYaw;
      for(const r of rivals) {
        r.mesh.position.set(getTrackCurve(r.z)+r.laneOffset,getTrackElevation(r.z),r.z);
        r.mesh.rotation.y=Math.atan(getTrackSlopeX(r.z))+r.yawOffset;
      }
    }
  };
  const sparkMesh=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({color:0xffffff,blending:THREE.AdditiveBlending,
      transparent:true,opacity:.95,depthWrite:false}),sparkCapacity);
  sparkMesh.frustumCulled=false;
  sparkMesh.count=0;
  circuit.scene.add(sparkMesh);
  const sparkDummy=new THREE.Object3D(), sparkA=new THREE.Vector3(), sparkB=new THREE.Vector3();
  const sparkDir=new THREE.Vector3(), sparkUp=new THREE.Vector3(0,1,0);
  const sparkHot=new THREE.Color(0xffe8a3), sparkCool=new THREE.Color(0xff5010), sparkColor=new THREE.Color();
  function updateCollisionSparks(dt) {
    for(let i=sparkPool.length-1;i>=0;i--) {
      const s=sparkPool[i];
      s.life-=dt;
      if(s.life<=0) { sparkPool.splice(i,1); continue; }
      s.vy-=12*dt;
      s.x+=s.vx*dt; s.y+=s.vy*dt; s.z+=s.vz*dt;
      if(s.y<.04) { s.y=.04; s.vy=Math.abs(s.vy)*.25; s.vx*=.75; s.vz*=.75; }
    }
    sparkMesh.count=sparkPool.length;
    for(let i=0;i<sparkPool.length;i++) {
      const s=sparkPool[i], fade=s.life/s.maxLife;
      ApexCircuit.mapParticle(s.x,s.y,s.z,sparkA);
      ApexCircuit.mapParticle(s.x+s.vx*.01,s.y+s.vy*.01,s.z+s.vz*.01,sparkB);
      sparkDir.copy(sparkB).sub(sparkA).normalize();
      sparkDummy.position.copy(sparkA);
      sparkDummy.quaternion.setFromUnitVectors(sparkUp,sparkDir);
      const size=s.size*Math.sqrt(fade);
      sparkDummy.scale.set(size,Math.max(size*1.8,Math.min(.65,Math.hypot(s.vx,s.vy,s.vz)*.022))*fade,size);
      sparkDummy.updateMatrix(); sparkMesh.setMatrixAt(i,sparkDummy.matrix);
      sparkColor.copy(sparkCool).lerp(sparkHot,fade);
      sparkMesh.setColorAt(i,sparkColor);
    }
    sparkMesh.instanceMatrix.needsUpdate=true;
    if(sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate=true;
  }
  if(composer) {
    composer.passes[0].scene=circuit.scene;
    composer.passes[0].camera=circuit.camera;
  }
  // Initial Setup
  if(window.innerWidth<850) settingsPanel.classList.add('hidden');
  resetPlayerGridPosition();
  applyWeather('clear');
  resetStartingGrid();
  positionWorld();
  updateCamera(0.016, true);
  sceneReady = true;
  refreshLoadingScreen();
  requestAnimationFrame(animate);
})();
