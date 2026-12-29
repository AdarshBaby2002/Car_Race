// Apex Horizon 3D — High-Resolution Parametric Vehicles & AAA Environment Assets
window.ApexAssets = (() => {
  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2D(ix, iy);
    const b = hash2D(ix + 1, iy);
    const c = hash2D(ix, iy + 1);
    const d = hash2D(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x, y, octaves = 4) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      val += amp * valueNoise(x * freq, y * freq);
      freq *= 2.05;
      amp *= 0.5;
    }
    return val;
  }

  // High-Contrast Procedural Equirectangular HDRI for Realistic Car Clearcoat & Glass Reflections
  function createHDRIEnvironmentTexture() {
    const w = 1024;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');

    // Sky-to-horizon-to-ground gradient
    const grad = cx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#0b254a');
    grad.addColorStop(0.28, '#2b6cb0');
    grad.addColorStop(0.47, '#a8cce8');
    grad.addColorStop(0.50, '#1e2c1a'); // dark tree/mountain horizon line
    grad.addColorStop(0.56, '#1a2016');
    grad.addColorStop(1.0, '#111317');  // dark asphalt ground reflection
    cx.fillStyle = grad;
    cx.fillRect(0, 0, w, h);

    // Soft, irregular cloud reflections in the upper hemisphere.
    for (let i = 0; i < 180; i++) {
      const x = hash2D(i, 7) * w;
      const y = 48 + hash2D(i, 13) * 178;
      const radius = 14 + hash2D(i, 21) * 48;
      cx.save();
      cx.translate(x, y);
      cx.scale(1.8, 0.42);
      const cloud = cx.createRadialGradient(0, 0, 0, 0, 0, radius);
      cloud.addColorStop(0, 'rgba(255,252,245,0.42)');
      cloud.addColorStop(1, 'rgba(255,252,245,0)');
      cx.fillStyle = cloud;
      cx.fillRect(-radius, -radius, radius * 2, radius * 2);
      cx.restore();
    }

    // Crisp sun specular highlight
    const sunGrad = cx.createRadialGradient(w * 0.65, h * 0.24, 4, w * 0.65, h * 0.24, 72);
    sunGrad.addColorStop(0, 'rgba(255, 255, 245, 1.0)');
    sunGrad.addColorStop(0.25, 'rgba(255, 244, 214, 0.8)');
    sunGrad.addColorStop(1, 'rgba(255, 244, 214, 0.0)');
    cx.fillStyle = sunGrad;
    cx.fillRect(w * 0.65 - 75, h * 0.24 - 75, 150, 150);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Procedural Tree Bark Texture
  function createBarkTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const cx = c.getContext('2d');
    cx.fillStyle = '#36271c';
    cx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 256;
      const v = 22 + Math.floor(Math.random() * 34);
      cx.fillStyle = `rgb(${v + 12}, ${v + 4}, ${v})`;
      cx.fillRect(x, y, 2 + Math.random() * 3, 18 + Math.random() * 28);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createNormalFromHeight(heightData, size, strength = 2.0) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const cx = c.getContext('2d');
    const img = cx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const ym = (y - 1 + size) % size;
        const yp = (y + 1) % size;
        const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
        const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
        const nx = -dx;
        const ny = -dy;
        const nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        const idx = (y * size + x) * 4;
        d[idx] = Math.floor(((nx / len) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.floor(((ny / len) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // 1024x1024 High-Res Asphalt PBR Maps
  function createAsphaltPBRMaps() {
    const size = 1024;
    const cDiff = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cDiff.width = cRough.width = size;
    cDiff.height = cRough.height = size;
    const cxD = cDiff.getContext('2d');
    const cxR = cRough.getContext('2d');
    const heights = new Float32Array(size * size);

    // Seeded aggregate gives the asphalt a consistent fine grain.
    const diffuse=cxD.createImageData(size,size), rough=cxR.createImageData(size,size);
    let grainSeed=81923;
    for(let i=0;i<size*size;i++) {
      grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;
      const grain=grainSeed/4294967296, value=38+Math.floor(grain*15);
      const k=i*4, r=190+Math.floor(grain*48);
      diffuse.data[k]=value; diffuse.data[k+1]=value+1; diffuse.data[k+2]=value+3; diffuse.data[k+3]=255;
      rough.data[k]=rough.data[k+1]=rough.data[k+2]=r; rough.data[k+3]=255;
      heights[i]=grain*.18;
    }
    cxD.putImageData(diffuse,0,0); cxR.putImageData(rough,0,0);

    for (let i = 0; i < 65000; i++) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const h = Math.random();
      heights[y * size + x] = h;
      const v = 32 + Math.floor(h * 32);
      cxD.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      cxD.fillRect(x, y, 2, 2);
      const r = 180 + Math.floor(h * 65);
      cxR.fillStyle = `rgb(${r},${r},${r})`;
      cxR.fillRect(x, y, 2, 2);
    }

    cxD.strokeStyle = 'rgba(10, 12, 15, 0.72)';
    cxD.lineWidth = 2;
    for (let c = 0; c < 14; c++) {
      let cx = Math.random() * size;
      let cy = Math.random() * size;
      cxD.beginPath();
      cxD.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (Math.random() - 0.5) * 32;
        cy += 18 + Math.random() * 24;
        cxD.lineTo(cx, cy);
      }
      cxD.stroke();
    }

    // Subtle organic tire wear (no exaggerated dark stripes)
    [175, 512, 845].forEach((tx) => {
      const grad = cxD.createLinearGradient(tx - 65, 0, tx + 65, 0);
      grad.addColorStop(0, 'rgba(12,14,18,0)');
      grad.addColorStop(0.5, 'rgba(12,14,18,0.12)');
      grad.addColorStop(1, 'rgba(12,14,18,0)');
      cxD.fillStyle = grad;
      cxD.fillRect(tx - 65, 0, 130, size);

      cxR.fillStyle = 'rgba(145, 145, 145, 0.25)';
      cxR.fillRect(tx - 45, 0, 90, size);
    });

    // Subtle repaired tar patches for realistic road wear
    for (let p = 0; p < 5; p++) {
      const px = 120 + Math.random() * 780;
      const py = Math.random() * size;
      const pw = 36 + Math.random() * 48;
      const ph = 55 + Math.random() * 90;
      cxD.fillStyle = 'rgba(14, 16, 20, 0.34)';
      cxD.fillRect(px, py, pw, ph);
      cxR.fillStyle = 'rgba(130, 130, 130, 0.35)';
      cxR.fillRect(px, py, pw, ph);
    }

    // Lane markings are separate road geometry, so they do not repeat in the texture.

    const map = new THREE.CanvasTexture(cDiff);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    const normalMap = createNormalFromHeight(heights, size, 1.5);
    [map, roughnessMap, normalMap].forEach((t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    });
    map.encoding = THREE.sRGBEncoding;
    return { map, roughnessMap, normalMap };
  }

  function createGrassPBRMaps() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const cx = c.getContext('2d');
    const heights = new Float32Array(size * size);
    cx.fillStyle = '#243d1b';
    cx.fillRect(0, 0, size, size);
    for (let i = 0; i < 22000; i++) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const h = Math.random();
      heights[y * size + x] = h;
      const g = 42 + Math.floor(h * 42);
      cx.fillStyle = `rgb(${Math.floor(g * 0.58)},${g},${Math.floor(g * 0.36)})`;
      cx.fillRect(x, y, 3, 3);
    }
    const map = new THREE.CanvasTexture(c);
    const normalMap = createNormalFromHeight(heights, size, 1.3);
    [map, normalMap].forEach((t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    });
    map.encoding = THREE.sRGBEncoding;
    return { map, normalMap };
  }

  function createContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const cx = c.getContext('2d');
    const grad = cx.createRadialGradient(64, 128, 12, 64, 128, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.88)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.48)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 128, 256);
    return new THREE.CanvasTexture(c);
  }

  function createFoliageTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const cx = c.getContext('2d');
    cx.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 195;
      const x = 256 + Math.cos(ang) * r;
      const y = 256 + Math.sin(ang) * r;
      const leafW = 10 + Math.random() * 14;
      const leafH = 5 + Math.random() * 6;
      const g = 58 + Math.floor(Math.random() * 72);
      cx.save();
      cx.translate(x, y);
      cx.rotate(Math.random() * Math.PI);
      cx.fillStyle = `rgb(${Math.floor(g * 0.44)}, ${g}, ${Math.floor(g * 0.30)})`;
      cx.beginPath();
      cx.ellipse(0, 0, leafW, leafH, 0, 0, Math.PI * 2);
      cx.fill();
      cx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createGrassTuftTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const cx = c.getContext('2d');
    cx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      const x = 28 + (i / 42) * 200 + (Math.random() - 0.5) * 8;
      const h = 80 + Math.random() * 120;
      const lean = (Math.random() - 0.5) * 44;
      const g = 65 + Math.floor(Math.random() * 55);
      cx.strokeStyle = `rgb(${Math.floor(g * 0.50)}, ${g}, ${Math.floor(g * 0.30)})`;
      cx.lineWidth = 2.5 + Math.random() * 2.5;
      cx.beginPath();
      cx.moveTo(x, 256);
      cx.quadraticCurveTo(x + lean * 0.5, 256 - h * 0.6, x + lean, 256 - h);
      cx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createBuildingTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const cx = c.getContext('2d');
    cx.fillStyle = '#d6d3d1';
    cx.fillRect(0, 0, 256, 256);
    for (let y = 24; y < 230; y += 52) {
      for (let x = 22; x < 230; x += 56) {
        cx.fillStyle = '#334155';
        cx.fillRect(x, y, 36, 32);
        cx.fillStyle = '#93c5fd';
        cx.fillRect(x + 4, y + 4, 28, 24);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Snow-Capped Alpine FBM Mountain Range
  function createMountainRange() {
    const segs = 384;
    const rings = 32;
    const innerR = 300;
    const outerR = 640;
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    for (let r = 0; r <= rings; r++) {
      const tR = r / rings;
      const rad = innerR + (outerR - innerR) * tR;
      const ridgeEnv = Math.sin(tR * Math.PI);
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        const n = fbm(Math.cos(ang) * 2.6 + tR * 2.2 + 5.1, Math.sin(ang) * 2.6 + tR * 2.2 + 3.7, 5);
        const detail = fbm(x * 0.035 + 12, z * 0.035 + 4, 3);
        const y = -10 + ridgeEnv * (n * 135 + (detail - 0.4) * 14);
        positions.push(x, y, z);
        uvs.push(x / 34, z / 34);

        const hNorm = Math.max(0, Math.min(1, (y + 8) / 92));
        const col = new THREE.Color();
        if (hNorm > 0.68) {
          // Snow-capped peaks
          const snowT = (hNorm - 0.68) / 0.32;
          col.setRGB(0.45 + snowT * 0.45, 0.48 + snowT * 0.44, 0.52 + snowT * 0.44);
        } else {
          // Forested base -> rocky granite
          col.setRGB(0.14 + hNorm * 0.32, 0.22 + hNorm * 0.24, 0.16 + hNorm * 0.28);
        }
        colors.push(col.r, col.g, col.b);
      }
    }

    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * (segs + 1) + s;
        const b = a + 1;
        const c = a + (segs + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const value = 180 + 65 * fbm(x / 14, y / 14, 4) + 10 * hash2D(x, y);
        pixels.data[i] = value;
        pixels.data[i + 1] = value;
        pixels.data[i + 2] = value;
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 0.94, metalness: 0.02 })
    );
  }

  // Catmull-Rom Spline Helper for Smooth Curved Automotive Body Surfaces
  function catmullRomArray(pts, subdivisions) {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];
      const steps = i === n - 2 ? subdivisions + 1 : subdivisions;
      for (let s = 0; s < steps; s++) {
        const t = s / subdivisions;
        const t2 = t * t;
        const t3 = t2 * t;
        const row = [];
        for (let k = 0; k < p1.length; k++) {
          const v = 0.5 * (
            2 * p1[k] +
            (-p0[k] + p2[k]) * t +
            (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
            (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
          );
          row.push(v);
        }
        out.push(row);
      }
    }
    return out;
  }

  // High-Resolution Curved Parametric Supercar / Coupe / SUV Body Builder
  function createSculptedBodyGeometry(type) {
    const isSuv = type === 'suv';
    const isSports = type === 'sports';

    // Key longitudinal stations: [z, halfWidth, bottomY, rockerY, fenderPeakY, shoulderY, roofHalfW, roofY]
    let keyStations;
    if (isSports) {
      // Mid-engine C8-style supercar: low sharp nose, tucked waist, wide muscular rear haunches
      keyStations = [
        [-2.26, 0.72, 0.22, 0.32, 0.44, 0.46, 0.45, 0.48],
        [-1.92, 0.96, 0.20, 0.42, 0.64, 0.68, 0.74, 0.70],
        [-1.36, 1.02, 0.20, 0.48, 0.72, 0.74, 0.80, 0.76],
        [-0.78, 0.96, 0.20, 0.46, 0.72, 0.76, 0.72, 0.98],
        [-0.15, 0.94, 0.20, 0.46, 0.76, 0.80, 0.64, 1.20],
        [0.55, 1.02, 0.20, 0.48, 0.82, 0.86, 0.66, 1.18],
        [1.36, 1.08, 0.20, 0.50, 0.88, 0.90, 0.84, 0.92],
        [1.98, 1.02, 0.24, 0.48, 0.86, 0.88, 0.84, 0.88],
        [2.24, 0.88, 0.28, 0.44, 0.76, 0.78, 0.74, 0.78],
      ];
    } else if (isSuv) {
      keyStations = [
        [-2.18, 0.82, 0.32, 0.46, 0.68, 0.72, 0.66, 0.74],
        [-1.80, 0.98, 0.28, 0.52, 0.88, 0.92, 0.84, 0.94],
        [-1.05, 1.02, 0.28, 0.54, 0.96, 1.00, 0.86, 1.04],
        [-0.50, 1.02, 0.28, 0.54, 1.00, 1.04, 0.78, 1.54],
        [0.50, 1.04, 0.28, 0.54, 1.02, 1.06, 0.78, 1.56],
        [1.45, 1.04, 0.28, 0.54, 1.02, 1.06, 0.76, 1.50],
        [2.05, 0.96, 0.32, 0.52, 0.96, 1.00, 0.82, 1.04],
        [2.20, 0.86, 0.36, 0.50, 0.86, 0.88, 0.74, 0.90],
      ];
    } else {
      // Sleek GT Coupe
      keyStations = [
        [-2.20, 0.76, 0.24, 0.36, 0.52, 0.54, 0.52, 0.56],
        [-1.82, 0.95, 0.22, 0.44, 0.68, 0.72, 0.76, 0.74],
        [-1.02, 0.98, 0.22, 0.48, 0.76, 0.78, 0.82, 0.82],
        [-0.42, 0.96, 0.22, 0.48, 0.78, 0.82, 0.70, 1.28],
        [0.45, 1.00, 0.22, 0.48, 0.82, 0.84, 0.70, 1.30],
        [1.35, 1.02, 0.22, 0.50, 0.84, 0.86, 0.82, 0.92],
        [2.02, 0.94, 0.26, 0.48, 0.82, 0.84, 0.78, 0.84],
        [2.18, 0.82, 0.30, 0.44, 0.74, 0.76, 0.70, 0.76],
      ];
    }

    const stations = catmullRomArray(keyStations, 4); // ~32 smooth longitudinal slices!
    const ringPts = 13; // 13 curved cross-section points per slice
    const positions = [];
    const indices = [];

    for (let s = 0; s < stations.length; s++) {
      const [z, hw, by, ry, fy, sy, rw, ty] = stations[s];
      // Wheel arch inward tuck around front (-1.36) and rear (+1.36) axles
      const archF = Math.exp(-Math.pow((z + 1.36) / 0.32, 2));
      const archR = Math.exp(-Math.pow((z - 1.36) / 0.34, 2));
      const archCut = Math.max(archF, archR);
      const lowerHW = hw * (0.90 - archCut * 0.14);
      const midY = by + archCut * 0.22;

      const profile = [
        [-lowerHW * 0.86, midY, z],
        [-lowerHW, ry + archCut * 0.16, z],
        [-hw, fy, z],
        [-hw * 0.96, sy, z],
        [-rw * 1.04, ty * 0.88 + sy * 0.12, z],
        [-rw * 0.60, ty * 0.98 + sy * 0.02, z],
        [0, ty, z],
        [rw * 0.60, ty * 0.98 + sy * 0.02, z],
        [rw * 1.04, ty * 0.88 + sy * 0.12, z],
        [hw * 0.96, sy, z],
        [hw, fy, z],
        [lowerHW, ry + archCut * 0.16, z],
        [lowerHW * 0.86, midY, z],
      ];
      for (const p of profile) positions.push(p[0], p[1], p[2]);
    }

    for (let s = 0; s < stations.length - 1; s++) {
      for (let p = 0; p < ringPts - 1; p++) {
        const a = s * ringPts + p;
        const b = a + 1;
        const c = (s + 1) * ringPts + p;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Front & rear sculpted end caps
    const fCenter = positions.length / 3;
    positions.push(0, (stations[0][2] + stations[0][7]) * 0.5, stations[0][0]);
    for (let p = 0; p < ringPts - 1; p++) indices.push(fCenter, p, p + 1);

    const lastIdx = (stations.length - 1) * ringPts;
    const rCenter = positions.length / 3;
    positions.push(0, (stations[stations.length - 1][2] + stations[stations.length - 1][7]) * 0.5, stations[stations.length - 1][0]);
    for (let p = 0; p < ringPts - 1; p++) indices.push(rCenter, lastIdx + p + 1, lastIdx + p);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Realistic Rounded Tire Geometry via LatheGeometry
  function createRealisticTireGeometry() {
    const pts = [
      new THREE.Vector2(0.22, -0.14),
      new THREE.Vector2(0.32, -0.14),
      new THREE.Vector2(0.36, -0.10),
      new THREE.Vector2(0.365, 0.0),
      new THREE.Vector2(0.36, 0.10),
      new THREE.Vector2(0.32, 0.14),
      new THREE.Vector2(0.22, 0.14),
    ];
    const geo = new THREE.LatheGeometry(pts, 28);
    geo.rotateZ(Math.PI / 2);
    return geo;
  }

  const sharedTireGeo = createRealisticTireGeometry();

  function createDetailedCarMesh(colorHex, type = 'sports', isPlayer = false, contactShadowTex = null) {
    const carGroup = new THREE.Group();
    const isSuv = type === 'suv';
    const isSports = type === 'sports';
    const bodyL = isSports ? 4.48 : 4.36;
    const bodyW = 2.08;

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      metalness: 0.68,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0d1015, roughness: 0.45, metalness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x09111e,
      metalness: 0.1,
      roughness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.9,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.28 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });
    const revMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 1.25,
    });
    const indMatL = new THREE.MeshBasicMaterial({ color: 0x332200 });
    const indMatR = new THREE.MeshBasicMaterial({ color: 0x332200 });

    if (contactShadowTex) {
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(bodyW * 1.28, bodyL * 1.12),
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.025;
      carGroup.add(shadowPlane);
    }

    const chassisGroup = new THREE.Group();
    carGroup.add(chassisGroup);

    // Sculpted Curved Lofted Body
    const bodyMesh = new THREE.Mesh(createSculptedBodyGeometry(type), paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    chassisGroup.add(bodyMesh);

    // Visible Interior Bucket Seats (behind transparent glass)
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    [-0.36, 0.36].forEach((sx) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.38), seatMat);
      seat.position.set(sx, 0.76, 0.08);
      seat.rotation.x = -0.18;
      chassisGroup.add(seat);
    });

    // Curved Tinted Rear & Side Glass
    const hDeck = isSuv ? 1.04 : isSports ? 0.84 : 0.86;
    const hRoof = isSuv ? 1.54 : isSports ? 1.20 : 1.28;
    const rearGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.85, 16, 1, true, -Math.PI * 0.35, Math.PI * 0.7), glassMat);
    rearGlass.rotation.x = -Math.PI / 2 + 0.48;
    rearGlass.scale.set(1, 1, 0.42);
    rearGlass.position.set(0, hRoof - 0.16, 0.75);
    chassisGroup.add(rearGlass);

    // Sculpted Side Mirrors
    const mirrorGeo = new THREE.SphereGeometry(0.11, 10, 8);
    mirrorGeo.scale(1.3, 0.75, 1.0);
    const mL = new THREE.Mesh(mirrorGeo, paintMat);
    mL.position.set(-1.02, hDeck + 0.08, -0.58);
    const mR = mL.clone();
    mR.position.x = 1.02;
    chassisGroup.add(mL, mR);

    // Carbon-Fiber Side Air Intake Scoops & Rear Honeycomb Mesh Vents (for sports cars)
    if (isSports) {
      const intakeGeo = new THREE.BoxGeometry(0.08, 0.34, 0.75);
      const intakeL = new THREE.Mesh(intakeGeo, darkTrimMat);
      intakeL.position.set(-0.98, 0.58, 0.35);
      intakeL.rotation.z = 0.08;
      const intakeR = intakeL.clone();
      intakeR.position.x = 0.98;
      intakeR.rotation.z = -0.08;
      chassisGroup.add(intakeL, intakeR);

      const rearVentGeo = new THREE.BoxGeometry(0.38, 0.14, 0.05);
      const ventL = new THREE.Mesh(rearVentGeo, darkTrimMat);
      ventL.position.set(-0.62, hDeck - 0.24, bodyL / 2 + 0.01);
      const ventR = ventL.clone();
      ventR.position.x = 0.62;
      chassisGroup.add(ventL, ventR);
    }

    // Finned Rear Diffuser + Quad Titanium Exhausts
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.20, 0.18), darkTrimMat);
    diffuser.position.set(0, 0.32, bodyL / 2 - 0.04);
    chassisGroup.add(diffuser);

    for (let f = -0.6; f <= 0.6; f += 0.3) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.22), darkTrimMat);
      fin.position.set(f, 0.28, bodyL / 2 - 0.02);
      chassisGroup.add(fin);
    }

    const exhaustGeo = new THREE.CylinderGeometry(0.058, 0.062, 0.16, 12);
    exhaustGeo.rotateX(Math.PI / 2);
    [-0.60, -0.44, 0.44, 0.60].forEach((ex) => {
      const tip = new THREE.Mesh(exhaustGeo, rimMat);
      tip.position.set(ex, 0.29, bodyL / 2 + 0.02);
      chassisGroup.add(tip);
    });

    // License Plate
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.13, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 })
    );
    plate.position.set(0, 0.54, bodyL / 2 - 0.01);
    chassisGroup.add(plate);

    // Cambered Swan-Neck Carbon Wing (for sports/player)
    if (isSports) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.04, 0.30), darkTrimMat);
      wing.position.set(0, hDeck + 0.24, bodyL / 2 - 0.24);
      wing.rotation.x = 0.08;
      wing.castShadow = true;
      [-0.50, 0.50].forEach((sx) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.16), darkTrimMat);
        strut.position.set(sx, hDeck + 0.11, bodyL / 2 - 0.24);
        strut.rotation.x = -0.22;
        chassisGroup.add(strut);
      });
      const endPlateL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.36), darkTrimMat);
      endPlateL.position.set(-0.91, hDeck + 0.22, bodyL / 2 - 0.24);
      const endPlateR = endPlateL.clone();
      endPlateR.position.x = 0.91;
      chassisGroup.add(wing, endPlateL, endPlateR);
    }

    // Angular C8-style LED Taillights with Dark Automotive Bezel + Reverse + Indicators
    const bezelGeo = new THREE.BoxGeometry(0.54, 0.14, 0.05);
    const bezelL = new THREE.Mesh(bezelGeo, darkTrimMat);
    bezelL.position.set(-0.62, hDeck - 0.10, bodyL / 2 + 0.01);
    bezelL.rotation.z = 0.08;
    const bezelR = bezelL.clone();
    bezelR.position.x = 0.62;
    bezelR.rotation.z = -0.08;
    chassisGroup.add(bezelL, bezelR);

    const tailGeo = new THREE.BoxGeometry(0.46, 0.075, 0.06);
    const tailL = new THREE.Mesh(tailGeo, tailMat);
    tailL.position.set(-0.62, hDeck - 0.10, bodyL / 2 + 0.03);
    tailL.rotation.z = 0.08;
    const tailR = new THREE.Mesh(tailGeo, tailMat);
    tailR.position.set(0.62, hDeck - 0.10, bodyL / 2 + 0.03);
    tailR.rotation.z = -0.08;

    const revGeo = new THREE.BoxGeometry(0.16, 0.045, 0.06);
    const revL = new THREE.Mesh(revGeo, revMat);
    revL.position.set(-0.46, hDeck - 0.17, bodyL / 2 + 0.03);
    const revR = revL.clone();
    revR.position.x = 0.46;

    const indGeo = new THREE.BoxGeometry(0.14, 0.07, 0.06);
    const indL = new THREE.Mesh(indGeo, indMatL);
    indL.position.set(-0.88, hDeck - 0.09, bodyL / 2 + 0.03);
    const indR = new THREE.Mesh(indGeo, indMatR);
    indR.position.set(0.88, hDeck - 0.09, bodyL / 2 + 0.03);
    chassisGroup.add(tailL, tailR, revL, revR, indL, indR);

    // Headlights
    const headGeo = new THREE.BoxGeometry(0.42, 0.09, 0.06);
    const headL = new THREE.Mesh(headGeo, headMat);
    headL.position.set(-0.60, 0.50, -bodyL / 2 + 0.04);
    const headR = new THREE.Mesh(headGeo, headMat);
    headR.position.set(0.60, 0.50, -bodyL / 2 + 0.04);
    chassisGroup.add(headL, headR);

    let headSpot = null;
    if (isPlayer) {
      headSpot = new THREE.SpotLight(0xfffbeb, 0.0, 52, 0.52, 0.65, 1.4);
      headSpot.position.set(0, 0.65, -bodyL / 2);
      headSpot.target.position.set(0, 0.0, -34);
      chassisGroup.add(headSpot);
      chassisGroup.add(headSpot.target);
    }

    const flameGeo = new THREE.ConeGeometry(0.11, 0.72, 8);
    flameGeo.rotateX(Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 });
    const flameL = new THREE.Mesh(flameGeo, flameMat);
    flameL.position.set(-0.52, 0.29, bodyL / 2 + 0.34);
    flameL.visible = false;
    const flameR = flameL.clone();
    flameR.position.x = 0.52;
    chassisGroup.add(flameL, flameR);

    // 4 Rounded LatheGeometry Tires + Multi-Spoke Alloy Rims + Brake Rotors & Calipers
    const discGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.05, 18);
    discGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.26, 0.032, 0.41);

    const wheels = [];
    const frontPivots = [];
    const wPositions = [
      { x: -0.94, z: -1.36, front: true },
      { x: 0.94, z: -1.36, front: true },
      { x: -0.98, z: 1.36, front: false },
      { x: 0.98, z: 1.36, front: false },
    ];
    for (const wp of wPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, 0.36, wp.z);
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(sharedTireGeo, tireMat);
      tire.castShadow = true;
      const disc = new THREE.Mesh(discGeo, discMat);
      wheel.add(tire, disc);
      for (let sp = 0; sp < 5; sp++) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.x = (sp / 5) * Math.PI;
        wheel.add(spoke);
      }
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.11), caliperMat);
      caliper.position.set(0, 0.11, -0.11);
      pivot.add(wheel, caliper);
      carGroup.add(pivot);
      wheels.push(wheel);
      if (wp.front) frontPivots.push(pivot);
    }

    carGroup.userData = { wheels, frontPivots, tailMat, revMat, indMatL, indMatR, flameL, flameR, chassisGroup, headSpot, paintColor: colorHex };
    return carGroup;
  }

  function createRoadsideRock(variant = 0) {
    const geo = new THREE.IcosahedronGeometry(1.1 + (variant % 3) * 0.45, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n = 0.72 + fbm(x * 1.4 + variant, z * 1.4 + y, 3) * 0.55;
      pos.setXYZ(i, x * n, y * n * 0.72, z * n);
    }
    const normals = geo.attributes.normal;
    const normal = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      normal.set(pos.getX(i), pos.getY(i) / (0.72 * 0.72), pos.getZ(i)).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    normals.needsUpdate = true;
    const rock = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x2d2b28, roughness: 0.96, metalness: 0.02 })
    );
    rock.castShadow = true;
    rock.receiveShadow = true;
    return rock;
  }

  // Pitched-Roof Architectural Countryside Structure (Zero plain rectangular blocks!)
  function createDetailedBuilding(bldgTex, variant = 0) {
    const g = new THREE.Group();
    const w = 10 + (variant % 3) * 3;
    const h = 7 + (variant % 3) * 3;
    const d = 9 + (variant % 2) * 3;

    const wallMat = new THREE.MeshStandardMaterial({ map: bldgTex, roughness: 0.65, metalness: 0.1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    base.position.y = h / 2;
    base.castShadow = true;
    base.receiveShadow = true;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.8, 4), roofMat);
    roof.position.y = h + 1.9;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(base, roof);
    return g;
  }

  function createChevronSign() {
    const g = new THREE.Group();
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 })
    );
    post.position.y = 1.1;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const cx = c.getContext('2d');
    cx.fillStyle = '#eab308';
    cx.fillRect(0, 0, 128, 128);
    cx.fillStyle = '#111827';
    cx.beginPath();
    cx.moveTo(32, 20);
    cx.lineTo(68, 20);
    cx.lineTo(100, 64);
    cx.lineTo(68, 108);
    cx.lineTo(32, 108);
    cx.lineTo(64, 64);
    cx.closePath();
    cx.fill();
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.4 })
    );
    board.position.y = 1.95;
    g.add(post, board);
    return g;
  }

  // 512x512 Feathered Tropical Palm Frond Texture
  function createPalmFrondTexture() {
    // One feather-shaped leaf, laid along the length of a curved 3D frond.
    const leaf = document.createElement('canvas');
    leaf.width = 512;
    leaf.height = 128;
    const ctx = leaf.getContext('2d');
    ctx.strokeStyle = '#79834a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(505, 64);
    ctx.stroke();
    for (let x = 20; x < 490; x += 7) {
      const spread = 52 * Math.sin(Math.PI * x / 512) ** 0.7;
      for (const side of [-1, 1]) {
        const g = 74 + Math.floor(hash2D(x, side) * 48);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.63)},${g},${Math.floor(g * 0.38)})`;
        ctx.beginPath();
        ctx.moveTo(x, 64);
        ctx.quadraticCurveTo(x + 12, 64 + side * spread * 0.65, x + 32, 64 + side * spread);
        ctx.quadraticCurveTo(x + 18, 64 + side * spread * 0.25, x + 5, 64);
        ctx.fill();
      }
    }
    const leafTexture = new THREE.CanvasTexture(leaf);
    leafTexture.encoding = THREE.sRGBEncoding;
    return leafTexture;
  }

  function createLegacyPalmTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const cx = c.getContext('2d');
    cx.clearRect(0, 0, 512, 512);
    for (let f = 0; f < 11; f++) {
      const ang = (f / 11) * Math.PI * 2;
      cx.save();
      cx.translate(256, 256);
      cx.rotate(ang);
      cx.strokeStyle = '#365314';
      cx.lineWidth = 5;
      cx.beginPath();
      cx.moveTo(0, 0);
      cx.quadraticCurveTo(110, -28, 240, 20);
      cx.stroke();
      for (let lf = 24; lf < 232; lf += 8) {
        const g = 65 + Math.floor(Math.random() * 56);
        const len = 26 * (1 - lf / 280);
        cx.fillStyle = `rgb(${Math.floor(g * 0.50)}, ${g}, ${Math.floor(g * 0.24)})`;
        cx.beginPath();
        cx.ellipse(lf, -len * 0.45, len, 3.2, 0.55, 0, Math.PI * 2);
        cx.ellipse(lf, len * 0.45, len, 3.2, -0.55, 0, Math.PI * 2);
        cx.fill();
      }
      cx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Concrete Highway Overpass Bridge
  function createOverpassBridge(roadWidth) {
    const g = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.05 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 48, 1.4, 7.5), concreteMat);
    deck.position.set(0, 8.2, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;

    const parapetL = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 48, 0.9, 0.4), concreteMat);
    parapetL.position.set(0, 9.3, -3.55);
    const parapetR = parapetL.clone();
    parapetR.position.z = 3.55;

    const pierL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 5.2), concreteMat);
    pierL.position.set(-roadWidth / 2 - 4.2, 4.1, 0);
    pierL.castShadow = true;
    const pierR = pierL.clone();
    pierR.position.x = roadWidth / 2 + 4.2;

    g.add(deck, parapetL, parapetR, pierL, pierR);
    return g;
  }

  // GLTFLoader Pipeline with Auto-Scaling, Grounding, Wheel Detection & Fallback
  let embeddedCarPromise = null;
  function loadGLTFCarWithFallback(glbUrl, targetGroup) {
    if (typeof THREE.GLTFLoader !== 'function') return;
    const loader = new THREE.GLTFLoader();
    let source;
    if (window.ApexCarGLB) {
      if (!embeddedCarPromise) {
        embeddedCarPromise = new Promise((resolve, reject) => {
          const bytes = Uint8Array.from(atob(window.ApexCarGLB), c => c.charCodeAt(0));
          loader.parse(bytes.buffer, '', resolve, reject);
        });
      }
      source = embeddedCarPromise;
    } else if (window.location.protocol !== 'file:') {
      source = new Promise((resolve, reject) => loader.load(glbUrl, resolve, undefined, reject));
    } else return;
    source.then(gltf => {
      const model = gltf.scene.clone(true);
      const normalized = new THREE.Group();
      const orientation = new THREE.Group();
      orientation.rotation.y = Math.PI / 2;
      orientation.add(model);
      normalized.add(orientation);
      let box = new THREE.Box3().setFromObject(normalized);
      const size = box.getSize(new THREE.Vector3());
      const scale = 4.45 / Math.max(size.x, size.z);
      if (!Number.isFinite(scale) || scale <= 0) return;
      orientation.scale.setScalar(scale);
      box = new THREE.Box3().setFromObject(normalized);
      const center = box.getCenter(new THREE.Vector3());
      orientation.position.set(-center.x, -box.min.y, -center.z);
      const paintMaterials = new Map();
      const wheelParts = [];
      model.traverse(child => {
        if (/^Wheel_(Hub|Spoke)/i.test(child.name)) child.visible = false;
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        function tint(mat) {
          if (!mat || !/spectral blue.*clearcoat/i.test(mat.name)) return mat;
          if (!paintMaterials.has(mat)) {
            const copy = mat.clone();
            copy.color.setHex(targetGroup.userData.paintColor);
            paintMaterials.set(mat, copy);
          }
          return paintMaterials.get(mat);
        }
        child.material = Array.isArray(child.material) ? child.material.map(tint) : tint(child.material);
        const match = child.name.match(/^(Front|Rear)_(Left|Right)_(Tire|Rim|Brake)/i);
        if (match && !/caliper/i.test(child.name)) wheelParts.push({ child, key: match[1] + '_' + match[2] });
      });
      normalized.updateMatrixWorld(true);
      const wheels = [], frontPivots = [];
      for (const key of ['Front_Left', 'Front_Right', 'Rear_Left', 'Rear_Right']) {
        const parts = wheelParts.filter(p => p.key === key).map(p => p.child);
        const tire = parts.find(p => /_Tire$/i.test(p.name));
        if (!tire) continue;
        const position = tire.getWorldPosition(new THREE.Vector3());
        const steering = new THREE.Group();
        steering.position.copy(position);
        normalized.add(steering);
        const spin = new THREE.Group();
        steering.add(spin);
        normalized.updateMatrixWorld(true);
        for (const part of parts) spin.attach(part);
        wheels.push(spin);
        if (key.startsWith('Front')) frontPivots.push(steering);
      }
      // Batch stationary body panels by material. Wheels remain separate for animation.
      normalized.updateMatrixWorld(true);
      const batches = new Map();
      orientation.traverse(child => {
        if (!child.isMesh || !child.visible || Array.isArray(child.material)) return;
        const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
        geo.applyMatrix4(child.matrixWorld);
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!batches.has(child.material)) batches.set(child.material, []);
        batches.get(child.material).push({ child, geo });
      });
      for (const [material, entries] of batches) {
        const count = entries.reduce((sum, entry) => sum + entry.geo.attributes.position.count, 0);
        const positions = new Float32Array(count * 3);
        const normals = new Float32Array(count * 3);
        const uvs = new Float32Array(count * 2);
        let offset = 0;
        for (const { child, geo } of entries) {
          const n = geo.attributes.position.count;
          positions.set(geo.attributes.position.array, offset * 3);
          normals.set(geo.attributes.normal.array, offset * 3);
          if (geo.attributes.uv) uvs.set(geo.attributes.uv.array, offset * 2);
          offset += n;
          child.parent.remove(child);
          geo.dispose();
        }
        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        normalized.add(mesh);
      }
      orientation.visible = false;
      for (const wheel of targetGroup.userData.wheels) {
        if (wheel.parent) wheel.parent.visible = false;
      }
      targetGroup.userData.chassisGroup.visible = false;
      targetGroup.userData.wheels = wheels;
      targetGroup.userData.frontPivots = frontPivots;
      targetGroup.add(normalized);
    }).catch(error => console.warn('Car model could not be loaded; using procedural fallback.', error));
  }

  // RGBELoader Pipeline for Real .hdr Skyboxes (with equirectangular procedural fallback)
  function loadHDRIWithFallback(renderer, scene, hdrUrl, onDone) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    if (window.ApexOutdoorHDR && typeof THREE.RGBELoader === 'function') {
      try {
        const bytes = Uint8Array.from(atob(window.ApexOutdoorHDR), c => c.charCodeAt(0));
        const image = new THREE.RGBELoader().parse(bytes.buffer);
        const texture = new THREE.DataTexture(image.data, image.width, image.height, THREE.RGBAFormat, image.type);
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.encoding = THREE.LinearEncoding;
        texture.flipY = true;
        texture.minFilter = texture.magFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        const environment = pmrem.fromEquirectangular(texture);
        scene.environment = environment.texture;
        texture.dispose();
        pmrem.dispose();
        if (onDone) onDone(true);
        return;
      } catch (error) {
        console.warn('Outdoor HDR could not be decoded.', error);
      }
    }

    function useProceduralFallback() {
      const hdriTex = createHDRIEnvironmentTexture();
      const envRT = pmrem.fromEquirectangular(hdriTex);
      scene.environment = envRT.texture;
      hdriTex.dispose();
      pmrem.dispose();
      if (onDone) onDone(false);
    }

    if (window.location.protocol === 'file:' || typeof THREE.RGBELoader !== 'function') {
      useProceduralFallback();
      return;
    }

    new THREE.RGBELoader().load(
      hdrUrl,
      (hdrTex) => {
        const envRT = pmrem.fromEquirectangular(hdrTex);
        scene.environment = envRT.texture;
        scene.background = envRT.texture;
        hdrTex.dispose();
        pmrem.dispose();
        if (onDone) onDone(true);
      },
      undefined,
      useProceduralFallback
    );
  }

  return {
    fbm,
    createHDRIEnvironmentTexture,
    loadHDRIWithFallback,
    createBarkTexture,
    createAsphaltPBRMaps,
    createGrassPBRMaps,
    createContactShadowTexture,
    createFoliageTexture,
    createPalmFrondTexture,
    createGrassTuftTexture,
    createBuildingTexture,
    createMountainRange,
    createDetailedCarMesh,
    createRoadsideRock,
    createDetailedBuilding,
    createChevronSign,
    createOverpassBridge,
    loadGLTFCarWithFallback,
  };
})();
