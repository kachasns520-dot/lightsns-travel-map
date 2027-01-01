(function () {
  var MODULE_ID = 'lightsns-pc-page-travel-map';
  var MODES = {
    cycling: { label: '骑行', color: '#f59e0b' },
    rowing: { label: '划船', color: '#2563eb' },
    hiking: { label: '徒步', color: '#16a34a' },
    hitchhiking: { label: '搭车', color: '#9333ea' },
    driving: { label: '自驾', color: '#7c3aed' },
    boat: { label: '船', color: '#0ea5e9' },
    bus: { label: '巴士', color: '#65a30d' },
    train: { label: '火车', color: '#dc2626' },
    motorbike: { label: '摩托', color: '#db2777' },
    running: { label: '跑步', color: '#059669' },
    swimming: { label: '游泳', color: '#0891b2' },
    other: { label: '其他', color: '#64748b' }
  };
  var MODE_ORDER = Object.keys(MODES);
  var MAP_STYLES = [
    { id: 'travelmap', name: 'TravelMap', file: 'vendor/travel-style.json', swatch: 'linear-gradient(135deg,#f9f6e7 45%,#aadaff 45%)' },
    { id: 'satellite', name: 'Satellite', file: 'vendor/travel-style-sat.json', swatch: 'linear-gradient(135deg,#244a5a 42%,#b26b3a 42%)' },
    { id: 'outdoor', name: 'Outdoor', file: 'vendor/travel-style-outdoor.json', swatch: 'linear-gradient(135deg,#e8efe2 38%,#9dc7a4 38%,#aadaff 72%)' },
    { id: 'light', name: 'Light', file: 'vendor/travel-style-light.json', swatch: 'linear-gradient(135deg,#f4f4f4 50%,#d8dce2 50%)' },
    { id: 'dark', name: 'Dark', file: 'vendor/travel-style-dark.json', swatch: 'linear-gradient(135deg,#2c3138 50%,#1a1e24 50%)' },
    { id: 'ocean', name: 'Ocean', file: 'vendor/travel-style-ocean.json', swatch: 'linear-gradient(135deg,#cfe7f7 42%,#5c9bc9 42%)' },
    { id: 'geography', name: 'Geography Class', file: 'vendor/travel-style-geography.json', swatch: 'linear-gradient(135deg,#f4e2c4 34%,#d8e8c6 34%,#aadaff 68%)' },
    { id: 'voyager', name: 'Voyager', file: 'vendor/travel-style-voyager.json', swatch: 'linear-gradient(135deg,#f8f7f4 42%,#d4e7f2 42%,#f3d9a4 74%)' },
    { id: 'blue', name: 'Blue palette', file: 'vendor/travel-style-blue.json', swatch: 'linear-gradient(135deg,#dcecf8 45%,#7fb1dc 45%)' },
    { id: 'terrain', name: 'Terrain', file: 'vendor/travel-style-terrain.json', swatch: 'linear-gradient(135deg,#e8e0d0 34%,#b9b09a 34%,#a9c8dd 68%)' },
    { id: 'winter', name: 'Winter', file: 'vendor/travel-style-winter.json', swatch: 'linear-gradient(135deg,#ffffff 45%,#cfe6f7 45%)' },
    { id: 'osm', name: 'OpenStreetMap', file: 'vendor/travel-style-osm.json', swatch: 'linear-gradient(135deg,#f2efe9 38%,#c8e1b5 38%,#aadaff 72%)' }
  ];
  function mapStyleById(id) {
    for (var i = 0; i < MAP_STYLES.length; i++) {
      if (MAP_STYLES[i].id === id) return MAP_STYLES[i];
    }
    return null;
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function modeOf(name) {
    return MODES[name] || MODES.other;
  }

  function baseUrl() {
    return (window.ls && window.ls.home_url) ? window.ls.home_url : '';
  }

  function fullPath(p) {
    return baseUrl() + p;
  }

  function fmtDateCn(s) {
    if (!s) return '';
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return s;
    return parseInt(m[1], 10) + '年' + parseInt(m[2], 10) + '月' + parseInt(m[3], 10) + '日';
  }

  function dateRangeText(trip) {
    if (!trip.start_date && !trip.end_date) return '未填写日期';
    if (trip.start_date === trip.end_date) return fmtDateCn(trip.start_date);
    if (trip.start_date && trip.end_date && trip.start_date.slice(0, 4) === trip.end_date.slice(0, 4)) {
      return fmtDateCn(trip.start_date) + ' – ' + fmtDateCn(trip.end_date).replace(/^\d+年/, '');
    }
    return [fmtDateCn(trip.start_date), fmtDateCn(trip.end_date)].filter(Boolean).join(' – ');
  }

  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(ts * 1000);
    if (isNaN(d.getTime())) return '';
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function haversine(a, b) {
    var R = 6371;
    var lat1 = Number(a.lat) * Math.PI / 180;
    var lat2 = Number(b.lat) * Math.PI / 180;
    var dLat = (Number(b.lat) - Number(a.lat)) * Math.PI / 180;
    var dLng = (Number(b.lng) - Number(a.lng)) * Math.PI / 180;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function fmtKm(km) {
    return Math.round(km).toLocaleString('zh-CN') + ' km';
  }

  function tripStats(trip) {
    var spots = trip.spots || [];
    var km = 0;
    for (var i = 1; i < spots.length; i++) km += haversine(spots[i - 1], spots[i]);
    var days = 0;
    if (trip.start_date && trip.end_date) {
      var s = new Date(trip.start_date + 'T00:00:00Z').getTime();
      var e = new Date(trip.end_date + 'T00:00:00Z').getTime();
      if (!isNaN(s) && !isNaN(e) && e >= s) days = Math.round((e - s) / 86400000) + 1;
    }
    return { km: km, days: days };
  }

  function loadCss(href) {
    var existing = document.querySelector('link[data-lstm-css="' + href + '"]');
    if (existing) {
      if (existing.getAttribute('data-loaded') === '1') return Promise.resolve();
      return new Promise(function (resolve) {
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { resolve(); });
        setTimeout(resolve, 1500);
      });
    }
    return new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-lstm-css', href);
      link.addEventListener('load', function () { link.setAttribute('data-loaded', '1'); resolve(); });
      link.addEventListener('error', function () { resolve(); });
      setTimeout(resolve, 1500);
      document.head.appendChild(link);
    });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-lstm-js="' + src + '"]');
      if (existing) {
        if (existing.getAttribute('data-loaded') === '1') return resolve();
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { reject(new Error('地图组件加载失败')); });
        return;
      }
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.setAttribute('data-lstm-js', src);
      script.onload = function () { script.setAttribute('data-loaded', '1'); resolve(); };
      script.onerror = function () { reject(new Error('地图组件加载失败')); };
      document.body.appendChild(script);
    });
  }

  function ensureMapLibre(env) {
    if (window.maplibregl) return Promise.resolve();
    return loadCss(env.asset + 'vendor/maplibre-gl.css').then(function () {
      return loadScript(env.asset + 'vendor/maplibre-gl.js');
    }).then(function () {
      if (!window.maplibregl) throw new Error('地图组件加载失败');
    });
  }

  function api(env, action, data) {
    return LS.request(env.action + action, data || {}, { api_type: 'full' }).then(
      function (res) {
        if (!res) throw new Error('请求失败');
        if (res.code !== 1) throw new Error(res.msg || '请求失败');
        return res.data || {};
      },
      function (err) {
        throw new Error((err && err.msg) || '请求失败');
      }
    );
  }

  function uploadFile(env, action, data) {
    return LS.upload({ api: env.action + action, data: data }).then(
      function (res) {
        if (!res) throw new Error('上传失败');
        if (res.code !== 1) throw new Error(res.msg || '上传失败');
        return res.data || {};
      },
      function (err) {
        throw new Error((err && err.msg) || '上传失败');
      }
    );
  }

  function toast(msg, kind) {
    try {
      if (!window.LS || !LS.ui || !LS.ui.toast) return;
      if (typeof LS.ui.toast === 'function') { LS.ui.toast(msg); return; }
      var fn = LS.ui.toast[kind === 'error' ? 'error' : 'success'];
      if (typeof fn === 'function') fn(msg);
    } catch (e) {}
  }

  function goLogin(env) {
    if (env.mobile && window.LS && LS.router && typeof LS.router.push === 'function') {
      LS.router.push('/login');
      return;
    }
    if (window.LS && LS.loginDialog && typeof LS.loginDialog.open === 'function') {
      LS.loginDialog.open();
      return;
    }
    location.href = fullPath('/login');
  }

  function navigate(env, path) {
    if (env.navigate) {
      env.navigate(path);
      return;
    }
    if (env.mobile && window.LS && LS.router && typeof LS.router.push === 'function') {
      LS.router.push(path);
      return;
    }
    location.href = fullPath(path);
  }

  function parseRoute() {
    var p = location.pathname.replace(/\/+$/, '');
    var m;
    if (/\/travel\/manage$/.test(p)) return { name: 'manage' };
    m = p.match(/\/travel\/u\/(\d+)\/about$/);
    if (m) return { name: 'about', uid: parseInt(m[1], 10) };
    m = p.match(/\/travel\/u\/(\d+)$/);
    if (m) return { name: 'user', uid: parseInt(m[1], 10) };
    m = p.match(/\/travel\/group\/(\d+)$/);
    if (m) return { name: 'group', id: parseInt(m[1], 10) };
    m = p.match(/\/travel\/trip\/(\d+)$/);
    if (m) return { name: 'trip', id: parseInt(m[1], 10) };
    m = p.match(/\/travel\/spot\/(\d+)$/);
    if (m) return { name: 'spot', id: parseInt(m[1], 10) };
    return { name: 'home' };
  }

  function flagEmoji(code) {
    code = String(code || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return '';
    var base = 0x1F1E6;
    return String.fromCodePoint(base + code.charCodeAt(0) - 65) + String.fromCodePoint(base + code.charCodeAt(1) - 65);
  }

  function tripModes(trip) {
    var list = [];
    (trip.spots || []).forEach(function (s) {
      if (list.indexOf(s.mode) < 0) list.push(s.mode);
    });
    return list;
  }

  function modeLegendHtml(modes) {
    if (!modes.length) return '';
    return '<div class="lstm-legend">' + modes.map(function (name) {
      var m = modeOf(name);
      return '<span class="lstm-legend-item"><i class="lstm-dot" style="background:' + m.color + '"></i>' + esc(m.label) + '</span>';
    }).join('') + '</div>';
  }

  function firstPhoto(trip) {
    var spots = trip.spots || [];
    for (var i = 0; i < spots.length; i++) {
      if (spots[i].photos && spots[i].photos.length) return spots[i].photos[0];
    }
    return null;
  }

  function tripThumbHtml(trip) {
    var p = firstPhoto(trip);
    if (p) {
      return '<span class="lstm-trip-thumb"><img src="' + esc(p.thumb_url || p.url) + '" alt="" loading="lazy"></span>';
    }
    var modes = tripModes(trip);
    var color = modes.length ? modeOf(modes[0]).color : '#2563eb';
    return '<span class="lstm-trip-thumb lstm-trip-thumb-empty" style="background:' + color + '1a;color:' + color + '">' +
      '<i class="lstm-pin" style="background:' + color + '"></i></span>';
  }

  function tripItemHtml(trip, stats, active) {
    var flag = '';
    var spots = trip.spots || [];
    for (var i = 0; i < spots.length; i++) {
      if (spots[i].country_code) { flag = flagEmoji(spots[i].country_code); break; }
    }
    return '<a class="lstm-trip-item' + (active ? ' is-active' : '') + '" href="' + esc(fullPath('/travel/trip/' + trip.id)) + '" data-nav="/travel/trip/' + trip.id + '" data-trip-id="' + trip.id + '">' +
      tripThumbHtml(trip) +
      '<span class="lstm-trip-body">' +
      '<span class="lstm-trip-name">' + esc(trip.title) + '</span>' +
      '<span class="lstm-trip-date">' + esc(dateRangeText(trip)) + (flag ? ' <span class="lstm-flag">' + flag + '</span>' : '') + '</span>' +
      '<span class="lstm-trip-meta">' + trip.spots.length + ' 个点位' + (stats && stats.km > 0 ? ' · ' + fmtKm(stats.km) : '') + '</span>' +
      '</span></a>';
  }

  function groupItemHtml(group, trips) {
    var pics = [];
    trips.forEach(function (t) {
      if (pics.length < 3) {
        var p = firstPhoto(t);
        if (p) pics.push(p.thumb_url || p.url);
      }
    });
    var thumbs;
    if (!pics.length) {
      var color = trips.length && tripModes(trips[0]).length ? modeOf(tripModes(trips[0])[0]).color : '#2f80ed';
      thumbs = '<span class="lstm-trip-thumb lstm-trip-thumb-empty" style="background:' + color + '1a"><i class="lstm-pin" style="background:' + color + '"></i></span>';
    } else if (pics.length === 1) {
      thumbs = '<span class="lstm-trip-thumb"><img src="' + esc(pics[0]) + '" alt="" loading="lazy"></span>';
    } else {
      thumbs = '<span class="lstm-trip-thumb lstm-group-thumb">' + pics.map(function (u, i) {
        return '<img class="lstm-group-stack" src="' + esc(u) + '" alt="" style="z-index:' + (i + 1) + '" loading="lazy">';
      }).join('') + '</span>';
    }
    return '<a class="lstm-trip-item lstm-group-item" href="' + esc(fullPath('/travel/group/' + group.id)) + '" data-nav="/travel/group/' + group.id + '" data-group-id="' + group.id + '" data-trip-ids="' + esc(trips.map(function (t) { return t.id; }).join(',')) + '">' +
      thumbs +
      '<span class="lstm-trip-body">' +
      '<span class="lstm-trip-name">' + esc(group.name) + '</span>' +
      '<span class="lstm-trip-date">' + trips.length + ' 条行程</span>' +
      '</span></a>';
  }

  function popupHtml(spot) {
    var mode = modeOf(spot.mode);
    var photos = spot.photos || [];
    var img = photos.length ? '<img class="lstm-pop-img" src="' + esc(photos[0].thumb_url || photos[0].url) + '" alt="">' : '';
    return '<div class="lstm-pop">' + img +
      '<strong>' + esc(spot.name) + '</strong>' +
      '<div class="lstm-pop-meta">' + esc(fmtDateCn(spot.visited_on)) + (spot.visited_on ? ' · ' : '') + esc(mode.label) + '</div>' +
      (spot.note ? '<div class="lstm-pop-note">' + esc(spot.note) + '</div>' : '') +
      '<a class="lstm-pop-link" href="' + esc(fullPath('/travel/spot/' + spot.id)) + '" data-nav="/travel/spot/' + spot.id + '">查看点位 →</a>' +
      '</div>';
  }

  function arrowIconId(color) {
    return 'lstm-arrow-' + String(color || '#64748b').replace(/[^0-9a-zA-Z]/g, '');
  }

  function ensureArrowIcon(map, color) {
    var id = arrowIconId(color);
    try {
      if (map.hasImage && map.hasImage(id)) return id;
    } catch (e) {}
    try {
      var size = 48;
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var ctx = canvas.getContext('2d');
      if (!ctx) return id;
      ctx.clearRect(0, 0, size, size);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.fillStyle = color || '#64748b';
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(40, 24);
      ctx.lineTo(8, 40);
      ctx.lineTo(15, 24);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      map.addImage(id, ctx.getImageData(0, 0, size, size), { pixelRatio: 2 });
    } catch (e) {}
    return id;
  }

  function drawTrips(map, trips, opts) {
    opts = opts || {};
    var lineFeatures = [];
    var pointFeatures = [];
    var bounds = [];
    var spotIndex = {};
    var lineSeq = 1;
    (trips || []).forEach(function (trip) {
      var prev = null;
      var prevId = 0;
      (trip.spots || []).forEach(function (spot, idx) {
        var coord = [Number(spot.lng), Number(spot.lat)];
        bounds.push([Number(spot.lat), Number(spot.lng)]);
        var mode = modeOf(spot.mode);
        if (prev) {
          lineFeatures.push({
            type: 'Feature',
            id: lineSeq++,
            properties: { color: mode.color, arrow: ensureArrowIcon(map, mode.color), trip_id: trip.id, from: prevId, to: spot.id },
            geometry: { type: 'LineString', coordinates: [prev, coord] }
          });
        }
        pointFeatures.push({
          type: 'Feature',
          id: spot.id,
          properties: { id: spot.id, name: spot.name || '', color: mode.color, num: String(idx + 1), trip_id: trip.id },
          geometry: { type: 'Point', coordinates: coord }
        });
        spotIndex[spot.id] = spot;
        prev = coord;
        prevId = spot.id;
      });
    });
    if (!map.getSource('lstm-lines')) {
      map.addSource('lstm-lines', { type: 'geojson', data: { type: 'FeatureCollection', features: lineFeatures } });
      map.addLayer({
        id: 'lstm-lines-edge',
        type: 'line',
        source: 'lstm-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.85 }
      });
      map.addLayer({
        id: 'lstm-lines-outline-shadow',
        type: 'line',
        source: 'lstm-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#0d1b2a',
          'line-width': ['case', ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'selected'], false]], 22, 0],
          'line-blur': 3,
          'line-opacity': 0.55
        }
      });
      map.addLayer({
        id: 'lstm-lines-outline',
        type: 'line',
        source: 'lstm-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['case', ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'selected'], false]], 16, 0],
          'line-opacity': 1
        }
      });
      map.addLayer({
        id: 'lstm-lines',
        type: 'line',
        source: 'lstm-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 1 }
      });
      map.addLayer({
        id: 'lstm-lines-hit',
        type: 'line',
        source: 'lstm-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': 'rgba(0,0,0,0)', 'line-width': 22, 'line-opacity': 0 }
      });
      map.addLayer({
        id: 'lstm-arrows',
        type: 'symbol',
        source: 'lstm-lines',
        minzoom: 2,
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 150,
          'icon-ignore-placement': true,
          'icon-allow-overlap': true,
          'icon-image': ['get', 'arrow'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.34, 5, 0.5, 8, 0.72, 12, 0.9, 20, 1.5]
        }
      });
    }
    if (!map.getSource('lstm-points')) {
      map.addSource('lstm-points', { type: 'geojson', data: { type: 'FeatureCollection', features: pointFeatures } });
      map.addLayer({
        id: 'lstm-points',
        type: 'circle',
        source: 'lstm-points',
        paint: {
          'circle-radius': ['case', ['boolean', ['feature-state', 'hover'], false], 8, 5.5],
          'circle-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#ffffff', ['get', 'color']],
          'circle-stroke-color': ['case', ['boolean', ['feature-state', 'hover'], false], ['get', 'color'], '#ffffff'],
          'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.5, 1.5]
        }
      });
      map.addLayer({
        id: 'lstm-labels',
        type: 'symbol',
        source: 'lstm-points',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 13,
          'text-offset': [0.9, 0],
          'text-anchor': 'left',
          'text-allow-overlap': true,
          'text-ignore-placement': true
        },
        paint: {
          'text-color': '#333333',
          'text-halo-color': '#ffffff',
          'text-halo-width': 2,
          'text-halo-blur': 2,
          'text-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0]
        }
      });
      if (opts.order) {
        map.addLayer({
          id: 'lstm-nums',
          type: 'symbol',
          source: 'lstm-points',
          layout: {
            'text-field': ['get', 'num'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 10,
            'text-allow-overlap': true
          },
          paint: { 'text-color': '#ffffff' }
        });
      }
    }
    map.__lstmSpots = spotIndex;
    map.__lstmLines = lineFeatures;
    map.__lstmTrips = trips || [];
    return bounds;
  }

  function fallbackStyle() {
    return {
      version: 8,
      projection: { type: 'globe' },
      sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 2, 0] },
      sources: {
        esri: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Tiles &copy; Esri'
        },
        esriRef: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16
        }
      },
      layers: [
        { id: 'fallback-bg', type: 'background', paint: { 'background-color': '#aadaff' } },
        { id: 'fallback-base', type: 'raster', source: 'esri' },
        { id: 'fallback-ref', type: 'raster', source: 'esriRef' }
      ]
    };
  }

  var BATHY_LEVELS = [
    [200, '#96cef2'], [1000, '#82c3ed'], [2000, '#6eb8e8'], [3000, '#5aace2'], [4000, '#48a0db'],
    [5000, '#3894d3'], [6000, '#2d87c8'], [7000, '#247abd'], [8000, '#1d6db1'], [9000, '#1861a5'], [10000, '#145699']
  ];

  function graticuleData() {
    var lats = [[0, '赤道'], [23.4364, '北回归线'], [-23.4364, '南回归线'], [66.5636, '北极圈'], [-66.5636, '南极圈']];
    return {
      type: 'FeatureCollection',
      features: lats.map(function (it) {
        return {
          type: 'Feature',
          properties: { name: it[1] },
          geometry: { type: 'LineString', coordinates: [[-180, it[0]], [180, it[0]]] }
        };
      })
    };
  }

  function addMapExtras(map, env) {
    try {
      if (!map || !map.getLayer || !map.getLayer('water')) return;
      var style = map.getStyle();
      if (style && style.metadata && style.metadata.lstmExtras === false) return;
      if (!map.getSource('lstm-landcover')) {
        map.addSource('lstm-landcover', { type: 'image', url: env.asset + 'vendor/landcover.jpg', coordinates: [[-180, 85.0511], [180, 85.0511], [180, -85.0511], [-180, -85.0511]] });
      }
      if (!map.getLayer('lstm-landcover')) {
        var lcBefore = map.getLayer('park') ? 'park' : (map.getLayer('water') ? 'water' : null);
        var lcLayer = {
          id: 'lstm-landcover',
          type: 'raster',
          source: 'lstm-landcover',
          paint: {
            'raster-opacity': ['interpolate', ['linear'], ['zoom'], 0, 1, 4.8, 1, 6.8, 0],
            'raster-fade-duration': 0,
            'raster-resampling': 'linear'
          }
        };
        try {
          if (lcBefore) map.addLayer(lcLayer, lcBefore);
          else map.addLayer(lcLayer);
        } catch (e) {}
      }
      if (!map.getSource('lstm-bathymetry')) {
        map.addSource('lstm-bathymetry', { type: 'geojson', data: env.asset + 'vendor/bathymetry.json' });
      }
      var afterWater = false;
      var beforeWaterNext = null;
      var layers = style.layers || [];
      for (var i = 0; i < layers.length; i++) {
        if (afterWater) { beforeWaterNext = layers[i].id; break; }
        if (layers[i].id === 'water') afterWater = true;
      }
      BATHY_LEVELS.forEach(function (b) {
        var id = 'lstm-bathy-' + b[0];
        if (map.getLayer(id)) return;
        var layer = {
          id: id,
          type: 'fill',
          source: 'lstm-bathymetry',
          filter: ['==', ['get', 'depth'], b[0]],
          paint: { 'fill-color': b[1], 'fill-opacity': 0.05 }
        };
        try {
          if (beforeWaterNext) map.addLayer(layer, beforeWaterNext);
          else map.addLayer(layer);
        } catch (e) {}
      });
      if (!map.getSource('lstm-graticules')) {
        map.addSource('lstm-graticules', { type: 'geojson', data: graticuleData() });
      }
      var beforeGrat = map.getLayer('boundary_2') ? 'boundary_2' : null;
      if (!map.getLayer('lstm-graticules-line')) {
        var gl = { id: 'lstm-graticules-line', type: 'line', source: 'lstm-graticules', paint: { 'line-color': '#a5ccee', 'line-dasharray': [4, 4] } };
        try { if (beforeGrat) map.addLayer(gl, beforeGrat); else map.addLayer(gl); } catch (e) {}
      }
      if (!map.getLayer('lstm-graticules-label')) {
        var glb = {
          id: 'lstm-graticules-label',
          type: 'symbol',
          source: 'lstm-graticules',
          layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10 },
          paint: { 'text-color': '#5f8bad', 'text-halo-color': 'rgba(255,255,255,0.9)', 'text-halo-width': 1 }
        };
        try { if (beforeGrat) map.addLayer(glb, beforeGrat); else map.addLayer(glb); } catch (e) {}
      }
    } catch (e) {}
  }

  function setupGlobeGlow(map, el) {
    if (!map || !el) return;
    var glow = el.querySelector('.lstm-globe-glow');
    if (!glow) {
      glow = document.createElement('div');
      glow.className = 'lstm-globe-glow';
      el.insertBefore(glow, el.firstChild);
    }
    var pending = false;
    function update() {
      pending = false;
      try {
        var proj = map.getProjection ? map.getProjection() : null;
        var isGlobe = proj && proj.type === 'globe';
        var zoom = map.getZoom();
        var globeOn = !!(isGlobe && zoom <= 3.4);
        try { el.classList.toggle('is-globe-view', globeOn); } catch (e) {}
        if (!globeOn) { glow.style.display = 'none'; return; }
        var center = map.getCenter();
        var cp = map.project(center);
        var lp = map.project([center.lng + 90, 0]);
        var r = Math.sqrt(Math.pow(lp.x - cp.x, 2) + Math.pow(lp.y - cp.y, 2));
        if (!isFinite(r) || r < 40) { try { el.classList.remove('is-globe-view'); } catch (e) {} glow.style.display = 'none'; return; }
        var opacity = zoom <= 2.2 ? 1 : Math.max(0, Math.min(1, (3.4 - zoom) / 1.2));
        var size = r * 2.5;
        glow.style.display = 'block';
        glow.style.width = Math.round(size) + 'px';
        glow.style.height = Math.round(size) + 'px';
        glow.style.left = Math.round(cp.x - size / 2) + 'px';
        glow.style.top = Math.round(cp.y - size / 2) + 'px';
        glow.style.opacity = String(Math.round(opacity * 100) / 100);
      } catch (e) {}
    }
    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(update);
    }
    map.on('move', schedule);
    map.on('zoom', schedule);
    map.on('resize', schedule);
    map.on('rotate', schedule);
    map.on('pitch', schedule);
    map.on('style.load', schedule);
    map.__lstmGlowUpdate = schedule;
    schedule();
  }

  function createMap(el, env, onFallback) {
    var styleDef = mapStyleById(env.lstmStyleId) || mapStyleById('satellite');
    var map = new maplibregl.Map({
      container: el,
      style: env.asset + styleDef.file,
      center: [10, 25],
      zoom: 1.8,
      attributionControl: true
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    var switched = false;
    var srcErrors = 0;
    var refShown = false;
    function showRefLayer() {
      if (refShown) return;
      try {
        if (!map.getLayer || !map.getLayer('esri-ref-layer')) return;
        refShown = true;
        map.setLayoutProperty('esri-ref-layer', 'visibility', 'visible');
      } catch (e) {}
    }
    function armRefLayer() {
      refShown = false;
      try {
        if (!map.getLayer || !map.getLayer('esri-ref-layer')) return;
        map.setLayoutProperty('esri-ref-layer', 'visibility', 'none');
        map.once('idle', showRefLayer);
      } catch (e) {}
      setTimeout(showRefLayer, 2600);
    }
    function switchFallback() {
      if (switched) return;
      switched = true;
      try { map.setStyle(fallbackStyle()); } catch (e) { return; }
      if (onFallback) {
        map.once('style.load', function () { try { onFallback(); } catch (e) {} });
      }
    }
    map.on('style.load', function () {
      try { map.setProjection({ type: 'globe' }); } catch (e) {}
      try { addMapExtras(map, env); } catch (e) {}
      try { armRefLayer(); } catch (e) {}
      try { map.resize(); } catch (e) {}
      if (map.__lstmGlowUpdate) { try { map.__lstmGlowUpdate(); } catch (e) {} }
    });
    var extrasTimer = setInterval(function () {
      try {
        if (map.getLayer && map.getLayer('water') && !map.getLayer('lstm-bathy-200')) {
          addMapExtras(map, env);
        }
        if (map.getLayer && map.getLayer('lstm-bathy-200')) {
          clearInterval(extrasTimer);
        }
      } catch (e) {}
    }, 300);
    setTimeout(function () { try { clearInterval(extrasTimer); } catch (e) {} }, 20000);
    var tilesOk = !(styleDef && styleDef.id === 'satellite');
    var baseSrc = 'esri-imagery';
    map.on('sourcedata', function (e) {
      if (e && e.sourceId === baseSrc && e.tile) tilesOk = true;
    });
    map.on('error', function (e) {
      if (switched) return;
      if (e && e.sourceId === baseSrc) {
        srcErrors++;
        if (!tilesOk && srcErrors >= 3) switchFallback();
      }
    });
    setTimeout(function () {
      if (switched) return;
      if (!tilesOk) switchFallback();
    }, 20000);
    if (window.ResizeObserver) {
      try {
        var ro = new ResizeObserver(function () { try { map.resize(); } catch (e) {} });
        ro.observe(el);
        map.__lstmRo = ro;
      } catch (e) {}
    }
    return map;
  }

  function fitBoundsWithChrome(env, map, bounds, kind, maxZoom) {
    if (!map || !bounds || !bounds.length) return;
    var lats = [];
    var lngs = [];
    bounds.forEach(function (b) {
      lats.push(Number(b[0]));
      lngs.push(Number(b[1]));
    });
    var sw = [Math.min.apply(null, lngs), Math.min.apply(null, lats)];
    var ne = [Math.max.apply(null, lngs), Math.max.apply(null, lats)];
    var pad;
    var narrow = env.mobile || isNarrow();
    if (narrow) {
      var bottom = Math.round((window.innerHeight || 800) * 0.4) + 28;
      pad = { top: 88, bottom: bottom, left: 20, right: 20 };
    } else if (kind === 'manage') {
      pad = { top: 70, bottom: 70, left: 330, right: 430 };
    } else if (kind === 'spot') {
      pad = { top: 100, bottom: 80, left: 80, right: 80 };
    } else if (kind === 'user' || kind === 'group') {
      pad = { top: 110, bottom: 60, left: 60, right: 60 };
    } else {
      pad = { top: 130, bottom: 60, left: 60, right: 60 };
    }
    try {
      map.fitBounds([sw, ne], { padding: pad, maxZoom: maxZoom || 8, duration: 800 });
    } catch (e) {}
  }

  function photoRowHtml(spot) {
    var photos = spot.photos || [];
    if (!photos.length) return '';
    var shown = photos.slice(0, 2);
    var rest = photos.length - shown.length;
    var all = photos.map(function (p) { return { url: p.url, caption: p.caption || '' }; });
    return '<div class="lstm-photo-row" data-photos="' + esc(JSON.stringify(all)) + '">' + shown.map(function (p, i) {
      var more = (i === shown.length - 1 && rest > 0) ? '<span class="lstm-photo-more">+' + rest + '</span>' : '';
      return '<button type="button" class="lstm-photo-thumb" data-action="view-photo" data-url="' + esc(p.url) + '" data-caption="' + esc(p.caption || '') + '">' +
        '<img src="' + esc(p.thumb_url || p.url) + '" alt="" loading="lazy">' + more + '</button>';
    }).join('') + '</div>';
  }

  function photoEditRowHtml(spot) {
    var photos = spot.photos || [];
    if (!photos.length) return '';
    return '<div class="lstm-photo-edit-row">' + photos.map(function (p) {
      return '<div class="lstm-photo-edit">' +
        '<button type="button" class="lstm-photo-thumb lstm-photo-thumb-sm" data-action="view-photo" data-url="' + esc(p.url) + '" data-caption="' + esc(p.caption || '') + '"><img src="' + esc(p.thumb_url || p.url) + '" alt="" loading="lazy"></button>' +
        '<button type="button" class="lstm-photo-del" data-action="delete-photo" data-id="' + p.id + '" title="删除照片">×</button>' +
        '<button type="button" class="lstm-photo-cap" data-action="edit-caption" data-id="' + p.id + '" data-caption="' + esc(p.caption || '') + '">' + (p.caption ? esc(p.caption) : '＋说明') + '</button>' +
        '</div>';
    }).join('') + '</div>';
  }

  function commentsHtml(spot, open, opts) {
    var comments = spot.comments || [];
    var list = comments.map(function (c) {
      var canDel = opts.isLogin && (opts.myId === c.user_id || opts.myId === opts.ownerId || !!opts.canModerate);
      var canReport = opts.isLogin && opts.myId !== c.user_id;
      var avatar = '<img class="lstm-comment-avatar" src="' + esc(c.avatar_url) + '" alt="">';
      var name = '<strong>' + esc(c.nickname || '用户') + '</strong>';
      if (c.profile_path) {
        avatar = profileAnchor(c.profile_path, avatar, 'lstm-comment-avatar-link');
        name = profileAnchor(c.profile_path, name, 'lstm-comment-name-link');
      }
      return '<div class="lstm-comment" data-comment-id="' + c.id + '">' +
        avatar +
        '<div class="lstm-comment-main">' +
        '<div class="lstm-comment-head">' + name + '<span>' + esc(fmtTime(c.created_at)) + '</span>' +
        ((canDel || canReport) ? '<span class="lstm-comment-actions">' +
          (canDel ? '<button type="button" class="lstm-comment-del" data-action="delete-comment" data-id="' + c.id + '">删除</button>' : '') +
          (canReport ? '<button type="button" class="lstm-comment-del lstm-comment-report" data-action="report-comment" data-id="' + c.id + '">举报</button>' : '') +
          '</span>' : '') +
        '</div><div class="lstm-comment-body">' + esc(c.body) + '</div></div></div>';
    }).join('');
    var form = opts.isLogin
      ? '<div class="lstm-comment-form"><input type="text" data-comment-input maxlength="500" placeholder="写评论…"><button type="button" class="lstm-btn lstm-btn-primary lstm-btn-sm" data-action="send-comment" data-id="' + spot.id + '">发送</button></div>'
      : '<button type="button" class="lstm-link-btn" data-action="login">登录后评论</button>';
    return '<div class="lstm-comments' + (open ? ' is-open' : '') + '" data-comments="' + spot.id + '">' +
      (list || '<div class="lstm-comments-empty">还没有评论</div>') + form + '</div>';
  }

  function spotTimelineHtml(spot, distKm, opts) {
    var mode = modeOf(spot.mode);
    var comments = spot.comments || [];
    var open = !!(opts.openComments && opts.openComments[spot.id]);
    return '<div class="lstm-spot-item" data-spot-card="' + spot.id + '">' +
      '<div class="lstm-tl-rail" style="--tl-color:' + mode.color + ';--tl-soft:' + mode.color + '33"><span class="lstm-tl-dot" style="background:' + mode.color + '"></span></div>' +
      '<div class="lstm-tl-body">' +
      '<a class="lstm-spot-link" href="' + esc(fullPath('/travel/spot/' + spot.id)) + '" data-nav="/travel/spot/' + spot.id + '">' +
      '<div class="lstm-spot-row">' +
      '<span class="lstm-spot-name">' + esc(spot.name) + '</span>' +
      '<span class="lstm-spot-date">' + esc(fmtDateCn(spot.visited_on)) + '</span>' +
      '</div>' +
      '<div class="lstm-spot-badges">' +
      (distKm > 0 ? '<span class="lstm-dist">' + fmtKm(distKm) + '</span>' : '') +
      '<span class="lstm-mode-badge"><i class="lstm-dot" style="background:' + mode.color + '"></i>' + esc(mode.label) + '</span>' +
      '</div>' +
      (spot.note ? '<div class="lstm-spot-note">' + esc(spot.note) + '</div>' : '') +
      photoRowHtml(spot) +
      '</a>' +
      linksHtml(spot, false) +
      '<button type="button" class="lstm-comment-toggle" data-action="toggle-comments" data-id="' + spot.id + '">评论 ' + comments.length + '</button>' +
      commentsHtml(spot, open, opts) +
      '</div></div>';
  }

  function countryGroupedSpotsHtml(spots, dist, opts) {
    var groups = [];
    var seen = {};
    spots.forEach(function (spot) {
      var key = spot.country_code ? (spot.country_code + '|' + (spot.country || '')) : '';
      if (!seen[key]) {
        seen[key] = { country: spot.country || '', code: spot.country_code || '', list: [] };
        groups.push(seen[key]);
      }
      seen[key].list.push(spot);
    });
    return groups.map(function (g) {
      var head = '';
      if (g.country) {
        head = '<div class="lstm-country-head">' + (flagEmoji(g.code) ? '<span class="lstm-flag">' + flagEmoji(g.code) + '</span>' : '') + '<span>' + esc(g.country) + '</span></div>';
      }
      return head + g.list.map(function (spot) {
        return spotTimelineHtml(spot, dist[spot.id] || 0, opts);
      }).join('');
    }).join('');
  }

  function spotsEditableHtml(spots) {
    if (!spots || !spots.length) {
      return '<div class="lstm-empty-inline">还没有点位。在地图上点一下，或者搜索地点开始添加。</div>';
    }
    return spots.map(function (spot, idx) {
      var mode = modeOf(spot.mode);
      return '<div class="lstm-edit-spot" data-spot-card="' + spot.id + '">' +
        '<div class="lstm-edit-spot-head">' +
        '<div class="lstm-edit-spot-title"><span class="lstm-spot-index" style="background:' + mode.color + '">' + (idx + 1) + '</span><strong>' + esc(spot.name) + '</strong></div>' +
        '<div class="lstm-edit-spot-btns">' +
        '<button type="button" class="lstm-btn lstm-btn-sm" data-action="edit-spot" data-id="' + spot.id + '">编辑</button>' +
        '<label class="lstm-btn lstm-btn-sm lstm-upload-btn">传照片<input type="file" accept="image/*" multiple data-action="upload-photo" data-spot-id="' + spot.id + '"></label>' +
        '<button type="button" class="lstm-btn lstm-btn-sm lstm-btn-danger" data-action="delete-spot" data-id="' + spot.id + '">删除</button>' +
        '</div></div>' +
        '<div class="lstm-spot-badges"><span class="lstm-spot-date">' + esc(fmtDateCn(spot.visited_on) || '未填日期') + '</span>' +
        '<span class="lstm-mode-badge"><i class="lstm-dot" style="background:' + mode.color + '"></i>' + esc(mode.label) + '</span></div>' +
        (spot.note ? '<div class="lstm-spot-note">' + esc(spot.note) + '</div>' : '') +
        photoEditRowHtml(spot) +
        linksHtml(spot, true) +
        '<div class="lstm-link-form">' +
        '<select data-link-kind><option value="article">文章</option><option value="video">视频</option><option value="link">链接</option></select>' +
        '<input type="text" data-link-title maxlength="100" placeholder="标题">' +
        '<input type="text" data-link-url maxlength="500" placeholder="https://...">' +
        '<button type="button" class="lstm-btn lstm-btn-sm" data-action="add-link" data-spot-id="' + spot.id + '">添加</button>' +
        '</div>' +
        '</div>';
    }).join('');
  }

  function errorHtml(msg) {
    return '<div class="lstm-error">' + esc(msg || '加载失败') + '</div>';
  }

  function brandHtml() {
    return '<a class="lstm-brand" href="' + esc(fullPath('/')) + '" data-nav="/">旅行地图 · LightSNS</a>';
  }

  function legendFloatHtml(modes, right) {
    if (!modes || !modes.length) return '';
    return '<div class="lstm-legend-float lstm-card' + (right ? ' is-right' : '') + '"><span class="lstm-legend-title">图例</span>' + modes.map(function (name) {
      var m = modeOf(name);
      return '<span class="lstm-legend-item"><i class="lstm-dot" style="background:' + m.color + '"></i>' + esc(m.label) + '</span>';
    }).join('') + '</div>';
  }

  function goBack(env, fallback) {
    var path = fallback || '/travel';
    if (!env.mobile && window.history && window.history.state && window.history.state.lstm) {
      window.history.back();
      return;
    }
    navigate(env, path);
  }

  function profileAnchor(profilePath, inner, cls) {
    if (!profilePath) return inner;
    return '<a class="' + (cls || 'lstm-author') + '" href="' + esc(fullPath(profilePath)) + '" data-nav="' + esc(profilePath) + '">' + inner + '</a>';
  }

  function getPwToken(uid) {
    try { return window.localStorage.getItem('lstm_pw_' + uid) || ''; } catch (e) { return ''; }
  }

  function setPwToken(uid, token) {
    try {
      if (token) window.localStorage.setItem('lstm_pw_' + uid, token);
      else window.localStorage.removeItem('lstm_pw_' + uid);
    } catch (e) {}
  }

  function attachIcon(kind) {
    if (kind === 'video') return '▶';
    if (kind === 'article') return '📄';
    return '🔗';
  }

  function linksHtml(spot, editable) {
    var links = spot.links || [];
    if (!links.length && !editable) return '';
    var rows = links.map(function (l) {
      return '<span class="lstm-attach-item">' +
        '<a class="lstm-attach" href="' + esc(l.url) + '" target="_blank" rel="noopener">' +
        '<span class="lstm-attach-icon">' + attachIcon(l.kind) + '</span>' + esc(l.title) + '</a>' +
        (editable ? '<button type="button" class="lstm-attach-del" data-action="delete-link" data-id="' + l.id + '" title="删除">×</button>' : '') +
        '</span>';
    }).join('');
    return '<div class="lstm-attach-row">' + rows + '</div>';
  }

  function photoGalleryHtml(spot) {
    var photos = spot.photos || [];
    if (!photos.length) return '';
    return '<div class="lstm-photo-row">' + photos.map(function (p) {
      return '<button type="button" class="lstm-photo-thumb" data-action="view-photo" data-url="' + esc(p.url) + '" data-caption="' + esc(p.caption || '') + '"><img src="' + esc(p.thumb_url || p.url) + '" alt="" loading="lazy"></button>';
    }).join('') + '</div>';
  }

  function renderGate(env, root, launcher, uid, onUnlocked) {
    root.classList.remove('lstm-full');
    root.classList.add('lstm-doc');
    launcher.overlays.innerHTML = '';
    launcher.doc.innerHTML = '<div class="lstm-gate-wrap"><div class="lstm-card lstm-gate">' +
      '<div class="lstm-gate-lock">🔒</div>' +
      '<h1>这张旅行地图需要访问密码</h1>' +
      '<p>请输入主人设置的访问密码</p>' +
      '<div class="lstm-gate-form"><input type="password" data-gate-input placeholder="访问密码" maxlength="60">' +
      '<button type="button" class="lstm-btn lstm-btn-primary" data-action="gate-unlock">进入</button></div>' +
      '<div class="lstm-gate-msg" data-gate-msg></div>' +
      '</div></div>';
    function submit() {
      var inp = root.querySelector('[data-gate-input]');
      var msg = root.querySelector('[data-gate-msg]');
      var pw = inp ? String(inp.value || '') : '';
      if (!pw) { if (msg) msg.textContent = '请输入访问密码'; return; }
      api(env, 'unlock', { uid: String(uid), password: pw }).then(function (res) {
        setPwToken(uid, res.token || '');
        onUnlocked();
      }).catch(function (err) {
        if (msg) msg.textContent = err.message;
      });
    }
    launcher.setHandler({
      click: function (e, el) {
        if (el && el.getAttribute('data-action') === 'gate-unlock') submit();
      },
      keydown: function (e, el) {
        if (e.key === 'Enter' && el && el.matches && el.matches('[data-gate-input]')) {
          e.preventDefault();
          submit();
        }
      }
    });
    var inp = root.querySelector('[data-gate-input]');
    if (inp) inp.focus();
  }

  function isNarrow() {
    return typeof window !== 'undefined' && window.innerWidth <= 900;
  }

  function tripCover(trip) {
    var spots = trip.spots || [];
    for (var i = 0; i < spots.length; i++) {
      var ph = (spots[i].photos || [])[0];
      if (ph) return ph.thumb_url || ph.url;
    }
    return '';
  }

  function tripShortRange(start, end) {
    var a = String(start || '');
    var b = String(end || '');
    if (!a && !b) return '';
    var shortA = a.replace(/^\d{4}-/, '').replace('-', '/');
    var shortB = b.replace(/^\d{4}-/, '').replace('-', '/');
    if (a && b && a.slice(0, 4) === b.slice(0, 4)) {
      return a.slice(0, 4) + '年' + shortA + (shortA === shortB ? '' : '–' + shortB);
    }
    return (a || '') + (b ? ' – ' + b : '');
  }

  function plazaCardHtml(trip) {
    var u = trip.user || {};
    var spots = trip.spots || [];
    var stats = tripStats(trip);
    var cover = tripCover(trip);
    var tripLink = '/travel/trip/' + trip.id;
    var userLink = '/travel/u/' + (u.user_id || trip.user_id || 0);
    var countries = [];
    var seen = {};
    spots.forEach(function (s) {
      var key = s.country_code || s.country || '';
      if (!key || seen[key]) return;
      seen[key] = true;
      countries.push((flagEmoji(s.country_code) + ' ' + (s.country || '')).trim());
    });
    var modes = tripModes(trip);
    var meta = [];
    var range = tripShortRange(trip.start_date, trip.end_date);
    if (range) meta.push(esc(range));
    if (stats.days > 0) meta.push(stats.days + ' 天');
    meta.push(spots.length + ' 个点位');
    if (stats.km > 0) meta.push(esc(fmtKm(stats.km)));
    var spotChips = spots.slice(0, 6).map(function (s) {
      var m = modeOf(s.mode);
      return '<span class="lstm-plaza-spot"><i class="lstm-dot" style="background:' + m.color + '"></i>' + esc(s.name) + '</span>';
    }).join('');
    if (spots.length > 6) spotChips += '<span class="lstm-plaza-spot is-more">+' + (spots.length - 6) + '</span>';
    return '<article class="lstm-plaza-card">' +
      '<a class="lstm-plaza-cover" href="' + esc(fullPath(tripLink)) + '" data-nav="' + tripLink + '">' +
      (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy">' : '<span class="lstm-plaza-cover-empty">🧭</span>') +
      (countries.length ? '<span class="lstm-plaza-country">' + esc(countries.slice(0, 3).join(' ')) + (countries.length > 3 ? ' +' + (countries.length - 3) : '') + '</span>' : '') +
      '</a>' +
      '<div class="lstm-plaza-body">' +
      '<a class="lstm-plaza-author" href="' + esc(fullPath(userLink)) + '" data-nav="' + userLink + '">' +
      '<img src="' + esc(u.avatar_url || '') + '" alt=""><span>' + esc(u.nickname || '旅行者') + '</span></a>' +
      '<a class="lstm-plaza-title" href="' + esc(fullPath(tripLink)) + '" data-nav="' + tripLink + '">' + esc(trip.title) + '</a>' +
      '<div class="lstm-plaza-meta">' + meta.join('<span class="lstm-plaza-sep">·</span>') + '</div>' +
      (modes.length ? '<div class="lstm-plaza-modes">' + modes.map(function (name) { var m = modeOf(name); return '<span class="lstm-plaza-mode"><i class="lstm-dot" style="background:' + m.color + '"></i>' + esc(m.label) + '</span>'; }).join('') + '</div>' : '') +
      (trip.summary ? '<p class="lstm-plaza-sum">' + esc(trip.summary) + '</p>' : '') +
      (spotChips ? '<div class="lstm-plaza-spots">' + spotChips + '</div>' : '') +
      '<a class="lstm-plaza-more" href="' + esc(fullPath(tripLink)) + '" data-nav="' + tripLink + '">查看行程 →</a>' +
      '</div></article>';
  }

  function plazaRowHtml(trip) {
    var u = trip.user || {};
    var stats = tripStats(trip);
    var spots = trip.spots || [];
    var flag = '';
    for (var i = 0; i < spots.length; i++) {
      if (spots[i].country_code) { flag = flagEmoji(spots[i].country_code); break; }
    }
    var modes = tripModes(trip);
    var chips = spots.slice(0, 4).map(function (s) {
      var m = modeOf(s.mode);
      return '<span class="lstm-plaza-spot"><i class="lstm-dot" style="background:' + m.color + '"></i>' + esc(s.name) + '</span>';
    }).join('');
    if (spots.length > 4) chips += '<span class="lstm-plaza-spot is-more">+' + (spots.length - 4) + '</span>';
    return '<a class="lstm-trip-item lstm-plaza-row" href="' + esc(fullPath('/travel/trip/' + trip.id)) + '" data-nav="/travel/trip/' + trip.id + '" data-trip-id="' + trip.id + '">' +
      tripThumbHtml(trip) +
      '<span class="lstm-trip-body">' +
      '<span class="lstm-trip-name">' + esc(trip.title) + '</span>' +
      '<span class="lstm-trip-date">' + esc(u.nickname || '旅行者') + ' · ' + esc(dateRangeText(trip)) + (flag ? ' <span class="lstm-flag">' + flag + '</span>' : '') + '</span>' +
      '<span class="lstm-trip-meta">' + spots.length + ' 个点位' + (stats && stats.km > 0 ? ' · ' + fmtKm(stats.km) : '') + (modes.length ? ' · ' + modes.map(function (name) { return esc(modeOf(name).label); }).join('/') : '') + '</span>' +
      (chips ? '<span class="lstm-plaza-row-spots">' + chips + '</span>' : '') +
      '</span></a>';
  }

  function renderHome(env, root, launcher) {
    return api(env, 'directory', {}).then(function (data) {
      var feed = data.feed || [];
      var users = data.users || [];
      var allModes = [];
      feed.forEach(function (t) {
        tripModes(t).forEach(function (m) { if (allModes.indexOf(m) < 0) allModes.push(m); });
      });
      var actions = '';
      if (data.is_login) {
        actions += '<a class="lstm-sort" href="' + esc(fullPath('/travel/u/' + data.my_user_id)) + '" data-nav="/travel/u/' + data.my_user_id + '">我的地图</a>';
        actions += '<a class="lstm-sort" href="' + esc(fullPath('/travel/manage')) + '" data-nav="/travel/manage">管理</a>';
      } else {
        actions += '<button type="button" class="lstm-sort" data-action="login">登录</button>';
      }
      var rows = feed.map(plazaRowHtml).join('');
      var usersHtml = '';
      if (users.length) {
        usersHtml = '<div class="lstm-plaza-users-head">旅行者地图</div>' + users.map(function (u) {
          var link = '/travel/u/' + u.user_id;
          return '<a class="lstm-trip-item lstm-plaza-user" href="' + esc(fullPath(link)) + '" data-nav="' + link + '">' +
            '<span class="lstm-trip-thumb lstm-plaza-user-thumb"><img class="lstm-avatar" src="' + esc(u.avatar_url) + '" alt=""></span>' +
            '<span class="lstm-trip-body"><span class="lstm-trip-name">' + esc(u.nickname) + '</span>' +
            '<span class="lstm-trip-meta">' + u.trip_count + ' 条行程 · ' + u.spot_count + ' 个点位</span></span>' +
            '<span class="lstm-arrow">→</span></a>';
        }).join('');
      }
      var html = '<div class="lstm-card lstm-head-card lstm-plaza-head-card">' +
        '<span class="lstm-head-back is-hidden">‹</span>' +
        '<span class="lstm-head-avatar lstm-plaza-logo">🧭</span>' +
        '<span class="lstm-head-text"><span class="lstm-head-title">旅行广场</span>' +
        '<span class="lstm-head-sub">看看大家最近走过的路线与照片</span></span></div>' +
        legendFloatHtml(allModes) +
        '<aside class="lstm-card lstm-sidebar">' +
        '<div class="lstm-sidebar-head"><span class="lstm-caps">最新行程 ' + feed.length + '</span>' +
        '<span class="lstm-sidebar-actions">' + actions + '</span></div>' +
        '<div class="lstm-sidebar-list">' +
        (rows || '<div class="lstm-sidebar-empty">还没有人发布行程。</div>') +
        usersHtml +
        '</div></aside>' +
        brandHtml();
      launcher.overlays.innerHTML = html;
      launcher.setTitle('旅行广场 - ' + launcher.siteName());

      var map = launcher.getMap();
      var tripsWithSpots = feed.filter(function (t) { return (t.spots || []).length > 0; });
      var allBounds = [];
      tripsWithSpots.forEach(function (t) {
        t.spots.forEach(function (s) { allBounds.push([Number(s.lat), Number(s.lng)]); });
      });
      if (map && tripsWithSpots.length) {
        launcher.whenMap(function () {
          launcher.clearMap();
          drawTrips(map, tripsWithSpots, {});
          if (allBounds.length) fitBoundsWithChrome(env, map, allBounds, 'home', 6);
        });
      }
      if (map && !isNarrow()) {
        Array.prototype.forEach.call(launcher.overlays.querySelectorAll('.lstm-plaza-row'), function (row) {
          var tid = parseInt(row.getAttribute('data-trip-id'), 10);
          var trip = null;
          feed.forEach(function (t) { if (t.id === tid) trip = t; });
          if (!trip || !(trip.spots || []).length) return;
          row.addEventListener('mouseenter', function () {
            var b = trip.spots.map(function (s) { return [Number(s.lat), Number(s.lng)]; });
            fitBoundsWithChrome(env, map, b, 'trip', 7);
          });
          row.addEventListener('mouseleave', function () {
            if (allBounds.length) fitBoundsWithChrome(env, map, allBounds, 'home', 6);
          });
        });
      }
    });
  }

  function renderUserMap(env, root, uid, launcher, opts) {
    opts = opts || {};
    var about = !!opts.about;
    return api(env, 'user_map', { uid: String(uid), pw: getPwToken(uid) }).then(function (data) {
      if (data.locked) {
        renderGate(env, root, launcher, uid, function () { launcher.reload(); });
        return;
      }
      var trips = data.trips || [];
      var groups = data.groups || [];
      var user = data.user || {};
      var allModes = [];
      var totalSpots = 0;
      var statsById = {};
      trips.forEach(function (t) {
        totalSpots += t.spots.length;
        statsById[t.id] = tripStats(t);
        tripModes(t).forEach(function (m) {
          if (allModes.indexOf(m) < 0) allModes.push(m);
        });
      });
      var bio = user.description ? esc(user.description) : '把每次行程画在地图上：路线、途经点与照片。';

      var headerHtml;
      if (about) {
        var aboutAvatar = '<img class="lstm-avatar-lg" src="' + esc(user.avatar_url || '') + '" alt="">';
        var aboutName = esc(user.nickname || '旅行者');
        if (user.profile_path) {
          aboutAvatar = profileAnchor(user.profile_path, aboutAvatar, 'lstm-about-avatar-link');
          aboutName = profileAnchor(user.profile_path, aboutName, 'lstm-about-name-link');
        }
        headerHtml = '<div class="lstm-card lstm-profile-about">' +
          '<div class="lstm-profile-about-head">' + aboutAvatar +
          '<div><h1>' + aboutName + '</h1>' +
          '<div class="lstm-profile-sub">' + trips.length + ' 条行程 · ' + totalSpots + ' 个点位</div></div>' +
          '</div>' +
          '<p class="lstm-bio lstm-bio-full">' + bio + '</p>' +
          modeLegendHtml(allModes) +
          '<div class="lstm-actions">' +
          (data.is_self
            ? '<a class="lstm-btn lstm-btn-primary" href="' + esc(fullPath('/travel/manage')) + '" data-nav="/travel/manage">管理我的旅行地图</a>'
            : (!data.is_login ? '<button type="button" class="lstm-btn" data-action="login">我也要建旅行地图</button>' : '')) +
          (user.profile_path ? '<a class="lstm-btn" href="' + esc(fullPath(user.profile_path)) + '" data-nav="' + esc(user.profile_path) + '">查看用户资料</a>' : '') +
          '<a class="lstm-btn" href="' + esc(fullPath('/travel/u/' + uid)) + '" data-nav="/travel/u/' + uid + '">查看地图</a>' +
          '</div></div>';
      } else {
        headerHtml = '<a class="lstm-card lstm-head-card lstm-profile-card" href="' + esc(fullPath('/travel/u/' + uid + '/about')) + '" data-nav="/travel/u/' + uid + '/about">' +
          '<span class="lstm-head-back is-hidden">‹</span>' +
          '<img class="lstm-head-avatar" src="' + esc(user.avatar_url || '') + '" alt="">' +
          '<span class="lstm-head-text">' +
          '<span class="lstm-head-title">' + esc(user.nickname || '旅行者') + '</span>' +
          '<span class="lstm-head-sub">' + bio + '</span>' +
          '</span></a>';
      }

      var html = headerHtml + (about ? '' : legendFloatHtml(allModes)) +
        '<aside class="lstm-card lstm-sidebar">' +
        '<div class="lstm-sidebar-head"><span class="lstm-caps">' + trips.length + ' 条行程</span>' +
        '<span class="lstm-sidebar-actions">' +
        '<a class="lstm-sort" href="' + esc(fullPath('/travel')) + '" data-nav="/travel">广场</a>' +
        (data.is_self ? '<a class="lstm-sort" href="' + esc(fullPath('/travel/manage')) + '" data-nav="/travel/manage">管理</a>' : '') +
        (trips.length > 1 ? '<button type="button" class="lstm-sort" data-action="sort-trips">最新</button>' : '') +
        '</span></div>' +
        '<div class="lstm-sidebar-list" data-trip-list></div>' +
        '</aside>' +
        brandHtml();
      launcher.overlays.innerHTML = html;
      launcher.setTitle((user.nickname || '旅行者') + ' 的旅行地图 - ' + launcher.siteName());

      var sortDesc = true;
      var groupIds = {};
      groups.forEach(function (g) { groupIds[g.id] = true; });
      function sortedTrips(list) {
        return list.slice().sort(function (a, b) {
          var da = a.start_date || '';
          var db = b.start_date || '';
          if (da !== db) return sortDesc ? (da < db ? 1 : -1) : (da < db ? -1 : 1);
          return sortDesc ? (b.id - a.id) : (a.id - b.id);
        });
      }
      function groupTrips(gid) {
        return sortedTrips(trips.filter(function (t) { return Number(t.group_id || 0) === gid; }));
      }
      var listEl = root.querySelector('[data-trip-list]');
      function bindHover(scope) {
        Array.prototype.forEach.call(scope.querySelectorAll('.lstm-trip-item[data-trip-id]'), function (el) {
          var tid = parseInt(el.getAttribute('data-trip-id'), 10);
          el.addEventListener('mouseenter', function () { fitTrip(tid); });
          el.addEventListener('mouseleave', function () {
            fitBoundsWithChrome(env, map, allBounds, 'user', 7);
          });
        });
        Array.prototype.forEach.call(scope.querySelectorAll('.lstm-group-item[data-group-id]'), function (el) {
          var gid = parseInt(el.getAttribute('data-group-id'), 10);
          el.addEventListener('mouseenter', function () {
            var b = [];
            groupTrips(gid).forEach(function (t) { (t.spots || []).forEach(function (s) { b.push([Number(s.lat), Number(s.lng)]); }); });
            if (b.length) fitBoundsWithChrome(env, map, b, 'user', 7);
          });
          el.addEventListener('mouseleave', function () {
            fitBoundsWithChrome(env, map, allBounds, 'user', 7);
          });
        });
      }
      function renderTripList() {
        if (!listEl) return;
        var out = '';
        var ungrouped = sortedTrips(trips.filter(function (t) { return !groupIds[Number(t.group_id || 0)]; }));
        out += ungrouped.map(function (t) { return tripItemHtml(t, statsById[t.id], false); }).join('');
        groups.forEach(function (g) {
          out += groupItemHtml(g, groupTrips(g.id));
        });
        if (!out) out = '<div class="lstm-sidebar-empty">还没有行程' + (data.is_self ? '，去「管理我的旅行地图」新建一条吧。' : '。') + '</div>';
        listEl.innerHTML = out;
        bindHover(listEl);
      }

      var map = null;
      var allBounds = [];
      function fitTrip(tripId) {
        for (var i = 0; i < trips.length; i++) {
          if (trips[i].id === tripId) {
            var b = [];
            (trips[i].spots || []).forEach(function (s) { b.push([Number(s.lat), Number(s.lng)]); });
            if (b.length) fitBoundsWithChrome(env, map, b, 'user', 8);
            return;
          }
        }
      }

      map = launcher.getMap();
      if (map && trips.length) {
        launcher.whenMap(function () {
          launcher.clearMap();
          allBounds = drawTrips(map, trips, {});
          fitBoundsWithChrome(env, map, allBounds, 'user', 7);
        });
      }
      renderTripList();
      launcher.setHandler({
        click: function (e, el) {
          if (!el) return;
          if (el.getAttribute('data-action') === 'sort-trips') {
            sortDesc = !sortDesc;
            el.textContent = sortDesc ? '最新' : '最早';
            renderTripList();
          }
        }
      });
    });
  }

  function renderGroup(env, root, id, launcher) {
    return Promise.all([
      api(env, 'group_detail', { id: String(id), pw: '' }),
      api(env, 'bootstrap', {})
    ]).then(function (results) {
      var data = results[0];
      var boot = results[1];
      if (data.locked) {
        var uid = (data.user && data.user.user_id) || 0;
        var token = uid ? getPwToken(uid) : '';
        if (token) {
          return api(env, 'group_detail', { id: String(id), pw: token }).then(function (d2) {
            if (d2.locked) {
              renderGate(env, root, launcher, uid, function () { renderGroup(env, root, id, launcher); });
              return;
            }
            finish(d2, boot);
          });
        }
        renderGate(env, root, launcher, uid, function () { renderGroup(env, root, id, launcher); });
        return;
      }
      finish(data, boot);
    });

    function finish(data, boot) {
      var group = data.group || {};
      var trips = data.trips || [];
      var user = data.user || {};
      var statsById = {};
      var allModes = [];
      trips.forEach(function (t) {
        statsById[t.id] = tripStats(t);
        tripModes(t).forEach(function (m) { if (allModes.indexOf(m) < 0) allModes.push(m); });
      });
      var backFallback = '/travel/u/' + user.user_id;
      var html = '<div class="lstm-card lstm-head-card lstm-trip-card">' +
        '<a class="lstm-head-back" href="' + esc(fullPath(backFallback)) + '" data-action="go-back" data-fallback="' + backFallback + '" title="返回">‹</a>' +
        '<a class="lstm-head-avatar-link" href="' + esc(fullPath(backFallback)) + '" data-action="go-back" data-fallback="' + backFallback + '" title="后退"><img class="lstm-head-avatar" src="' + esc(user.avatar_url || '') + '" alt=""></a>' +
        '<span class="lstm-head-text"><span class="lstm-head-title">' + esc(group.name) + '</span>' +
        '<span class="lstm-head-sub">' + trips.length + ' 条行程' + (user.profile_path ? ' · ' + profileAnchor(user.profile_path, esc(user.nickname || ''), 'lstm-author-inline') : '') + '</span></span>' +
        '</div>' +
        legendFloatHtml(allModes) +
        '<aside class="lstm-card lstm-sidebar">' +
        '<div class="lstm-sidebar-head"><span class="lstm-caps">' + trips.length + ' 条行程</span>' +
        (trips.length > 1 ? '<button type="button" class="lstm-sort" data-action="sort-trips">最新</button>' : '') + '</div>' +
        '<div class="lstm-sidebar-list" data-trip-list></div>' +
        '</aside>' +
        brandHtml();
      launcher.overlays.innerHTML = html;
      launcher.setTitle((group.name || '分组') + ' - ' + (user.nickname || '旅行者') + ' 的旅行地图');
      var listEl = root.querySelector('[data-trip-list]');
      var sortDesc = true;
      var map = null;
      var allBounds = [];
      function renderList() {
        var list = trips.slice().sort(function (a, b) {
          var da = a.start_date || '', db = b.start_date || '';
          if (da !== db) return sortDesc ? (da < db ? 1 : -1) : (da < db ? -1 : 1);
          return sortDesc ? (b.id - a.id) : (a.id - b.id);
        });
        listEl.innerHTML = list.length
          ? list.map(function (t) { return tripItemHtml(t, statsById[t.id], false); }).join('')
          : '<div class="lstm-sidebar-empty">这个分组里还没有行程。</div>';
        Array.prototype.forEach.call(listEl.querySelectorAll('.lstm-trip-item[data-trip-id]'), function (el) {
          var tid = parseInt(el.getAttribute('data-trip-id'), 10);
          el.addEventListener('mouseenter', function () {
            for (var i = 0; i < trips.length; i++) {
              if (trips[i].id === tid) {
                var b = [];
                (trips[i].spots || []).forEach(function (s) { b.push([Number(s.lat), Number(s.lng)]); });
                if (b.length) fitBoundsWithChrome(env, map, b, 'group', 8);
                return;
              }
            }
          });
          el.addEventListener('mouseleave', function () { fitBoundsWithChrome(env, map, allBounds, 'group', 7); });
        });
      }
      map = launcher.getMap();
      if (map && trips.length) {
        launcher.whenMap(function () {
          launcher.clearMap();
          allBounds = drawTrips(map, trips, {});
          fitBoundsWithChrome(env, map, allBounds, 'group', 7);
        });
      }
      renderList();
      launcher.setHandler({
        click: function (e, el) {
          if (el && el.getAttribute('data-action') === 'sort-trips') {
            sortDesc = !sortDesc;
            el.textContent = sortDesc ? '最新' : '最早';
            renderList();
          }
        }
      });
    }
  }

  function renderTrip(env, root, id, launcher) {
    var state = {
      trip: null,
      user: {},
      isLogin: false,
      myId: 0,
      isSelf: false,
      canModerate: false,
      siblings: [],
      openComments: {},
      sortDesc: true,
      sharePostPath: '',
      map: null,
      markers: {}
    };

    function finishLoad(data, boot) {
      state.trip = data.trip || {};
      state.user = data.user || {};
      state.isLogin = !!boot.is_login;
      state.myId = boot.user_id || 0;
      state.isSelf = !!data.is_self;
      state.canModerate = !!boot.can_moderate_comments;
      state.sharePostPath = data.share_post_path || '';
      if (state.user.user_id) {
        return api(env, 'user_map', { uid: String(state.user.user_id), pw: getPwToken(state.user.user_id) }).then(function (um) {
          state.siblings = um.trips || [];
          render();
        }).catch(function () { render(); });
      }
      render();
    }

    function load() {
      return Promise.all([
        api(env, 'trip_detail', { id: String(id), pw: '' }),
        api(env, 'bootstrap', {})
      ]).then(function (results) {
        var data = results[0];
        var boot = results[1];
        if (data.locked) {
          var uid = (data.user && data.user.user_id) || 0;
          var token = uid ? getPwToken(uid) : '';
          if (token) {
            return api(env, 'trip_detail', { id: String(id), pw: token }).then(function (d2) {
              if (d2.locked) {
                renderGate(env, root, launcher, uid, function () { load(); });
                return;
              }
              return finishLoad(d2, boot);
            });
          }
          renderGate(env, root, launcher, uid, function () { load(); });
          return;
        }
        return finishLoad(data, boot);
      });
    }

    function orderedSpots() {
      var spots = (state.trip.spots || []).slice();
      spots.sort(function (a, b) {
        var da = a.visited_on || '';
        var db = b.visited_on || '';
        if (da !== db) return state.sortDesc ? (da < db ? 1 : -1) : (da < db ? -1 : 1);
        return state.sortDesc ? (b.sort_order - a.sort_order) : (a.sort_order - b.sort_order);
      });
      return spots;
    }

    function distanceMap() {
      var asc = (state.trip.spots || []).slice().sort(function (a, b) {
        return (a.sort_order - b.sort_order) || (a.id - b.id);
      });
      var dist = {};
      for (var i = 1; i < asc.length; i++) dist[asc[i].id] = haversine(asc[i - 1], asc[i]);
      return dist;
    }

    function render() {
      var trip = state.trip;
      var user = state.user;
      var stats = tripStats(trip);
      var spots = orderedSpots();
      var dist = distanceMap();
      var idx = -1;
      for (var i = 0; i < state.siblings.length; i++) {
        if (state.siblings[i].id === trip.id) idx = i;
      }
      var prevTrip = idx > 0 ? state.siblings[idx - 1] : null;
      var nextTrip = idx >= 0 && idx < state.siblings.length - 1 ? state.siblings[idx + 1] : null;

      var metaBits = [esc(dateRangeText(trip))];
      if (stats.days > 0) metaBits.push(stats.days + ' 天');
      if (stats.km > 0) metaBits.push(fmtKm(stats.km));

      var backFallback = '/travel/u/' + user.user_id;
      var html = '<div class="lstm-card lstm-head-card lstm-trip-card">' +
        '<a class="lstm-head-back" href="' + esc(fullPath(backFallback)) + '" data-action="go-back" data-fallback="' + backFallback + '" title="返回">‹</a>' +
        '<a class="lstm-head-avatar-link" href="' + esc(fullPath(backFallback)) + '" data-action="go-back" data-fallback="' + backFallback + '" title="后退"><img class="lstm-head-avatar" src="' + esc(user.avatar_url || '') + '" alt=""></a>' +
        '<span class="lstm-head-text">' +
        '<span class="lstm-head-title">' + esc(trip.title) + '</span>' +
        '<span class="lstm-head-sub">' + (user.profile_path ? profileAnchor(user.profile_path, esc(user.nickname || ''), 'lstm-author-inline') + ' · ' : '') + metaBits.join(' • ') + '</span>' +
        (trip.summary ? '<span class="lstm-head-desc">' + esc(trip.summary) + '</span>' : '') +
        '</span>' +
        '<span class="lstm-trip-nav">' +
        '<button type="button" class="lstm-nav-btn" data-action="prev-trip"' + (prevTrip ? '' : ' disabled') + ' title="上一个行程">‹</button>' +
        '<button type="button" class="lstm-nav-btn" data-action="next-trip"' + (nextTrip ? '' : ' disabled') + ' title="下一个行程">›</button>' +
        '</span></div>' +
        legendFloatHtml(tripModes(trip)) +
        '<aside class="lstm-card lstm-sidebar">' +
        '<div class="lstm-sidebar-head"><span class="lstm-caps">' + spots.length + ' 个点位</span>' +
        '<span class="lstm-sidebar-actions">' +
        (state.isSelf ? (state.sharePostPath
          ? '<a class="lstm-sort" href="' + esc(fullPath(state.sharePostPath)) + '" target="_blank" rel="noopener">已分享</a>'
          : '<button type="button" class="lstm-sort" data-action="share-post">分享到广场</button>') : '') +
        (state.isSelf ? '<a class="lstm-sort" href="' + esc(fullPath('/travel/manage')) + '" data-nav="/travel/manage">管理</a>' : '') +
        '<button type="button" class="lstm-sort" data-action="sort-spots">' + (state.sortDesc ? '最新' : '最早') + '</button></span></div>' +
        '<div class="lstm-sidebar-list lstm-timeline">' +
        (spots.length ? countryGroupedSpotsHtml(spots, dist, {
          isLogin: state.isLogin,
          myId: state.myId,
          ownerId: user.user_id,
          canModerate: state.canModerate,
          openComments: state.openComments
        }) : '<div class="lstm-sidebar-empty">这个行程还没有点位。</div>') +
        '</div></aside>' +
        brandHtml();
      launcher.overlays.innerHTML = html;
      launcher.setTitle(trip.title + ' - ' + (user.nickname || '旅行者') + ' 的旅行地图');

      var map = launcher.getMap();
      if (map) {
        state.map = map;
        launcher.whenMap(function () {
          launcher.clearMap();
          var bounds = drawTrips(map, [trip], {});
          if (bounds.length) fitBoundsWithChrome(env, map, bounds, 'trip', 8);
          if (window.__lstmPendingLineFocus && Number(window.__lstmPendingLineFocus.tripId) === Number(trip.id)) {
            var pf = window.__lstmPendingLineFocus;
            window.__lstmPendingLineFocus = null;
            if (launcher.selectSpotLines) launcher.selectSpotLines(pf.spotId);
            if (launcher.focusFeedNode) launcher.focusFeedNode(trip.id, pf.spotId);
          }
        });
      }

      launcher.setHandler({
        click: function (e, el) {
          if (!el) return;
          var act = el.getAttribute('data-action');
          if (act === 'sort-spots') {
            state.sortDesc = !state.sortDesc;
            render();
            return;
          }
          if (act === 'share-post') {
            el.disabled = true;
            el.textContent = '分享中…';
            api(env, 'share_post', { id: trip.id }).then(function (res) {
              state.sharePostPath = (res && res.path) || '';
              toast('已分享到广场');
              render();
            }).catch(function (err) {
              el.disabled = false;
              el.textContent = '分享到广场';
              toast(err.message || '分享失败', 'error');
            });
            return;
          }
          if (act === 'focus-spot') {
            var sid = parseInt(el.getAttribute('data-id'), 10);
            var spot = null;
            (trip.spots || []).forEach(function (s) { if (s.id === sid) spot = s; });
            if (spot && state.map) {
              try {
                var fopt = { center: [Number(spot.lng), Number(spot.lat)], zoom: Math.max(state.map.getZoom(), 11), duration: 900 };
                if (isNarrow()) fopt.padding = { top: 88, bottom: Math.round((window.innerHeight || 800) * 0.4), left: 20, right: 20 };
                else fopt.padding = { top: 80, bottom: 80, left: 60, right: 60 };
                state.map.flyTo(fopt);
              } catch (e) {}
              launcher.openSpotPopup(spot);
            }
            return;
          }
          if (act === 'toggle-comments') {
            var sid2 = el.getAttribute('data-id');
            var box = root.querySelector('.lstm-comments[data-comments="' + sid2 + '"]');
            if (box) {
              var open = !box.classList.contains('is-open');
              box.classList.toggle('is-open', open);
              state.openComments[sid2] = open;
              if (open) {
                var input = box.querySelector('[data-comment-input]');
                if (input) input.focus();
              }
            }
            return;
          }
          if (act === 'send-comment') {
            var sid3 = el.getAttribute('data-id');
            var box2 = root.querySelector('.lstm-comments[data-comments="' + sid3 + '"]');
            var inp = box2 ? box2.querySelector('[data-comment-input]') : null;
            var body = inp ? String(inp.value || '').trim() : '';
            if (!body) { toast('请填写评论内容', 'error'); return; }
            el.disabled = true;
            api(env, 'comment_add', { spot_id: sid3, body: body, pw: getPwToken(state.user.user_id || 0) }).then(function () {
              state.openComments[sid3] = true;
              toast('评论已发布');
              return load();
            }).catch(function (err) {
              el.disabled = false;
              toast(err.message, 'error');
            });
            return;
          }
          if (act === 'delete-comment') {
            if (!window.confirm('确定删除这条评论吗？')) return;
            api(env, 'comment_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('评论已删除');
              return load();
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'report-comment') {
            api(env, 'comment_report', { id: el.getAttribute('data-id') }).then(function () {
              toast('已举报');
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'prev-trip' && prevTrip) { navigate(env, '/travel/trip/' + prevTrip.id); return; }
          if (act === 'next-trip' && nextTrip) { navigate(env, '/travel/trip/' + nextTrip.id); return; }
        },
        keydown: function (e, el) {
          if (e.key !== 'Enter') return;
          if (!el || !el.matches || !el.matches('[data-comment-input]')) return;
          e.preventDefault();
          var box = el.closest('.lstm-comments');
          if (!box) return;
          var sid = box.getAttribute('data-comments');
          var btn = box.querySelector('[data-action="send-comment"]');
          if (btn) btn.click();
        }
      });
    }

    return load();
  }

  function setupSpotSwipe(panel, state, env) {
    var startX = 0, startY = 0, dx = 0, dy = 0, active = false, axis = null;
    panel.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, a, input, textarea, select')) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dy = 0;
      axis = null;
      active = true;
    });
    panel.addEventListener('pointermove', function (e) {
      if (!active) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      if (!axis) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) axis = 'x';
        else if (Math.abs(dy) > 10) { axis = 'y'; active = false; return; }
      }
      if (axis !== 'x') return;
      e.preventDefault();
      panel.style.transition = 'none';
      panel.style.setProperty('--sheet-x', Math.round(dx) + 'px');
    });
    function finish() {
      if (!active) return;
      active = false;
      if (axis !== 'x') return;
      var w = window.innerWidth || 390;
      if (dx < -70 && state.next) {
        panel.style.transition = 'transform 0.2s ease';
        panel.style.setProperty('--sheet-x', (-w) + 'px');
        window.__lstmSpotSlide = { enter: 1 };
        window.__lstmSheetInstant = true;
        var toNext = '/travel/spot/' + state.next.id;
        setTimeout(function () { navigate(env, toNext); }, 150);
        setTimeout(function () {
          panel.style.transition = 'none';
          panel.style.setProperty('--sheet-x', '0px');
          if (window.__lstmSpotSlide && window.__lstmSpotSlide.enter === 1) window.__lstmSpotSlide = null;
        }, 520);
      } else if (dx > 70 && state.prev) {
        panel.style.transition = 'transform 0.2s ease';
        panel.style.setProperty('--sheet-x', w + 'px');
        window.__lstmSpotSlide = { enter: -1 };
        window.__lstmSheetInstant = true;
        var toPrev = '/travel/spot/' + state.prev.id;
        setTimeout(function () { navigate(env, toPrev); }, 150);
        setTimeout(function () {
          panel.style.transition = 'none';
          panel.style.setProperty('--sheet-x', '0px');
          if (window.__lstmSpotSlide && window.__lstmSpotSlide.enter === -1) window.__lstmSpotSlide = null;
        }, 520);
      } else {
        panel.style.transition = 'transform 0.22s ease';
        panel.style.setProperty('--sheet-x', '0px');
      }
    }
    panel.addEventListener('pointerup', finish);
    panel.addEventListener('pointercancel', finish);
  }

  function renderSpot(env, root, id, launcher) {
    var state = { spot: {}, trip: {}, user: {}, prev: null, next: null, isLogin: false, myId: 0, isSelf: false, canModerate: false, map: null, markers: {} };

    function load() {
      return Promise.all([
        api(env, 'spot_detail', { id: String(id), pw: '' }),
        api(env, 'bootstrap', {})
      ]).then(function (results) {
        var data = results[0];
        var boot = results[1];
        if (data.locked) {
          var uid = (data.user && data.user.user_id) || 0;
          var token = uid ? getPwToken(uid) : '';
          if (token) {
            return api(env, 'spot_detail', { id: String(id), pw: token }).then(function (d2) {
              if (d2.locked) {
                renderGate(env, root, launcher, uid, load);
                return;
              }
              finish(d2, boot);
            });
          }
          renderGate(env, root, launcher, uid, load);
          return;
        }
        finish(data, boot);
      });
    }

    function finish(data, boot) {
      state.spot = data.spot || {};
      state.trip = data.trip || {};
      state.user = data.user || {};
      state.prev = data.prev && data.prev.id ? data.prev : null;
      state.next = data.next && data.next.id ? data.next : null;
      state.isLogin = !!boot.is_login;
      state.myId = boot.user_id || 0;
      state.isSelf = !!data.is_self;
      state.canModerate = !!boot.can_moderate_comments;
      render();
    }

    function render() {
      var spot = state.spot;
      var trip = state.trip;
      var user = state.user;
      var spots = (trip.spots || []).slice().sort(function (a, b) {
        return (a.sort_order - b.sort_order) || (a.id - b.id);
      });
      var distKm = 0;
      var dayNo = 0;
      for (var i = 0; i < spots.length; i++) {
        if (spots[i].id === spot.id) {
          if (i > 0) distKm = haversine(spots[i - 1], spots[i]);
          if (trip.start_date && spot.visited_on) {
            var s0 = new Date(trip.start_date + 'T00:00:00Z').getTime();
            var s1 = new Date(spot.visited_on + 'T00:00:00Z').getTime();
            if (!isNaN(s0) && !isNaN(s1) && s1 >= s0) dayNo = Math.round((s1 - s0) / 86400000) + 1;
          }
        }
      }
      var mode = modeOf(spot.mode);
      var comments = spot.comments || [];
      var photos = spot.photos || [];
      var flag = spot.country_code ? flagEmoji(spot.country_code) : '';

      var fields = [];
      if (dayNo > 0) fields.push('<div class="lstm-field-cell"><span class="lstm-field-label">第几天</span><span class="lstm-field-value">第 ' + dayNo + ' 天</span></div>');
      if (spot.visited_on) fields.push('<div class="lstm-field-cell"><span class="lstm-field-label">日期</span><span class="lstm-field-value">' + esc(fmtDateCn(spot.visited_on)) + '</span></div>');
      if (distKm > 0) fields.push('<div class="lstm-field-cell"><span class="lstm-field-label">距离</span><span class="lstm-field-value">' + fmtKm(distKm) + '</span></div>');
      fields.push('<div class="lstm-field-cell"><span class="lstm-field-label">交通方式</span><span class="lstm-field-value"><i class="lstm-dot" style="background:' + mode.color + '"></i> ' + esc(mode.label) + '</span></div>');

      var photosHtml = '';
      if (photos.length) {
        photosHtml = '<div class="lstm-spot-section">' +
          '<div class="lstm-spot-section-head"><span class="lstm-spot-section-title">照片' + (photos.length > 1 ? ' <span class="lstm-count-badge">+' + (photos.length - 1) + '</span>' : '') + '</span>' +
          '<button type="button" class="lstm-link-btn" data-action="see-all-photos">查看全部</button></div>' +
          '<div class="lstm-photo-row lstm-photo-row-lg">' + photos.map(function (p) {
            return '<button type="button" class="lstm-photo-thumb lstm-photo-thumb-lg" data-action="view-photo" data-url="' + esc(p.url) + '" data-caption="' + esc(p.caption || '') + '"><img src="' + esc(p.thumb_url || p.url) + '" alt="" loading="lazy"></button>';
          }).join('') + '</div></div>';
      }

      var html = legendFloatHtml(tripModes(trip), true) +
        '<aside class="lstm-card lstm-spot-panel">' +
        '<div class="lstm-spot-panel-top">' +
        '<a class="lstm-head-back" href="' + esc(fullPath('/travel/trip/' + trip.id)) + '" data-action="go-back" data-fallback="/travel/trip/' + trip.id + '" title="返回行程">‹</a>' +
        '<span class="lstm-spot-panel-crumb">' + esc(trip.title || '') + (user.profile_path ? ' · ' + profileAnchor(user.profile_path, esc(user.nickname || ''), 'lstm-author-inline') : '') + '</span>' +
        '<span class="lstm-trip-nav">' +
        '<button type="button" class="lstm-nav-btn" data-action="prev-spot"' + (state.prev ? '' : ' disabled') + ' title="上一个点位">‹</button>' +
        '<button type="button" class="lstm-nav-btn" data-action="next-spot"' + (state.next ? '' : ' disabled') + ' title="下一个点位">›</button>' +
        '</span></div>' +
        '<h1>' + esc(spot.name) + '</h1>' +
        (spot.country ? '<div class="lstm-spot-country">' + (flag ? '<span class="lstm-flag">' + flag + '</span>' : '') + esc(spot.country) + '</div>' : '') +
        '<div class="lstm-field-grid">' + fields.join('') + '</div>' +
        photosHtml +
        (spot.note ? '<div class="lstm-spot-section"><div class="lstm-spot-section-head"><span class="lstm-spot-section-title">行程记录</span></div><p class="lstm-spot-desc">' + esc(spot.note) + '</p></div>' : '') +
        linksHtml(spot, false) +
        '<div class="lstm-spot-section lstm-spot-comments-section">' +
        '<div class="lstm-spot-section-head"><span class="lstm-spot-section-title">评论 ' + comments.length + '</span></div>' +
        commentsHtml(spot, true, { isLogin: state.isLogin, myId: state.myId, ownerId: user.user_id, canModerate: state.canModerate, openComments: {} }) +
        '</div>' +
        '<div class="lstm-spot-bottom-nav">' +
        (state.prev ? '<a class="lstm-prev-next" href="' + esc(fullPath('/travel/spot/' + state.prev.id)) + '" data-nav="/travel/spot/' + state.prev.id + '"><span class="lstm-field-label">上一个点位</span><span>' + esc(state.prev.name) + '</span></a>' : '<span></span>') +
        (state.next ? '<a class="lstm-prev-next is-next" href="' + esc(fullPath('/travel/spot/' + state.next.id)) + '" data-nav="/travel/spot/' + state.next.id + '"><span class="lstm-field-label">下一个点位</span><span>' + esc(state.next.name) + '</span></a>' : '<span></span>') +
        '</div>' +
        '</aside>' +
        brandHtml();
      launcher.overlays.innerHTML = html;
      launcher.setTitle(spot.name + ' - ' + (user.nickname || '旅行者') + ' 的旅行地图');

      var map = launcher.getMap();
      if (map) {
        state.map = map;
        var directLoad = launcher.getRenderSeq ? launcher.getRenderSeq() === 1 : false;
        var viewOpts = { center: [Number(spot.lng), Number(spot.lat)], zoom: 12 };
        if (isNarrow()) {
          viewOpts.padding = { top: 88, bottom: Math.round((window.innerHeight || 800) * 0.4), left: 20, right: 20 };
        } else {
          viewOpts.padding = { top: 84, bottom: 84, left: 48, right: 48 };
        }
        if (directLoad) {
          try { map.jumpTo(viewOpts); } catch (e) {}
        }
        launcher.whenMap(function () {
          launcher.clearMap();
          drawTrips(map, [trip], {});
          if (launcher.selectSpotLines) launcher.selectSpotLines(spot.id);
          if (launcher.setActiveSpotLabel) launcher.setActiveSpotLabel(spot);
          try {
            if (directLoad) {
              map.jumpTo(viewOpts);
            } else {
              viewOpts.duration = 1400;
              viewOpts.essential = true;
              map.flyTo(viewOpts);
            }
          } catch (e) {}
        });
      }
      var panelEl = root.querySelector('.lstm-spot-panel');
      if (panelEl && isNarrow()) {
        setupSpotSwipe(panelEl, state, env);
        if (window.__lstmSpotSlide) {
          var slide = window.__lstmSpotSlide;
          window.__lstmSpotSlide = null;
          var vw = window.innerWidth || 390;
          panelEl.style.transition = 'none';
          panelEl.style.setProperty('--sheet-x', (slide.enter > 0 ? vw : -vw) + 'px');
          requestAnimationFrame(function () {
            requestAnimationFrame(function () {
              panelEl.style.transition = 'transform 0.22s ease';
              panelEl.style.setProperty('--sheet-x', '0px');
            });
          });
        }
      }

      launcher.setHandler({
        click: function (e, el) {
          if (!el) return;
          var act = el.getAttribute('data-action');
          if (act === 'see-all-photos') {
            var items = photos.map(function (p) { return { url: p.url, caption: p.caption || '' }; });
            if (items.length) launcher.openLightbox(items, 0);
            return;
          }
          if (act === 'send-comment') {
            var sid = el.getAttribute('data-id');
            var box = root.querySelector('.lstm-comments[data-comments="' + sid + '"]');
            var inp = box ? box.querySelector('[data-comment-input]') : null;
            var body = inp ? String(inp.value || '').trim() : '';
            if (!body) { toast('请填写评论内容', 'error'); return; }
            el.disabled = true;
            api(env, 'comment_add', { spot_id: sid, body: body, pw: getPwToken(user.user_id || 0) }).then(function () {
              toast('评论已发布');
              return load();
            }).catch(function (err) {
              el.disabled = false;
              toast(err.message, 'error');
            });
            return;
          }
          if (act === 'delete-comment') {
            if (!window.confirm('确定删除这条评论吗？')) return;
            api(env, 'comment_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('评论已删除');
              return load();
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'report-comment') {
            api(env, 'comment_report', { id: el.getAttribute('data-id') }).then(function () {
              toast('已举报');
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'prev-spot' && state.prev) { navigate(env, '/travel/spot/' + state.prev.id); return; }
          if (act === 'next-spot' && state.next) { navigate(env, '/travel/spot/' + state.next.id); return; }
        },
        keydown: function (e, el) {
          if (e.key === 'ArrowLeft' && state.prev && (!el || !el.matches || !el.matches('input, textarea, select, [contenteditable]'))) { e.preventDefault(); navigate(env, '/travel/spot/' + state.prev.id); return; }
          if (e.key === 'ArrowRight' && state.next && (!el || !el.matches || !el.matches('input, textarea, select, [contenteditable]'))) { e.preventDefault(); navigate(env, '/travel/spot/' + state.next.id); return; }
          if (e.key !== 'Enter') return;
          if (!el || !el.matches || !el.matches('[data-comment-input]')) return;
          e.preventDefault();
          var box = el.closest('.lstm-comments');
          if (!box) return;
          var btn = box.querySelector('[data-action="send-comment"]');
          if (btn) btn.click();
        }
      });
    }

    return load();
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch];
    });
  }

  function stripTags(s) {
    var d = document.createElement('div');
    d.innerHTML = String(s || '');
    return String(d.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function normTrackMode(s) {
    var t = String(s || '').toLowerCase();
    if (/hike|hiking|walk|foot|trek/.test(t)) return 'hiking';
    if (/bike|cycle|cycling|bicycle/.test(t)) return 'cycling';
    if (/drive|driving|car/.test(t)) return 'driving';
    if (/train|rail/.test(t)) return 'train';
    if (/bus/.test(t)) return 'bus';
    if (/boat|ferry|ship|sail/.test(t)) return 'boat';
    if (/run/.test(t)) return 'running';
    if (/motor/.test(t)) return 'motorbike';
    if (/hitch/.test(t)) return 'hitchhiking';
    if (MODES[t]) return t;
    return 'cycling';
  }

  function normTrackDate(s) {
    var m = String(s || '').match(/\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : '';
  }

  function sampleTrackPoints(list, max) {
    if (!list || list.length <= max) return list || [];
    var out = [];
    var last = -1;
    var step = (list.length - 1) / (max - 1);
    for (var i = 0; i < max; i++) {
      var idx = Math.round(i * step);
      if (idx === last) continue;
      out.push(list[idx]);
      last = idx;
    }
    return out;
  }

  function validSpotPoint(lat, lng) {
    return isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
  }

  function parseTrackFile(fileName, text) {
    var lower = String(fileName || '').toLowerCase();
    var raw = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!raw) throw new Error('文件是空的');
    var spots = [];
    function pushSpot(lat, lng, name, note, date, mode) {
      lat = Number(lat); lng = Number(lng);
      if (!validSpotPoint(lat, lng)) return;
      spots.push({ name: String(name || ('点位 ' + (spots.length + 1))).slice(0, 80), lat: lat, lng: lng, note: String(note || '').slice(0, 2000), visited_on: normTrackDate(date), mode: normTrackMode(mode) });
    }
    if (lower.endsWith('.json') || lower.endsWith('.geojson') || raw.charAt(0) === '{') {
      var obj = JSON.parse(raw);
      var features = obj.type === 'FeatureCollection' ? (obj.features || []) : [obj];
      var baseName = String(obj.name || '导入的轨迹');
      var linePts = [];
      var props0 = {};
      function handleGeom(g, props) {
        if (!g || !g.type) return;
        var c = g.coordinates;
        if (g.type === 'Point' && c) {
          pushSpot(c[1], c[0], props.name || props.title, props.note || props.desc || props.description, props.visited_on || props.date || props.time, props.mode || props.activity);
        } else if (g.type === 'MultiPoint' && c) {
          c.forEach(function (p) { pushSpot(p[1], p[0], props.name || props.title, props.note || props.desc || props.description, props.visited_on || props.date || props.time, props.mode || props.activity); });
        } else if (g.type === 'LineString' && c) {
          c.forEach(function (p) { if (validSpotPoint(Number(p[1]), Number(p[0]))) linePts.push({ lat: Number(p[1]), lng: Number(p[0]), props: props }); });
        } else if (g.type === 'MultiLineString' && c) {
          c.forEach(function (line) { line.forEach(function (p) { if (validSpotPoint(Number(p[1]), Number(p[0]))) linePts.push({ lat: Number(p[1]), lng: Number(p[0]), props: props }); }); });
        } else if (g.type === 'GeometryCollection' && g.geometries) {
          g.geometries.forEach(function (gg) { handleGeom(gg, props); });
        }
      }
      features.forEach(function (f) {
        if (!f) return;
        var props = f.properties || {};
        if (!Object.keys(props0).length) props0 = props;
        handleGeom(f.geometry || f, props);
      });
      if (!spots.length && linePts.length) {
        var sampled = sampleTrackPoints(linePts, 80);
        sampled.forEach(function (p, i) {
          var pr = p.props || props0;
          pushSpot(p.lat, p.lng, (pr.name || baseName) + ' ' + (i + 1), pr.note || pr.desc || pr.description || '导入自 GeoJSON 轨迹', pr.visited_on || pr.date || pr.time, pr.mode || pr.activity);
        });
      }
    } else {
      var xml = new DOMParser().parseFromString(raw, 'application/xml');
      if (!xml || !xml.documentElement || xml.getElementsByTagName('parsererror').length) throw new Error('文件格式无法解析');
      var rootTag = String(xml.documentElement.tagName || '').toLowerCase();
      function tagText(el, tag) {
        if (!el) return '';
        var arr = el.getElementsByTagName(tag);
        return arr && arr.length ? String(arr[0].textContent || '').trim() : '';
      }
      if (lower.endsWith('.kml') || rootTag.indexOf('kml') >= 0) {
        var pms = xml.getElementsByTagName('Placemark');
        var linePts2 = [];
        var base2 = '导入的轨迹';
        for (var i = 0; i < pms.length; i++) {
          var pm = pms[i];
          var nm = tagText(pm, 'name');
          var desc = stripTags(tagText(pm, 'description'));
          var pts = pm.getElementsByTagName('Point');
          var lines = pm.getElementsByTagName('LineString');
          if (pts.length) {
            for (var j = 0; j < pts.length; j++) {
              var coordsEl = pts[j].getElementsByTagName('coordinates')[0];
              var txt = coordsEl ? String(coordsEl.textContent || '').trim() : '';
              var pair = txt.split(/\s+/)[0].split(',');
              pushSpot(Number(pair[1]), Number(pair[0]), nm, desc, '', '');
            }
          } else if (lines.length) {
            for (var k = 0; k < lines.length; k++) {
              var cel = lines[k].getElementsByTagName('coordinates')[0];
              var list = cel ? String(cel.textContent || '').trim().split(/\s+/) : [];
              list.forEach(function (seg) {
                var p = seg.split(',');
                if (validSpotPoint(Number(p[1]), Number(p[0]))) linePts2.push({ lat: Number(p[1]), lng: Number(p[0]), name: nm, desc: desc });
              });
            }
          }
        }
        if (!spots.length && linePts2.length) {
          sampleTrackPoints(linePts2, 80).forEach(function (p, idx) {
            pushSpot(p.lat, p.lng, (p.name || base2) + ' ' + (idx + 1), p.desc || '导入自 KML 轨迹', '', '');
          });
        }
      } else {
        var wpts = xml.getElementsByTagName('wpt');
        for (var wi = 0; wi < wpts.length; wi++) {
          var w = wpts[wi];
          pushSpot(w.getAttribute('lat'), w.getAttribute('lon'), tagText(w, 'name'), tagText(w, 'desc') || tagText(w, 'cmt'), tagText(w, 'time'), tagText(w, 'type'));
        }
        if (!spots.length) {
          var trks = xml.getElementsByTagName('trk');
          var collected = [];
          for (var ti = 0; ti < trks.length; ti++) {
            var trk = trks[ti];
            var tn = tagText(trk, 'name');
            var tp = trk.getElementsByTagName('trkpt');
            for (var pi = 0; pi < tp.length; pi++) {
              var pt = tp[pi];
              var plat = Number(pt.getAttribute('lat')); var plng = Number(pt.getAttribute('lon'));
              if (validSpotPoint(plat, plng)) collected.push({ lat: plat, lng: plng, name: tn, time: tagText(pt, 'time'), mode: tagText(trk, 'type') });
            }
          }
          if (!collected.length) {
            var rtes = xml.getElementsByTagName('rte');
            for (var ri = 0; ri < rtes.length; ri++) {
              var rte = rtes[ri]; var rn = tagText(rte, 'name');
              var rp = rte.getElementsByTagName('rtept');
              for (var rj = 0; rj < rp.length; rj++) {
                var rlat = Number(rp[rj].getAttribute('lat')); var rlng = Number(rp[rj].getAttribute('lon'));
                if (validSpotPoint(rlat, rlng)) collected.push({ lat: rlat, lng: rlng, name: rn, time: '', mode: '' });
              }
            }
          }
          if (collected.length) {
            sampleTrackPoints(collected, 80).forEach(function (p, idx) {
              pushSpot(p.lat, p.lng, (p.name || '轨迹点') + ' ' + (idx + 1), '导入自 GPX 轨迹', p.time, p.mode);
            });
          }
        }
      }
    }
    if (spots.length > 200) spots = spots.slice(0, 200);
    return spots;
  }

  function buildTripExport(trip, fmt) {
    var title = String((trip && trip.title) || '旅行行程');
    var spots = (trip && trip.spots) || [];
    var safe = title.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60) || 'trip';
    var now = new Date().toISOString().slice(0, 10);
    if (fmt === 'geojson') {
      var features = spots.map(function (s, i) {
        return { type: 'Feature', properties: { name: s.name || '', visited_on: s.visited_on || '', mode: s.mode || '', note: s.note || '', sequence: i + 1 }, geometry: { type: 'Point', coordinates: [Number(s.lng), Number(s.lat)] } };
      });
      if (spots.length >= 2) {
        features.push({ type: 'Feature', properties: { name: title + ' 路线', kind: 'route' }, geometry: { type: 'LineString', coordinates: spots.map(function (s) { return [Number(s.lng), Number(s.lat)]; }) } });
      }
      return { filename: safe + '.geojson', mime: 'application/geo+json', content: JSON.stringify({ type: 'FeatureCollection', name: title, features: features }, null, 2) };
    }
    if (fmt === 'kml') {
      var kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + xmlEsc(title) + '</name>';
      spots.forEach(function (s) {
        var d = (s.visited_on ? '日期：' + s.visited_on + '\n' : '') + (s.mode ? '交通：' + s.mode + '\n' : '') + (s.note || '');
        kml += '<Placemark><name>' + xmlEsc(s.name || '') + '</name><description>' + xmlEsc(d) + '</description><Point><coordinates>' + Number(s.lng) + ',' + Number(s.lat) + ',0</coordinates></Point></Placemark>';
      });
      if (spots.length >= 2) {
        kml += '<Placemark><name>' + xmlEsc(title + ' 路线') + '</name><LineString><tessellate>1</tessellate><coordinates>' + spots.map(function (s) { return Number(s.lng) + ',' + Number(s.lat) + ',0'; }).join(' ') + '</coordinates></LineString></Placemark>';
      }
      kml += '<ExtendedData><Data name="source"><value>LightSNS TravelMap</value></Data><Data name="exported"><value>' + now + '</value></Data></ExtendedData></Document></kml>';
      return { filename: safe + '.kml', mime: 'application/vnd.google-earth.kml+xml', content: kml };
    }
    var gpx = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="LightSNS TravelMap" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>' + xmlEsc(title) + '</name><time>' + new Date().toISOString() + '</time></metadata>';
    spots.forEach(function (s) {
      gpx += '<wpt lat="' + Number(s.lat) + '" lon="' + Number(s.lng) + '"><name>' + xmlEsc(s.name || '') + '</name>' +
        (s.note ? '<desc>' + xmlEsc(s.note) + '</desc>' : '') +
        (s.visited_on ? '<time>' + xmlEsc(s.visited_on) + 'T00:00:00Z</time>' : '') +
        (s.mode ? '<type>' + xmlEsc(s.mode) + '</type>' : '') + '</wpt>';
    });
    if (spots.length >= 2) {
      gpx += '<rte><name>' + xmlEsc(title) + '</name>' + spots.map(function (s) { return '<rtept lat="' + Number(s.lat) + '" lon="' + Number(s.lng) + '"><name>' + xmlEsc(s.name || '') + '</name></rtept>'; }).join('') + '</rte>';
    }
    gpx += '</gpx>';
    return { filename: safe + '.gpx', mime: 'application/gpx+xml', content: gpx };
  }

  function downloadTextFile(filename, content, mime) {
    var blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { document.body.removeChild(a); } catch (e) {} try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
  }

  function renderManage(env, root, launcher) {
    var state = {
      trips: [],
      groups: [],
      activeTripId: 0,
      editingSpotId: 0,
      pending: null,
      pendingCountry: { country: '', country_code: '' },
      map: null,
      layer: null,
      pendingMarker: null,
      tripDraft: null,
      meId: 0,
      geoResults: [],
      disposed: false
    };

    return api(env, 'bootstrap', {}).then(function (boot) {
      if (!boot.is_login) {
        root.classList.remove('lstm-full');
        root.classList.add('lstm-doc');
        launcher.overlays.innerHTML = '';
        launcher.doc.innerHTML = '<div class="lstm-login-box lstm-card">' +
          '<h1>管理我的旅行地图</h1><p>登录后才能编辑自己的旅行地图。</p>' +
          '<button type="button" class="lstm-btn lstm-btn-primary" data-action="login">去登录</button></div>';
        launcher.setHandler({});
        return;
      }
      state.meId = boot.user_id;

      function activeTrip() {
        for (var i = 0; i < state.trips.length; i++) {
          if (state.trips[i].id === state.activeTripId) return state.trips[i];
        }
        return null;
      }

      function destroyMap() {
        if (state.map) {
          try { state.map.remove(); } catch (e) {}
          state.map = null;
        }
        state.layer = null;
        state.pendingMarker = null;
      }

      function updateCoordText() {
        var coord = root.querySelector('[data-coord]');
        if (coord) {
          coord.textContent = state.pending
            ? ('已选位置：' + state.pending.lat.toFixed(4) + ', ' + state.pending.lng.toFixed(4))
            : '还没有选位置：请在地图上点一下';
        }
      }

      function setPendingMarker() {
        if (!state.map || !state.pending) return;
        var data = {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [state.pending.lng, state.pending.lat] },
          properties: {}
        };
        var src = null;
        try { src = state.map.getSource('lstm-pending'); } catch (e) {}
        if (src) {
          try { src.setData(data); } catch (e) {}
          return;
        }
        try {
          state.map.addSource('lstm-pending', { type: 'geojson', data: data });
          state.map.addLayer({
            id: 'lstm-pending',
            type: 'circle',
            source: 'lstm-pending',
            paint: {
              'circle-radius': 9,
              'circle-color': '#ffffff',
              'circle-stroke-color': '#0f172a',
              'circle-stroke-width': 3
            }
          });
        } catch (e) {}
      }

      function refresh(selectId, resetEditing) {
        return api(env, 'my_map', {}).then(function (data) {
          if (state.disposed) return;
          state.trips = data.trips || [];
          state.groups = data.groups || [];
          if (selectId !== undefined && selectId !== null) {
            state.activeTripId = selectId;
            state.tripDraft = null;
          }
          var exists = false;
          for (var i = 0; i < state.trips.length; i++) {
            if (state.trips[i].id === state.activeTripId) exists = true;
          }
          if (!exists) state.activeTripId = state.trips.length ? state.trips[0].id : 0;
          if (resetEditing) {
            state.editingSpotId = 0;
            state.pending = null;
            state.pendingCountry = { country: '', country_code: '' };
            state.geoResults = [];
          }
          render();
        });
      }

      function modeOptions(selected) {
        return MODE_ORDER.map(function (name) {
          return '<option value="' + name + '"' + (name === selected ? ' selected' : '') + '>' + esc(MODES[name].label) + '</option>';
        }).join('');
      }

      function render() {
        if (state.map) {
          launcher.clearMap();
          state.pendingMarker = null;
          state.layer = null;
        }
        var trip = activeTrip();
        var draft = state.tripDraft || trip || { title: '', summary: '', start_date: '', end_date: '', group_id: 0 };
        var tripsHtml = state.trips.map(function (t) {
          var st = tripStats(t);
          return '<button type="button" class="lstm-trip-item' + (t.id === state.activeTripId ? ' is-active' : '') + '" data-action="select-trip" data-id="' + t.id + '">' +
            tripThumbHtml(t) +
            '<span class="lstm-trip-body"><span class="lstm-trip-name">' + esc(t.title) + '</span>' +
            '<span class="lstm-trip-date">' + esc(dateRangeText(t)) + '</span>' +
            '<span class="lstm-trip-meta">' + t.spots.length + ' 个点位' + (st.km > 0 ? ' · ' + fmtKm(st.km) : '') + '</span></span>' +
            '</button>';
        }).join('');

        var html = '<div class="lstm-card lstm-manage-trips">' +
          '<div class="lstm-card-head"><span class="lstm-caps">我的行程</span>' +
          '<button type="button" class="lstm-btn lstm-btn-primary lstm-btn-sm" data-action="new-trip">新建行程</button></div>' +
          '<div class="lstm-sidebar-list">' + (tripsHtml || '<div class="lstm-sidebar-empty">还没有行程，点「新建行程」开始。</div>') + '</div>' +
          '<div class="lstm-card-foot"><a href="' + esc(fullPath('/travel/u/' + state.meId)) + '" data-nav="/travel/u/' + state.meId + '">查看我的公开地图 →</a></div>' +
          '</div>' +
          '<aside class="lstm-card lstm-manage-panel">' +
          '<section class="lstm-panel-section">' +
          '<h2>' + (state.activeTripId ? '行程信息' : '新行程') + '</h2>' +
          '<label class="lstm-field">标题<input type="text" name="trip_title" maxlength="80" value="' + esc(draft.title || '') + '" placeholder="如：环澳大利亚骑行"></label>' +
          '<label class="lstm-field">分组<select name="trip_group"><option value="0">未分组</option>' +
          state.groups.map(function (g) {
            return '<option value="' + g.id + '"' + (Number(draft.group_id || 0) === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>';
          }).join('') + '</select></label>' +
          '<div class="lstm-field-row"><label class="lstm-field">开始日期<input type="date" name="trip_start" value="' + esc(draft.start_date || '') + '"></label>' +
          '<label class="lstm-field">结束日期<input type="date" name="trip_end" value="' + esc(draft.end_date || '') + '"></label></div>' +
          '<label class="lstm-field">简介<textarea name="trip_summary" rows="2" maxlength="2000" placeholder="这趟旅行的一句话说明">' + esc(draft.summary || '') + '</textarea></label>' +
          '<div class="lstm-form-actions"><button type="button" class="lstm-btn lstm-btn-primary" data-action="save-trip">保存行程</button>' +
          (state.activeTripId ? '<button type="button" class="lstm-btn lstm-btn-danger" data-action="delete-trip">删除行程</button>' : '') +
          '</div>' +
          '<div class="lstm-io-row">' +
          '<label class="lstm-btn lstm-btn-sm lstm-upload-btn">导入 GPX/KML/GeoJSON<input type="file" accept=".gpx,.kml,.geojson,.json" data-action="import-track"></label>' +
          (state.activeTripId ? '<select class="lstm-io-select" data-export-format><option value="gpx">导出 GPX</option><option value="geojson">导出 GeoJSON</option><option value="kml">导出 KML</option></select><button type="button" class="lstm-btn lstm-btn-sm" data-action="export-trip">导出</button>' : '') +
          '</div></section>' +
          '<section class="lstm-panel-section"><h2>行程分组</h2>' +
          '<div class="lstm-geo-row"><input type="text" data-group-input maxlength="60" placeholder="如：欧洲骑行"><button type="button" class="lstm-btn lstm-btn-sm" data-action="group-add">添加分组</button></div>' +
          (state.groups.length
            ? '<div class="lstm-group-chips">' + state.groups.map(function (g) {
                return '<span class="lstm-group-chip">' + esc(g.name) + '<button type="button" data-action="group-delete" data-id="' + g.id + '" title="删除分组">×</button></span>';
              }).join('') + '</div>'
            : '<p class="lstm-hint">还没有分组。分组可以把多条行程收进一个文件夹。</p>') +
          '</section>';

        if (state.activeTripId && trip) {
          html += '<section class="lstm-panel-section">' +
            '<h2 data-spot-form-title>' + (state.editingSpotId ? '编辑点位' : '添加点位') + '</h2>' +
            '<p class="lstm-hint">在上方地图搜索框搜地点，或直接点地图选位置，会自动填入名称和日期</p>' +
            '<label class="lstm-field">点位名称<input type="text" name="spot_name" maxlength="80" placeholder="如：墨尔本"></label>' +
            '<div class="lstm-field-row"><label class="lstm-field">到达日期<input type="date" name="spot_date"></label>' +
            '<label class="lstm-field">交通方式<select name="spot_mode">' + modeOptions('cycling') + '</select></label></div>' +
            '<label class="lstm-field">备注<textarea name="spot_note" rows="2" maxlength="2000" placeholder="想写点什么"></textarea></label>' +
            '<div class="lstm-coord" data-coord>还没有选位置：请在地图上点一下</div>' +
            '<div class="lstm-form-actions"><button type="button" class="lstm-btn lstm-btn-primary" data-action="save-spot">保存点位</button>' +
            '<button type="button" class="lstm-btn" data-action="reset-spot">清空</button></div>' +
            '</section>' +
            '<section class="lstm-panel-section">' +
            '<h2>点位（' + trip.spots.length + '）</h2>' +
            '<div class="lstm-edit-spots">' + spotsEditableHtml(trip.spots || []) + '</div>' +
            '</section>';
        }
        html += '<section class="lstm-panel-section"><h2>访问密码</h2>' +
          '<p class="lstm-hint">设置后，别人打开你的旅行地图要先输入密码；留空保存就是取消密码。</p>' +
          '<div class="lstm-geo-row"><input type="password" data-pw-input maxlength="60" placeholder="至少 4 位"><button type="button" class="lstm-btn lstm-btn-sm" data-action="save-password">保存</button></div>' +
          '</section>';
        html += '</aside>' + brandHtml();
        launcher.overlays.innerHTML = html;
        launcher.setTitle('管理我的旅行地图 - ' + launcher.siteName());
        ensureMapSearch();

        var editMap = launcher.getMap();
        if (editMap) {
          state.map = editMap;
          launcher.whenMap(function () {
            launcher.clearMap();
            if (state.activeTripId && trip) {
              var bounds = drawTrips(editMap, [trip], { order: true });
              if (bounds.length) fitBoundsWithChrome(env, editMap, bounds, 'manage', 8);
              if (state.pending) setPendingMarker();
              updateCoordText();
              ensureMapSearch();
              if (state.editingSpotId) fillSpotForm(trip);
            }
          });
        }
      }

      function ensureMapSearch() {
        var mapEl = root.querySelector('[data-lstm-map]');
        if (!mapEl) return;
        var old = mapEl.querySelector('.lstm-map-search');
        if (old) old.remove();
        if (!state.activeTripId || !activeTrip()) return;
        var ms = document.createElement('div');
        ms.className = 'lstm-map-search';
        ms.innerHTML = '<div class="lstm-map-search-box"><input type="text" data-geo-input placeholder="搜索地点，如：北京" autocomplete="off"><button type="button" class="lstm-btn lstm-btn-primary lstm-btn-sm" data-action="geo-search">搜索</button></div>' +
          '<div class="lstm-geo-results" data-geo-results></div>';
        mapEl.appendChild(ms);
      }

      function focusSpotForm(focusName) {
        var titleEl = root.querySelector('[data-spot-form-title]');
        var sec = titleEl ? titleEl.closest('.lstm-panel-section') : null;
        if (sec && sec.scrollIntoView) {
          try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
        }
        if (focusName) {
          var input = root.querySelector('[name="spot_name"]');
          if (input) setTimeout(function () { try { input.focus(); } catch (e) {} }, 260);
        }
      }

      function focusTripForm() {
        var input = root.querySelector('[name="trip_title"]');
        if (!input) return;
        var sec = input.closest('.lstm-panel-section');
        if (sec && sec.scrollIntoView) {
          try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
        }
        setTimeout(function () { try { input.focus(); } catch (e) {} }, 260);
      }

      function fillSpotForm(trip) {
        var spot = null;
        (trip.spots || []).forEach(function (s) {
          if (s.id === state.editingSpotId) spot = s;
        });
        if (!spot) return;
        var f = function (name) { return root.querySelector('[name="' + name + '"]'); };
        if (f('spot_name')) f('spot_name').value = spot.name || '';
        if (f('spot_date')) f('spot_date').value = spot.visited_on || '';
        if (f('spot_mode')) f('spot_mode').value = spot.mode || 'cycling';
        if (f('spot_note')) f('spot_note').value = spot.note || '';
        state.pending = { lat: Number(spot.lat), lng: Number(spot.lng) };
        state.pendingCountry = { country: spot.country || '', country_code: spot.country_code || '' };
        if (state.map) {
          setPendingMarker();
          try { state.map.flyTo({ center: [state.pending.lng, state.pending.lat], zoom: Math.max(state.map.getZoom(), 5.5) }); } catch (e) {}
        }
        updateCoordText();
        var title = root.querySelector('[data-spot-form-title]');
        if (title) title.textContent = '编辑点位';
        focusSpotForm(false);
      }

      function formValue(name) {
        var el = root.querySelector('[name="' + name + '"]');
        return el ? String(el.value || '').trim() : '';
      }

      function renderGeoResults() {
        var box = root.querySelector('[data-geo-results]');
        if (!box) return;
        if (!state.geoResults.length) {
          box.innerHTML = '<div class="lstm-geo-tip">没有找到这个地点，换个名字试试</div>';
          return;
        }
        box.innerHTML = state.geoResults.map(function (r, i) {
          return '<button type="button" class="lstm-geo-item" data-action="geo-pick" data-index="' + i + '"><strong>' + esc(r.name) + '</strong><span>' + esc(r.display_name) + '</span></button>';
        }).join('');
      }

      function doGeoSearch() {
        var input = root.querySelector('[data-geo-input]');
        var q = input ? String(input.value || '').trim() : '';
        if (!q) { toast('请输入地点名称', 'error'); return; }
        var box = root.querySelector('[data-geo-results]');
        if (box) box.innerHTML = '<div class="lstm-geo-tip">正在搜索…</div>';
        api(env, 'geocode', { q: q }).then(function (res) {
          if (state.disposed) return;
          state.geoResults = res.results || [];
          renderGeoResults();
        }).catch(function (err) {
          if (box) box.innerHTML = '<div class="lstm-geo-tip">' + esc(err.message) + '</div>';
        });
      }

      function pickGeo(index) {
        var r = state.geoResults[index];
        if (!r) return;
        state.pending = { lat: r.lat, lng: r.lng };
        state.pendingCountry = { country: r.country || '', country_code: r.country_code || '' };
        state.geoResults = [];
        var box = root.querySelector('[data-geo-results]');
        if (box) box.innerHTML = '';
        var nameInput = root.querySelector('[name="spot_name"]');
        if (nameInput) nameInput.value = r.name || '';
        updateCoordText();
        if (state.map) {
          try { state.map.flyTo({ center: [r.lng, r.lat], zoom: 11 }); } catch (e) {}
          setPendingMarker();
        }
        var dateInput = root.querySelector('[name="spot_date"]');
        var curTrip = activeTrip();
        if (dateInput && !dateInput.value && curTrip && curTrip.start_date) dateInput.value = curTrip.start_date;
        focusSpotForm(true);
      }

      function saveTrip() {
        var payload = {
          id: String(state.activeTripId || 0),
          title: formValue('trip_title'),
          start_date: formValue('trip_start'),
          end_date: formValue('trip_end'),
          summary: formValue('trip_summary'),
          group_id: formValue('trip_group') || '0'
        };
        if (!payload.title) { toast('请填写行程标题', 'error'); return; }
        api(env, 'trip_save', payload).then(function (res) {
          toast('行程已保存');
          refresh(res.id, true);
        }).catch(function (err) { toast(err.message, 'error'); });
      }

      function saveSpot() {
        if (!state.pending) { toast('请先在地图上点一下位置，或搜索地点', 'error'); return; }
        var payload = {
          id: String(state.editingSpotId || 0),
          trip_id: String(state.activeTripId),
          name: formValue('spot_name'),
          visited_on: formValue('spot_date'),
          mode: formValue('spot_mode') || 'cycling',
          note: formValue('spot_note'),
          country: state.pendingCountry.country || '',
          country_code: state.pendingCountry.country_code || '',
          lat: String(state.pending.lat),
          lng: String(state.pending.lng)
        };
        if (!payload.name) { toast('请填写点位名称', 'error'); return; }
        api(env, 'spot_save', payload).then(function () {
          toast(state.editingSpotId ? '点位已保存' : '点位已添加');
          refresh(state.activeTripId, true);
        }).catch(function (err) { toast(err.message, 'error'); });
      }

      launcher.setHandler({
        click: function (e, el) {
          if (!el) return;
          var act = el.getAttribute('data-action');
          if (act === 'new-trip') {
            state.activeTripId = 0;
            state.editingSpotId = 0;
            state.pending = null;
            state.pendingCountry = { country: '', country_code: '' };
            state.tripDraft = null;
            state.geoResults = [];
            render();
            focusTripForm();
            return;
          }
          if (act === 'select-trip') {
            refresh(parseInt(el.getAttribute('data-id'), 10), true);
            return;
          }
          if (act === 'save-trip') { saveTrip(); return; }
          if (act === 'export-trip') {
            var expTrip = activeTrip();
            if (!expTrip) { toast('请先选择一条行程', 'error'); return; }
            var fmtEl = root.querySelector('[data-export-format]');
            var fmt = fmtEl ? fmtEl.value : 'gpx';
            try {
              var out = buildTripExport(expTrip, fmt);
              downloadTextFile(out.filename, out.content, out.mime);
              toast('已导出 ' + fmt.toUpperCase());
            } catch (err) { toast('导出失败', 'error'); }
            return;
          }
          if (act === 'delete-trip') {
            if (!window.confirm('确定删除这条行程吗？行程里的点位和照片也会一起删除。')) return;
            api(env, 'trip_delete', { id: String(state.activeTripId) }).then(function () {
              toast('行程已删除');
              refresh(0, true);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'save-spot') { saveSpot(); return; }
          if (act === 'reset-spot') {
            state.editingSpotId = 0;
            state.pending = null;
            state.pendingCountry = { country: '', country_code: '' };
            state.geoResults = [];
            render();
            return;
          }
          if (act === 'edit-spot') {
            state.editingSpotId = parseInt(el.getAttribute('data-id'), 10);
            state.geoResults = [];
            render();
            return;
          }
          if (act === 'delete-spot') {
            if (!window.confirm('确定删除这个点位吗？点位上的照片也会一起删除。')) return;
            api(env, 'spot_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('点位已删除');
              refresh(state.activeTripId, true);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'delete-photo') {
            if (!window.confirm('确定删除这张照片吗？')) return;
            api(env, 'photo_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('照片已删除');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'edit-caption') {
            var pid = el.getAttribute('data-id');
            var old = el.getAttribute('data-caption') || '';
            var val = window.prompt('照片说明', old);
            if (val === null) return;
            api(env, 'photo_caption', { id: pid, caption: val }).then(function () {
              toast('说明已保存');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'geo-search') { doGeoSearch(); return; }
          if (act === 'geo-pick') {
            pickGeo(parseInt(el.getAttribute('data-index'), 10));
            return;
          }
          if (act === 'group-add') {
            var gi = root.querySelector('[data-group-input]');
            var gname = gi ? String(gi.value || '').trim() : '';
            if (!gname) { toast('请填写分组名称', 'error'); return; }
            api(env, 'group_save', { name: gname }).then(function () {
              toast('分组已创建');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'group-delete') {
            if (!window.confirm('确定删除这个分组吗？里面的行程会变成未分组。')) return;
            api(env, 'group_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('分组已删除');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'add-link') {
            var sid = el.getAttribute('data-spot-id');
            var card = root.querySelector('.lstm-edit-spot[data-spot-card="' + sid + '"]');
            if (!card) return;
            var kindEl = card.querySelector('[data-link-kind]');
            var titleEl = card.querySelector('[data-link-title]');
            var urlEl = card.querySelector('[data-link-url]');
            var lkind = kindEl ? kindEl.value : 'link';
            var ltitle = titleEl ? String(titleEl.value || '').trim() : '';
            var lurl = urlEl ? String(urlEl.value || '').trim() : '';
            if (!ltitle) { toast('请填写标题', 'error'); return; }
            if (!lurl) { toast('请填写链接地址', 'error'); return; }
            api(env, 'link_add', { spot_id: sid, kind: lkind, title: ltitle, url: lurl }).then(function () {
              toast('已添加');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'delete-link') {
            api(env, 'link_delete', { id: el.getAttribute('data-id') }).then(function () {
              toast('已删除');
              refresh(state.activeTripId, false);
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
          if (act === 'save-password') {
            var pi = root.querySelector('[data-pw-input]');
            var pv = pi ? String(pi.value || '') : '';
            api(env, 'password_set', { password: pv }).then(function (res) {
              if (pi) pi.value = '';
              toast(pv ? '访问密码已设置' : '已取消访问密码');
            }).catch(function (err) { toast(err.message, 'error'); });
            return;
          }
        },
        change: function (e, el) {
          if (el && el.name === 'trip_group') {
            if (!state.tripDraft) {
              var t0 = activeTrip() || {};
              state.tripDraft = {
                title: t0.title || '', summary: t0.summary || '',
                start_date: t0.start_date || '', end_date: t0.end_date || '',
                group_id: Number(t0.group_id || 0)
              };
            }
            state.tripDraft.group_id = parseInt(el.value, 10) || 0;
            return;
          }
          if (!el || el.getAttribute('data-action') !== 'upload-photo') {
            if (el && el.getAttribute('data-action') === 'import-track') {
              var importFile = el.files && el.files[0];
              if (!importFile) return;
              var reader = new FileReader();
              reader.onload = function () {
                var imported = [];
                var perr = '';
                try { imported = parseTrackFile(importFile.name, String(reader.result || '')); } catch (err) { perr = err.message || '解析失败'; }
                el.value = '';
                if (!imported.length) { toast(perr || '没有解析到可导入的点位', 'error'); return; }
                var title = importFile.name.replace(/\.[^.]+$/, '').slice(0, 80) || '导入的行程';
                var dates = imported.map(function (x) { return x.visited_on || ''; }).filter(function (x) { return !!x; }).sort();
                api(env, 'trip_import', {
                  title: title,
                  summary: '从 ' + importFile.name + ' 导入',
                  start_date: dates.length ? dates[0] : '',
                  end_date: dates.length ? dates[dates.length - 1] : '',
                  spots: JSON.stringify(imported)
                }).then(function (res) {
                  toast('已导入 ' + imported.length + ' 个点位');
                  refresh((res && res.id) || 0, true);
                }).catch(function (err) { toast(err.message, 'error'); });
              };
              reader.onerror = function () { el.value = ''; toast('读取文件失败', 'error'); };
              reader.readAsText(importFile);
            }
            return;
          }
          var spotId = el.getAttribute('data-spot-id');
          var files = Array.prototype.slice.call(el.files || []);
          if (!files.length) return;
          var chain = Promise.resolve();
          var okCount = 0;
          var firstErr = null;
          files.forEach(function (file) {
            chain = chain.then(function () {
              return uploadFile(env, 'photo_add', { spot_id: spotId, file: file }).then(function () {
                okCount++;
              }).catch(function (err) {
                if (!firstErr) firstErr = err;
              });
            });
          });
          chain.then(function () {
            el.value = '';
            if (okCount) toast('已上传 ' + okCount + ' 张照片');
            if (firstErr) toast(firstErr.message, 'error');
            refresh(state.activeTripId, false);
          });
        },
        input: function (e, el) {
          if (!el || !el.name) return;
          if (el.name.indexOf('trip_') === 0) {
            if (!state.tripDraft) {
              var t = activeTrip() || {};
              state.tripDraft = {
                title: t.title || '', summary: t.summary || '',
                start_date: t.start_date || '', end_date: t.end_date || '',
                group_id: Number(t.group_id || 0)
              };
            }
            if (el.name === 'trip_title') state.tripDraft.title = el.value;
            else if (el.name === 'trip_summary') state.tripDraft.summary = el.value;
            else if (el.name === 'trip_start') state.tripDraft.start_date = el.value;
            else if (el.name === 'trip_end') state.tripDraft.end_date = el.value;
          }
        },
        keydown: function (e, el) {
          if (e.key !== 'Enter') return;
          if (el && el.matches && el.matches('[data-geo-input]')) {
            e.preventDefault();
            doGeoSearch();
          }
        },
        mapClick: function (e) {
          var lat = e.lngLat.lat;
          var lng = e.lngLat.lng;
          state.editingSpotId = 0;
          state.pending = { lat: lat, lng: lng };
          state.pendingCountry = { country: '', country_code: '' };
          var titleEl = root.querySelector('[data-spot-form-title]');
          if (titleEl) titleEl.textContent = '添加点位';
          var pf = function (n) { return root.querySelector('[name="' + n + '"]'); };
          if (pf('spot_name')) pf('spot_name').value = '';
          if (pf('spot_date')) pf('spot_date').value = '';
          if (pf('spot_note')) pf('spot_note').value = '';
          if (pf('spot_mode')) pf('spot_mode').value = 'cycling';
          setPendingMarker();
          updateCoordText();
          var nameInput = root.querySelector('[name="spot_name"]');
          if (nameInput && !nameInput.value.trim()) {
            nameInput.placeholder = '正在识别地名…';
            api(env, 'reverse_geocode', { lat: String(lat), lng: String(lng) }).then(function (res) {
              if (state.disposed) return;
              if (state.pending && Math.abs(state.pending.lat - lat) < 1e-9 && Math.abs(state.pending.lng - lng) < 1e-9) {
                state.pendingCountry = { country: res.country || '', country_code: res.country_code || '' };
              }
              var cur = root.querySelector('[name="spot_name"]');
              if (cur && !cur.value.trim() && state.pending && Math.abs(state.pending.lat - lat) < 1e-9 && Math.abs(state.pending.lng - lng) < 1e-9) {
                if (res.name) cur.value = res.name;
              }
              if (cur) cur.placeholder = '如：墨尔本';
            }).catch(function () {
              var cur = root.querySelector('[name="spot_name"]');
              if (cur) cur.placeholder = '如：墨尔本';
            });
          }
          var dateInput = root.querySelector('[name="spot_date"]');
          var curTrip = activeTrip();
          if (dateInput && !dateInput.value && curTrip && curTrip.start_date) dateInput.value = curTrip.start_date;
          focusSpotForm(true);
        },
        spotClick: function (spot) {
          if (!spot) return;
          state.editingSpotId = spot.id;
          state.geoResults = [];
          fillSpotForm(activeTrip());
        }
      });

      return refresh(0, true);
    });
  }

  function launch(env) {
    var root = env.container;
    var disposed = false;
    var map = null;
    var renderSeq = 0;
    var handler = { click: null, change: null, input: null, keydown: null };
    var currentRouteName = '';
    var hoverTarget = null;
    var feedFocusEl = null;
    var lightboxEl = null;
    var lightboxItems = [];
    var lightboxIndex = 0;
    var siteName = 'LightSNS';
    var savedStyleId = 'satellite';
    try {
      var savedStyle = localStorage.getItem('lstm_map_style_v2');
      if (savedStyle && mapStyleById(savedStyle)) savedStyleId = savedStyle;
      else if (localStorage.getItem('lstm_base_style_v1') === 'light') savedStyleId = 'travelmap';
    } catch (e) {}
    env.lstmStyleId = savedStyleId;

    function patchSiteRouter() {
      try {
        if (window.LS && LS.router && typeof LS.router._onPopState === 'function' && !LS.router.__lstmPatched) {
          var orig = LS.router._onPopState;
          LS.router._onPopState = function (e) {
            var p = location.pathname || '';
            if (/^\/travel(\/|$)/.test(p)) return;
            return orig.apply(this, arguments);
          };
          LS.router.__lstmPatched = true;
        }
      } catch (e) {}
    }

    root.classList.add('lstm-root');
    patchSiteRouter();
    var narrowNow = function () { return env.mobile || isNarrow(); };
    if (narrowNow()) root.classList.add('lstm--mobile');
    if (!env.mobile) loadCss(env.asset + 'module.css');
    root.innerHTML = '<div data-doc></div>' +
      '<div class="lstm-stage" data-stage>' +
      '<div class="lstm-map" data-lstm-map></div>' +
      '<div class="lstm-overlays" data-overlays></div>' +
      '<button type="button" class="lstm-style-toggle" data-action="toggle-style">地图样式</button>' +
      '<div class="lstm-style-menu" data-style-menu hidden>' + MAP_STYLES.map(function (s) {
        return '<button type="button" class="lstm-style-item' + (s.id === env.lstmStyleId ? ' is-active' : '') + '" data-action="set-style" data-style-id="' + s.id + '" style="--sw:' + s.swatch + '"><span class="lstm-style-swatch"></span><span class="lstm-style-name">' + esc(s.name) + '</span></button>';
      }).join('') + '</div>' +
      '</div>';

    var styleToggleEl = root.querySelector('.lstm-style-toggle');
    var styleMenuEl = root.querySelector('[data-style-menu]');
    function setStyleMenuOpen(open) {
      if (!styleMenuEl) return;
      styleMenuEl.hidden = !open;
    }
    function markStyleMenu() {
      if (!styleMenuEl) return;
      Array.prototype.forEach.call(styleMenuEl.querySelectorAll('.lstm-style-item'), function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-style-id') === env.lstmStyleId);
      });
    }
    function applyMapStyle(id) {
      var def = mapStyleById(id);
      if (!def || !map || map.__lstmSwitching) return;
      setStyleMenuOpen(false);
      if (env.lstmStyleId === def.id) return;
      env.lstmStyleId = def.id;
      try { localStorage.setItem('lstm_map_style_v2', def.id); localStorage.removeItem('lstm_base_style_v1'); } catch (e) {}
      markStyleMenu();
      try {
        map.__lstmSwitching = true;
        var done = false;
        map.once('style.load', function () {
          if (done) return;
          done = true;
          map.__lstmSwitching = false;
          try { renderPage(parseRoute()); } catch (e) {}
        });
        map.setStyle(env.asset + def.file);
        setTimeout(function () { if (!done) { done = true; map.__lstmSwitching = false; } }, 5000);
      } catch (e) { map.__lstmSwitching = false; }
    }

    var docEl = root.querySelector('[data-doc]');
    var overlaysEl = root.querySelector('[data-overlays]');
    var mapEl = root.querySelector('[data-lstm-map]');
    var sheetObserver = null;

    function bindSheet(sheet, handle) {
      var offsets = null;
      var state = 'closed';
      var y = 0;
      var drag = null;
      function calc() {
        var vh = window.innerHeight || 800;
        return { expanded: 12, default: Math.max(80, vh - Math.round(vh * 0.4)), closed: Math.max(80, vh - 84), vh: vh };
      }
      function apply(nextY, animate) {
        y = nextY;
        sheet.style.transition = animate === false ? 'none' : '';
        sheet.style.setProperty('--sheet-y', Math.round(nextY) + 'px');
      }
      function setState(st, animate) {
        state = st;
        sheet.setAttribute('data-sheet-state', st);
        offsets = calc();
        apply(offsets[st], animate);
      }
      offsets = calc();
      sheet.__syncSheet = function () {
        offsets = calc();
        apply(offsets[state], false);
      };
      function startDrag(clientY) {
        offsets = calc();
        drag = { startY: clientY, start: y, lastY: clientY, lastT: Date.now(), vy: 0 };
        sheet.classList.add('is-dragging');
      }
      function moveDrag(clientY) {
        if (!drag) return;
        var dy = clientY - drag.startY;
        var now = Date.now();
        if (now - drag.lastT > 0) drag.vy = (clientY - drag.lastY) / (now - drag.lastT);
        drag.lastY = clientY;
        drag.lastT = now;
        var next = Math.max(offsets.expanded, Math.min(offsets.closed, drag.start + dy));
        apply(next, false);
      }
      function end() {
        if (!drag) return;
        var d = drag;
        drag = null;
        sheet.classList.remove('is-dragging');
        var projected = y + d.vy * 120;
        var pts = [offsets.expanded, offsets.default, offsets.closed];
        var best = pts[0];
        var bd = Math.abs(projected - pts[0]);
        for (var i = 1; i < pts.length; i++) {
          var dd = Math.abs(projected - pts[i]);
          if (dd < bd) { bd = dd; best = pts[i]; }
        }
        var st = best === offsets.expanded ? 'expanded' : (best === offsets.closed ? 'closed' : 'default');
        setState(st, true);
      }
      handle.addEventListener('click', function () {
        if (handle.__moved) { handle.__moved = false; return; }
        if (state === 'closed') setState('default', true);
        else if (state === 'expanded') setState('default', true);
        else setState('closed', true);
      });
      handle.addEventListener('pointerdown', function (e) {
        startDrag(e.clientY);
        handle.__moved = false;
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      handle.addEventListener('pointermove', function (e) {
        if (!drag) return;
        if (Math.abs(e.clientY - drag.startY) > 6) handle.__moved = true;
        moveDrag(e.clientY);
      });
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
      var touch = null;
      sheet.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) { touch = null; return; }
        if (e.target.closest('.lstm-sheet-handle')) return;
        var t = e.touches[0];
        var scroller = sheet.classList.contains('lstm-sidebar') ? sheet.querySelector('.lstm-sidebar-list') : sheet;
        touch = { x: t.clientX, y: t.clientY, axis: null, scroller: scroller };
      }, { passive: true });
      sheet.addEventListener('touchmove', function (e) {
        if (!touch || e.touches.length !== 1) return;
        var t = e.touches[0];
        var dx = t.clientX - touch.x;
        var dy = t.clientY - touch.y;
        if (!touch.axis) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { touch.axis = 'x'; return; }
          if (Math.abs(dy) < 8) return;
          var sc = touch.scroller;
          var atTop = !sc || sc.scrollTop <= 0;
          if (state === 'expanded' && !(atTop && dy > 0)) { touch.axis = 'scroll'; return; }
          if (state === 'default' && !atTop) { touch.axis = 'scroll'; return; }
          touch.axis = 'sheet';
          startDrag(touch.y);
        }
        if (touch.axis !== 'sheet') return;
        e.preventDefault();
        moveDrag(t.clientY);
      }, { passive: false });
      function touchEnd() {
        if (!touch) return;
        var t = touch;
        touch = null;
        if (t.axis === 'sheet') end();
      }
      sheet.addEventListener('touchend', touchEnd);
      sheet.addEventListener('touchcancel', touchEnd);
      apply(offsets.closed, false);
      sheet.setAttribute('data-sheet-state', 'closed');
      if (window.__lstmSheetInstant) {
        window.__lstmSheetInstant = false;
        state = 'default';
        sheet.setAttribute('data-sheet-state', 'default');
        apply(offsets.default, false);
        return;
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { setState('default', true); });
      });
    }

    function decorateSheets() {
      if (!overlaysEl) return;
      if (!root.classList.contains('lstm--mobile')) return;
      var sheets = overlaysEl.querySelectorAll('.lstm-sidebar, .lstm-spot-panel, .lstm-profile-about');
      Array.prototype.forEach.call(sheets, function (sheet) {
        sheet.classList.add('lstm-sheet');
        var handle = sheet.querySelector(':scope > .lstm-sheet-handle');
        if (!handle) {
          handle = document.createElement('div');
          handle.className = 'lstm-sheet-handle';
          handle.innerHTML = '<span></span>';
          sheet.insertBefore(handle, sheet.firstChild);
          bindSheet(sheet, handle);
        }
      });
    }

    if (window.MutationObserver && overlaysEl) {
      sheetObserver = new MutationObserver(function () { decorateSheets(); });
      sheetObserver.observe(overlaysEl, { childList: true });
    }
    function onResize() {
      root.classList.toggle('lstm--mobile', narrowNow());
      if (!root.classList.contains('lstm--mobile') && overlaysEl) {
        Array.prototype.forEach.call(overlaysEl.querySelectorAll('.lstm-sheet'), function (sheet) {
          sheet.classList.remove('lstm-sheet');
          sheet.style.transform = '';
          sheet.style.removeProperty('--sheet-y');
          sheet.style.removeProperty('--sheet-x');
          sheet.style.transition = '';
          sheet.removeAttribute('data-sheet-state');
        });
      }
      decorateSheets();
      if (overlaysEl) {
        Array.prototype.forEach.call(overlaysEl.querySelectorAll('.lstm-sheet'), function (sheet) {
          if (sheet.__syncSheet) sheet.__syncSheet();
        });
      }
      if (map) { try { map.resize(); } catch (e) {} }
    }
    window.addEventListener('resize', onResize);

    function ensureMap() {
      if (map) return map;
      if (!window.maplibregl) {
        if (mapEl && !mapEl.querySelector('.lstm-map-fail')) {
          mapEl.innerHTML = '<div class="lstm-map-fail">地图引擎加载失败，请刷新重试</div>';
        }
        return null;
      }
      try {
        map = createMap(mapEl, env, function () { if (!disposed) renderPage(parseRoute()); });
        setupGlobeGlow(map, mapEl);
        map.on('click', onMapClick);
        map.on('mousemove', 'lstm-lines-hit', function (e) {
          if (!e.features || !e.features.length) return;
          var lid = e.features[0].id != null ? e.features[0].id : e.features[0].properties.id;
          if (map.__lstmLineHover === lid) return;
          if (map.__lstmLineHover != null) {
            try { map.setFeatureState({ source: 'lstm-lines', id: map.__lstmLineHover }, { hover: false }); } catch (err) {}
          }
          map.__lstmLineHover = lid;
          try { map.setFeatureState({ source: 'lstm-lines', id: lid }, { hover: true }); } catch (err) {}
          if (map.getCanvas) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'lstm-lines-hit', function () {
          if (map.__lstmLineHover != null) {
            try { map.setFeatureState({ source: 'lstm-lines', id: map.__lstmLineHover }, { hover: false }); } catch (err) {}
          }
          map.__lstmLineHover = null;
          if (map.getCanvas) map.getCanvas().style.cursor = '';
        });
        map.on('mousemove', 'lstm-points', function (e) {
          if (!e.features || !e.features.length) return;
          var fid = e.features[0].id != null ? e.features[0].id : Number(e.features[0].properties.id);
          if (map.__lstmPointHover === fid) return;
          if (map.__lstmPointHover != null) {
            try { map.setFeatureState({ source: 'lstm-points', id: map.__lstmPointHover }, { hover: false }); } catch (err) {}
          }
          map.__lstmPointHover = fid;
          try { map.setFeatureState({ source: 'lstm-points', id: fid }, { hover: true }); } catch (err) {}
          if (map.getCanvas) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'lstm-points', function () {
          if (map.__lstmPointHover != null) {
            try { map.setFeatureState({ source: 'lstm-points', id: map.__lstmPointHover }, { hover: false }); } catch (err) {}
          }
          map.__lstmPointHover = null;
          if (map.getCanvas) map.getCanvas().style.cursor = '';
        });
        window.__lstmMap = map;
      } catch (e) {
        map = null;
        if (mapEl) mapEl.innerHTML = '<div class="lstm-map-fail">当前浏览器不支持 WebGL，地图无法显示</div>';
      }
      return map;
    }

    function whenMap(fn) {
      if (!map) return;
      var mySeq = renderSeq;
      var done = false;
      function run() {
        if (done || !map || disposed || mySeq !== renderSeq) return;
        done = true;
        try { fn(map); } catch (e) { if (window.console) console.error('lstm map draw', e); }
      }
      try {
        if ((map.isStyleLoaded && map.isStyleLoaded()) || (map.loaded && map.loaded()) || (map.getLayer && (map.getLayer('esri-imagery-layer') || map.getLayer('water')))) { run(); return; }
      } catch (e) {}
      try {
        map.once('style.load', run);
        map.once('styledata', run);
        map.once('load', run);
        map.once('idle', run);
      } catch (e) {}
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (done || disposed || !map || mySeq !== renderSeq) { clearInterval(timer); return; }
        try {
          if (tries > 50 || (map.isStyleLoaded && map.isStyleLoaded()) || (map.loaded && map.loaded())) { clearInterval(timer); run(); }
        } catch (e) {}
      }, 200);
    }

    function openSpotPopup(spot) {
      if (!map || !spot) return;
      if (!isNarrow()) return;
      try {
        if (map.__lstmPopup) map.__lstmPopup.remove();
      } catch (e) {}
      var popup = new maplibregl.Popup({ offset: 14, maxWidth: '260px', closeButton: true })
        .setLngLat([Number(spot.lng), Number(spot.lat)])
        .setHTML(popupHtml(spot))
        .addTo(map);
      map.__lstmPopup = popup;
    }

    function clearFeedFocus() {
      if (feedFocusEl) {
        try { feedFocusEl.classList.remove('is-feed-focus'); } catch (e) {}
        feedFocusEl = null;
      }
    }

    function focusFeedNode(tripId, spotId) {
      clearFeedFocus();
      var el = null;
      if (spotId) el = root.querySelector('.lstm-spot-item[data-spot-card="' + Number(spotId) + '"]');
      if (!el && tripId) el = root.querySelector('.lstm-trip-item[data-trip-id="' + Number(tripId) + '"]');
      if (!el && tripId) {
        var groups = root.querySelectorAll('.lstm-trip-item[data-trip-ids]');
        for (var i = 0; i < groups.length; i++) {
          var ids = String(groups[i].getAttribute('data-trip-ids') || '').split(',');
          if (ids.indexOf(String(Number(tripId))) >= 0) { el = groups[i]; break; }
        }
      }
      if (!el) return;
      feedFocusEl = el;
      el.classList.add('is-feed-focus');
      var sc = el.closest ? el.closest('.lstm-sidebar-list') : null;
      if (sc) {
        var tr = el.getBoundingClientRect();
        var sr = sc.getBoundingClientRect();
        var target = sc.scrollTop + (tr.top - sr.top) - (sc.clientHeight / 2) + (tr.height / 2);
        try { sc.scrollTo({ top: Math.max(0, target), behavior: 'smooth' }); } catch (e) { sc.scrollTop = Math.max(0, target); }
      } else if (el.scrollIntoView) {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
    }

    function clearLineSelection() {
      clearFeedFocus();
      if (!map || !map.__lstmLines) return;
      map.__lstmLines.forEach(function (f) {
        try { map.setFeatureState({ source: 'lstm-lines', id: f.id }, { selected: false }); } catch (e) {}
      });
    }

    function selectSingleLine(lineId) {
      clearLineSelection();
      if (!map || !map.__lstmLines) return;
      var id = Number(lineId);
      var found = false;
      map.__lstmLines.forEach(function (f) {
        if (Number(f.id) === id) found = true;
      });
      if (!found) return;
      try { map.setFeatureState({ source: 'lstm-lines', id: id }, { selected: true }); } catch (e) {}
    }

    function selectTripLines(tripId) {
      clearLineSelection();
      if (!map || !map.__lstmLines) return;
      map.__lstmLines.forEach(function (f) {
        var p = f.properties || {};
        if (Number(p.trip_id) === Number(tripId)) {
          try { map.setFeatureState({ source: 'lstm-lines', id: f.id }, { selected: true }); } catch (e) {}
        }
      });
    }

    function selectSpotLines(spotId) {
      clearLineSelection();
      if (!map || !map.__lstmLines) return;
      var sid = Number(spotId);
      var incoming = [];
      var outgoing = [];
      map.__lstmLines.forEach(function (f) {
        var p = f.properties || {};
        if (Number(p.to) === sid) incoming.push(f);
        else if (Number(p.from) === sid) outgoing.push(f);
      });
      var use = incoming.length ? incoming : outgoing;
      use.forEach(function (f) {
        try { map.setFeatureState({ source: 'lstm-lines', id: f.id }, { selected: true }); } catch (e) {}
      });
    }

    function onMapClick(e) {
      if (map) {
        var feats = [];
        try { feats = map.queryRenderedFeatures(e.point, { layers: ['lstm-points'] }); } catch (err) { feats = []; }
        if (feats && feats.length) {
          var fid = feats[0].properties.id;
          var pprops = feats[0].properties || {};
          var spot = map.__lstmSpots && map.__lstmSpots[fid];
          if (spot) {
            if (handler.spotClick) handler.spotClick(spot);
            else {
              selectSpotLines(spot.id);
              focusFeedNode(pprops.trip_id, spot.id);
              openSpotPopup(spot);
            }
            return;
          }
        }
        if (currentRouteName !== 'manage') {
          var lineFeats = [];
          try { lineFeats = map.queryRenderedFeatures(e.point, { layers: ['lstm-lines-hit'] }); } catch (err) { lineFeats = []; }
          if (lineFeats && lineFeats.length) {
            var lprops = lineFeats[0].properties || {};
            var toId = Number(lprops.to);
            var lineTripId = Number(lprops.trip_id);
            if (currentRouteName === 'trip' || currentRouteName === 'spot') {
              var curM = location.pathname.match(/\/travel\/spot\/(\d+)/);
              var curSpotId = curM ? Number(curM[1]) : 0;
              if (toId && toId !== curSpotId) {
                navigate(env, '/travel/spot/' + toId);
              } else {
                selectSingleLine(lineFeats[0].id != null ? lineFeats[0].id : lprops.id);
              }
              return;
            }
            if (lineTripId) {
              window.__lstmPendingLineFocus = { tripId: lineTripId, spotId: toId };
              navigate(env, '/travel/trip/' + lineTripId);
              return;
            }
            selectSingleLine(lineFeats[0].id != null ? lineFeats[0].id : lprops.id);
            focusFeedNode(lprops.trip_id, lprops.to);
            return;
          }
          clearLineSelection();
        }
      }
      if (handler.mapClick) handler.mapClick(e);
    }

    function clearActiveSpotLabel() {
      if (!map) return;
      try {
        if (map.__lstmActiveMarker) {
          map.__lstmActiveMarker.remove();
          map.__lstmActiveMarker = null;
        }
      } catch (e) { map.__lstmActiveMarker = null; }
    }

    function setActiveSpotLabel(spot) {
      if (!map || !spot || !maplibregl.Marker) return;
      clearActiveSpotLabel();
      try {
        var el = document.createElement('div');
        el.className = 'lstm-active-spot-label';
        el.textContent = spot.name || '';
        var marker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -12] })
          .setLngLat([Number(spot.lng), Number(spot.lat)])
          .addTo(map);
        map.__lstmActiveMarker = marker;
      } catch (e) {}
    }

    function clearMap() {
      if (!map) return;
      try {
        if (map.__lstmPopup) {
          map.__lstmPopup.remove();
          map.__lstmPopup = null;
        }
      } catch (e) {}
      clearActiveSpotLabel();
      map.__lstmSpots = {};
      map.__lstmLines = [];
      map.__lstmTrips = [];
      map.__lstmLineHover = null;
      map.__lstmPointHover = null;
      if (map.getCanvas) { try { map.getCanvas().style.cursor = ''; } catch (e) {} }
      var style = map.getStyle ? map.getStyle() : null;
      if (!style) return;
      (style.layers || []).slice().forEach(function (l) {
        if (l.id && l.id.indexOf('lstm-') === 0 && l.id !== 'lstm-landcover' && l.id.indexOf('lstm-bathy-') !== 0 && l.id.indexOf('lstm-graticules') !== 0) {
          try { map.removeLayer(l.id); } catch (e) {}
        }
      });
      var sources = style.sources || {};
      Object.keys(sources).forEach(function (sid) {
        if (sid.indexOf('lstm-') === 0 && sid !== 'lstm-bathymetry' && sid !== 'lstm-graticules' && sid !== 'lstm-landcover') {
          try { map.removeSource(sid); } catch (e) {}
        }
      });
    }

    function go(path) {
      if (!/^\/travel(\/|$)/.test(path)) {
        location.href = fullPath(path);
        return;
      }
      if (window.history && window.history.pushState) {
        var st = { lstm: true };
        try {
          if (window.History && History.prototype && History.prototype.pushState) {
            History.prototype.pushState.call(window.history, st, '', fullPath(path));
          } else {
            window.history.pushState(st, '', fullPath(path));
          }
        } catch (e) {
          window.history.pushState(st, '', fullPath(path));
        }
        renderPage(parseRoute());
      } else {
        location.href = fullPath(path);
      }
    }
    env.navigate = go;

    var launcher = {
      setHandler: function (h) { handler = h || { click: null, change: null, input: null, keydown: null, mapClick: null }; },
      reload: function () { renderPage(parseRoute()); },
      openLightbox: function (items, index) { openLightbox(items, index); },
      getMap: function () { return ensureMap(); },
      whenMap: whenMap,
      clearMap: clearMap,
      openSpotPopup: openSpotPopup,
      setActiveSpotLabel: setActiveSpotLabel,
      getRenderSeq: function () { return renderSeq; },
      overlays: overlaysEl,
      doc: docEl,
      selectTripLines: selectTripLines,
      selectSpotLines: selectSpotLines,
      selectSingleLine: selectSingleLine,
      clearLineSelection: clearLineSelection,
      focusFeedNode: focusFeedNode,
      setTitle: function (t) { if (t) document.title = t; },
      siteName: function () { return siteName; }
    };

    function showLightboxItem() {
      if (!lightboxEl) return;
      var item = lightboxItems[lightboxIndex];
      if (!item) return;
      lightboxEl.querySelector('img').src = item.url;
      var cap = lightboxEl.querySelector('.lstm-lightbox-cap');
      cap.textContent = item.caption || '';
      cap.style.display = item.caption ? '' : 'none';
      var counter = lightboxEl.querySelector('.lstm-lightbox-count');
      if (counter) {
        counter.textContent = lightboxItems.length > 1 ? (lightboxIndex + 1) + ' / ' + lightboxItems.length : '';
        counter.style.display = lightboxItems.length > 1 ? '' : 'none';
      }
      var nav = lightboxEl.querySelectorAll('.lstm-lightbox-nav');
      Array.prototype.forEach.call(nav, function (b) { b.style.display = lightboxItems.length > 1 ? '' : 'none'; });
    }

    function stepLightbox(delta) {
      if (lightboxItems.length < 2) return;
      lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
      showLightboxItem();
    }

    function openLightbox(items, index) {
      if (!items || !items.length) return;
      lightboxItems = items;
      lightboxIndex = index || 0;
      if (!lightboxEl) {
        lightboxEl = document.createElement('div');
        lightboxEl.className = 'lstm-lightbox';
        lightboxEl.innerHTML = '<div class="lstm-lightbox-inner"><img alt=""><div class="lstm-lightbox-cap"></div><div class="lstm-lightbox-count"></div></div>' +
          '<button type="button" class="lstm-lightbox-nav is-prev" aria-label="上一张">‹</button>' +
          '<button type="button" class="lstm-lightbox-nav is-next" aria-label="下一张">›</button>' +
          '<button type="button" class="lstm-lightbox-close" aria-label="关闭">×</button>';
        root.appendChild(lightboxEl);
        lightboxEl.addEventListener('click', function (event) {
          if (event.target.closest('.lstm-lightbox-inner')) return;
          if (event.target.closest('.is-prev')) { stepLightbox(-1); return; }
          if (event.target.closest('.is-next')) { stepLightbox(1); return; }
          closeLightbox();
        });
        var touchX = null;
        lightboxEl.addEventListener('touchstart', function (ev) {
          if (ev.touches && ev.touches.length) touchX = ev.touches[0].clientX;
        }, { passive: true });
        lightboxEl.addEventListener('touchend', function (ev) {
          if (touchX == null) return;
          var t = ev.changedTouches && ev.changedTouches[0];
          if (!t) return;
          var dx = t.clientX - touchX;
          touchX = null;
          if (Math.abs(dx) > 40) stepLightbox(dx < 0 ? 1 : -1);
        });
      }
      showLightboxItem();
      lightboxEl.classList.add('is-open');
    }

    function closeLightbox() {
      if (lightboxEl) {
        lightboxEl.classList.remove('is-open');
        var img = lightboxEl.querySelector('img');
        if (img) img.removeAttribute('src');
      }
    }

    function openPhotoFromEl(el) {
      var items = [];
      var gallery = el.closest('[data-photos]');
      if (gallery) {
        try { items = JSON.parse(gallery.getAttribute('data-photos') || '[]') || []; } catch (err) { items = []; }
      }
      if (!items.length) {
        var holder = el.closest('.lstm-photo-row, .lstm-photo-edit-row');
        if (holder) {
          Array.prototype.forEach.call(holder.querySelectorAll('[data-action="view-photo"]'), function (b) {
            items.push({ url: b.getAttribute('data-url'), caption: b.getAttribute('data-caption') || '' });
          });
        }
      }
      var idx = 0;
      var clickedUrl = el.getAttribute('data-url');
      for (var i = 0; i < items.length; i++) { if (items[i].url === clickedUrl) { idx = i; break; } }
      if (!items.length) items.push({ url: clickedUrl, caption: el.getAttribute('data-caption') || '' });
      openLightbox(items, idx);
    }

    function onCaptureClick(event) {
      if (!root.contains(event.target)) return;
      var el = event.target.closest('[data-action]');
      if (el) {
        var act = el.getAttribute('data-action');
        if (act === 'login') { event.preventDefault(); event.stopPropagation(); goLogin(env); return; }
        if (act === 'go-back') { event.preventDefault(); event.stopPropagation(); goBack(env, el.getAttribute('data-fallback')); return; }
        if (act === 'view-photo') { event.preventDefault(); event.stopPropagation(); openPhotoFromEl(el); return; }
      }
      var nav = event.target.closest('[data-nav]');
      if (nav) {
        event.preventDefault();
        event.stopPropagation();
        navigate(env, nav.getAttribute('data-nav'));
      }
    }

    function onClick(event) {
      if (styleMenuEl && !styleMenuEl.hidden && !(event.target.closest && event.target.closest('.lstm-style-menu, .lstm-style-toggle'))) {
        styleMenuEl.hidden = true;
      }
      var el = event.target.closest('[data-action]');
      if (el) {
        var act = el.getAttribute('data-action');
        if (act === 'login') { goLogin(env); return; }
        if (act === 'go-back') { event.preventDefault(); goBack(env, el.getAttribute('data-fallback')); return; }
        if (act === 'view-photo') { event.preventDefault(); openPhotoFromEl(el); return; }
        if (act === 'toggle-style') { setStyleMenuOpen(styleMenuEl ? styleMenuEl.hidden : false); return; }
        if (act === 'set-style') { applyMapStyle(el.getAttribute('data-style-id')); return; }
      }
      var nav = event.target.closest('[data-nav]');
      if (nav) {
        event.preventDefault();
        event.stopPropagation();
        navigate(env, nav.getAttribute('data-nav'));
        return;
      }
      if (handler.click) handler.click(event, el);
    }

    function onChange(event) {
      var el = event.target.closest('[data-action]') || event.target;
      if (handler.change) handler.change(event, el);
    }

    function onInput(event) {
      var el = event.target.closest('[name]');
      if (handler.input) handler.input(event, el);
    }

    function onKeydown(event) {
      if (event.key === 'Escape') closeLightbox();
      if (lightboxEl && lightboxEl.classList.contains('is-open')) {
        if (event.key === 'ArrowLeft') { stepLightbox(-1); return; }
        if (event.key === 'ArrowRight') { stepLightbox(1); return; }
      }
      var el = event.target;
      if (handler.keydown) handler.keydown(event, el);
    }

    function onPopState(event) {
      if (disposed) return;
      if (/\/travel(\/|$)/.test(location.pathname)) {
        renderPage(parseRoute());
      } else {
        location.reload();
      }
    }

    root.addEventListener('click', onClick);
    root.addEventListener('mouseover', onRootMouseOver);
    root.addEventListener('mouseout', onRootMouseOut);
    window.addEventListener('click', onCaptureClick, true);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', onKeydown);
    window.addEventListener('popstate', onPopState);

    function onRootMouseOver(ev) {
      if (isNarrow() || currentRouteName === 'manage') return;
      var item = ev.target && ev.target.closest ? ev.target.closest('.lstm-trip-item[data-trip-id], .lstm-spot-item[data-spot-card]') : null;
      if (!item || item === hoverTarget) return;
      hoverTarget = item;
      if (item.classList.contains('lstm-trip-item')) selectTripLines(parseInt(item.getAttribute('data-trip-id'), 10));
      else selectSpotLines(parseInt(item.getAttribute('data-spot-card'), 10));
    }

    function onRootMouseOut(ev) {
      if (isNarrow() || currentRouteName === 'manage') return;
      var item = ev.target && ev.target.closest ? ev.target.closest('.lstm-trip-item[data-trip-id], .lstm-spot-item[data-spot-card]') : null;
      if (!item || item !== hoverTarget) return;
      if (ev.relatedTarget && item.contains(ev.relatedTarget)) return;
      hoverTarget = null;
      clearLineSelection();
    }

    function renderPage(routeInfo) {
      if (disposed) return;
      renderSeq++;
      handler = { click: null, change: null, input: null, keydown: null };
      currentRouteName = routeInfo.name;
      hoverTarget = null;
      closeLightbox();
      var isDoc = false;
      root.classList.toggle('lstm-doc', isDoc);
      root.classList.toggle('lstm-full', !isDoc);
      root.classList.toggle('lstm-wide-panel', routeInfo.name === 'spot');
      root.classList.toggle('lstm--mng', routeInfo.name === 'manage');
      if (!env.mobile) document.body.classList.toggle('lstm-immersive', !isDoc);
      docEl.innerHTML = '';
      if (isDoc) {
        overlaysEl.innerHTML = '';
      } else {
        clearMap();
        var deferMap = !map && renderSeq === 1 && routeInfo.name === 'spot';
        if (!deferMap && ensureMap()) {
          try { map.resize(); } catch (e) {}
        }
      }
      var task;
      if (routeInfo.name === 'manage') task = renderManage(env, root, launcher);
      else if (routeInfo.name === 'user') task = renderUserMap(env, root, routeInfo.uid, launcher);
      else if (routeInfo.name === 'about') task = renderUserMap(env, root, routeInfo.uid, launcher, { about: true });
      else if (routeInfo.name === 'group') task = renderGroup(env, root, routeInfo.id, launcher);
      else if (routeInfo.name === 'trip') task = renderTrip(env, root, routeInfo.id, launcher);
      else if (routeInfo.name === 'spot') task = renderSpot(env, root, routeInfo.id, launcher);
      else task = renderHome(env, root, launcher);
      Promise.resolve(task).catch(function (err) {
        if (disposed) return;
        root.classList.add('lstm-doc');
        root.classList.remove('lstm-full');
        docEl.innerHTML = errorHtml(err && err.message ? err.message : '加载失败');
      });
    }

    api(env, 'bootstrap', {}).then(function (boot) {
      if (boot && boot.site_name) siteName = boot.site_name;
    }).catch(function () {});

    ensureMapLibre(env).catch(function () { return null; }).then(function () {
      if (disposed) return;
      renderPage(parseRoute());
    });

    var cssReady = env.mobile ? Promise.resolve() : loadCss(env.asset + 'module.css');
    cssReady.then(function () {
      if (disposed) return;
      if (map) { try { map.resize(); } catch (e) {} }
    });

    return {
      leave: function () {
        disposed = true;
        if (!env.mobile) document.body.classList.remove('lstm-immersive');
        window.removeEventListener('resize', onResize);
        window.removeEventListener('click', onCaptureClick, true);
        if (sheetObserver) { try { sheetObserver.disconnect(); } catch (e) {} }
        root.removeEventListener('click', onClick);
        root.removeEventListener('mouseover', onRootMouseOver);
        root.removeEventListener('mouseout', onRootMouseOut);
        root.removeEventListener('change', onChange);
        root.removeEventListener('input', onInput);
        root.removeEventListener('keydown', onKeydown);
        window.removeEventListener('popstate', onPopState);
        if (map) {
          try { if (map.__lstmRo) map.__lstmRo.disconnect(); } catch (e) {}
          try { map.remove(); } catch (e) {}
          map = null;
        }
      },
      show: function () {
        if (map && map.resize) map.resize();
      }
    };
  }

  window.LSTravelMap = { launch: launch };
}());
