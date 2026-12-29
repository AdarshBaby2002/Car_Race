// Rebuild the offline model bundle after replacing any source GLB.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'assets', 'models');
const files = {
  lamborghini: 'lamborghini-aventador.glb',
  porsche: 'porsche-911.glb',
  bmw: 'bmw-m4-web.glb',
  spectral: 'spectral-gt-rs.glb',
  concept: 'car-concept.glb',
  bugatti: 'bugatti-chiron.glb'
};
const models = Object.fromEntries(Object.entries(files).map(([key, file]) =>
  [key, fs.readFileSync(path.join(dir, file)).toString('base64')]));
const draco = fs.readFileSync(path.join(dir, 'draco_decoder.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'car-data.js'),
  'window.ApexCarModels = ' + JSON.stringify(models) + ';\n' +
  'window.ApexDracoDecoder = ' + JSON.stringify(draco) + ';\n' +
  'window.ApexOutdoorHDR = ' + JSON.stringify(fs.readFileSync(
    path.join(__dirname, 'assets', 'environments', 'outdoor.hdr')).toString('base64')) + ';\n');
