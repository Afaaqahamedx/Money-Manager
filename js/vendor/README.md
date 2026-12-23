SheetJS Community Edition vendoring note
========================================

Required file: xlsx.full.min.js
Version: 0.20.3
Official source: https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js

Download this exact official build into this directory:

  curl -fL https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js -o xlsx.full.min.js

Official MD5 published by SheetJS: 6b3130af1ceadf07caa0ec08af7addff
Verify with:

  md5sum xlsx.full.min.js

The app loads this local file from index.html. It does not load SheetJS from a CDN at runtime.
