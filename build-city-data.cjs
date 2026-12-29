const fs = require('fs');
const path = require('path');
const names = ['realistic-city-building','brick-apartment-building','art-deco-skyscraper',
  'glass-skyscraper-tower','modern-office-building','hotel-building',
  'downtown-storefront-row','new-york-city-building'];
const data = {};
for (const name of names) {
  const file = fs.readFileSync(path.join(__dirname,'assets/models/city',name+'.glb'));
  if (file.toString('ascii',0,4) !== 'glTF') throw Error('Invalid GLB: '+name);
  data[name] = file.toString('base64');
}
fs.writeFileSync(path.join(__dirname,'city-data.js'),'window.ApexCityData = '+JSON.stringify(data)+';');
