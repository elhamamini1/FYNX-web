'use strict';

// Natural Earth 1:110m via the same local TopoJSON as the World page.
// Unit vectors keep the projection continuous through the antimeridian.
const world = require('../../assets/data/world/countries-110m.json');
const radians = Math.PI / 180;
const {sin, cos, hypot, round} = Math;
const {scale, translate} = world.transform;
const arcs = world.arcs.map(deltas => {
  let x = 0, y = 0;
  return deltas.map(([dx, dy]) => {
    const lon = ((x += dx) * scale[0] + translate[0]) * radians;
    const lat = ((y += dy) * scale[1] + translate[1]) * radians;
    return [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
  });
});
const countries = world.objects.countries.geometries.map(geometry => ({
  code:geometry.properties.iso2,
  rings:(geometry.type === 'Polygon' ? [geometry.arcs] : geometry.arcs).flat()
}));

// Coordinates in quarter pixels keep the path data small and shared borders crisp.
const radius = 336;

// Simplify shared arcs in screen space. Keep both endpoints at every horizon
// crossing so that neighbouring polygons still meet at exactly the same place.
function simplify(points, start, end, output) {
  const [x, y] = points[start];
  const dx = points[end][0] - x, dy = points[end][1] - y;
  const squared = dx*dx + dy*dy;
  let farthest = -1, tolerance = 1.45 ** 2;
  for (let i = start + 1; i < end; i++) {
    const a = points[i][0] - x, b = points[i][1] - y;
    const t = squared ? Math.max(0, Math.min(1, (dx*a + dy*b) / squared)) : 0;
    const distance = (a - t*dx)**2 + (b - t*dy)**2;
    if (distance > tolerance) {
      farthest = i;
      tolerance = distance;
    }
  }
  if (farthest < 0) return output.push(points[end]);
  simplify(points, start, farthest, output);
  simplify(points, farthest, end, output);
}

function project(lat, lon) {
  const north = sin(lat), equator = cos(lat), sinLon = sin(lon), cosLon = cos(lon);
  return arcs.map(arc => {
    const points = arc.map(([x, y, z]) => {
      const forward = x * cosLon + y * sinLon;
      return [radius * (y * cosLon - x * sinLon), radius * (forward * north - z * equator),
        forward * equator + z * north];
    });
    const result = [points[0]];
    let start = 0;
    for (let i = 1; i <= points.length; i++) {
      const visible = points[start][2] >= 0;
      if (i < points.length && visible === (points[i][2] >= 0)) continue;
      if (i > start+1) {
        if (visible) simplify(points, start, i-1, result);
        else result.push(points[i-1]);
      }
      if (i < points.length) result.push(points[i]);
      start = i;
    }
    return result;
  });
}

function horizon(a, b) {
  const t = a[2] / (a[2] - b[2]);
  const x = a[0] + t * (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]);
  const factor = radius / hypot(x, y);
  return [x * factor, y * factor];
}

function outline(ids, projected) {
  const ring = [];
  for (const id of ids) {
    const arc = projected[id < 0 ? ~id : id];
    if (id < 0) for (let i = arc.length - 1; i >= 0; i--) ring.push(arc[i]);
    else ring.push(...arc);
  }
  const start = ring.findIndex(p => p[2] >= 0);
  if (start < 0 || ring.length < 3) return '';
  let prev = ring[start], x = round(prev[0]), y = round(prev[1]);
  let path = 'M' + x + ' ' + y, count = 0, next = 'l';
  function line(p, rim = false) {
    const u = round(p[0]), v = round(p[1]), dx = u - x, dy = v - y;
    if (!dx && !dy) return;
    // Join the two ends of an occluded coastline along the globe's rim.
    if (rim && dx*dx + dy*dy > 900) {
      path += 'a336 336 0 0 ' + (x*v > y*u ? 1 : 0) + ' ' + dx + ' ' + dy;
      next = 'l';
    } else {
      path += (next || (dx < 0 ? '' : ' ')) + dx + (dy < 0 ? '' : ' ') + dy;
      next = '';
    }
    count++;
    x = u;
    y = v;
  }
  for (let i = 1; i <= ring.length; i++) {
    const p = ring[(start + i) % ring.length];
    if ((prev[2] >= 0) !== (p[2] >= 0)) line(horizon(prev, p), p[2] >= 0);
    if (p[2] >= 0) line(p);
    prev = p;
  }
  return count >= 3 ? path + 'z' : '';
}

function grid(lat, lon) {
  // A meridian projects to half an ellipse. Parallels may be wholly visible,
  // wholly hidden, or clipped where the projected depth changes sign.
  let path = '';
  for (let i = 0; i < 180; i += 15) {
    const d = i * radians - lon;
    const nx = cos(d), ny = -sin(d)*sin(lat), nz = -sin(d)*cos(lat);
    const angle = Math.atan2(-nx, ny);
    const x = round(radius*cos(angle)*100)/100, y = round(radius*sin(angle)*100)/100;
    path += 'M' + x + ' ' + y + 'A336 ' + round(radius*Math.abs(nz)) + ' ' +
      round(100*angle/radians)/100 + ' 0 ' + (nz < 0 ? 1 : 0) + ' ' + -x + ' ' + -y;
  }
  for (let i = -75; i <= 75; i += 15) {
    const a = i * radians;
    const limit = -Math.tan(a)*Math.tan(lat);
    if (limit >= 1) continue;
    const rx = round(radius*cos(a)), ry = round(radius*cos(a)*Math.abs(sin(lat)));
    const y = round(-radius*sin(a)*cos(lat));
    if (limit <= -1) {
      const arc = 'A' + rx + ' ' + ry + ' 0 0 1 ';
      path += 'M' + -rx + ' ' + y + arc + rx + ' ' + y + arc + -rx + ' ' + y;
    } else {
      const edge = round(radius*cos(a)*Math.sqrt(1-limit*limit));
      const at = round(radius*(cos(a)*sin(lat)*limit - sin(a)*cos(lat)));
      path += 'M' + -edge + ' ' + at + 'A' + rx + ' ' + ry + ' 0 ' +
        (limit < 0 ? 1 : 0) + ' ' + (lat < 0 ? 1 : 0) + ' ' + edge + ' ' + at;
    }
  }
  return path;
}

function locator(country) {
  if (!country) return '';
  const {code, name, lat, lon} = country;
  if (typeof code !== 'string' || !/^[A-Z]{2}$/.test(code) || typeof name !== 'string' || !name.trim() ||
      !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return '';
  const safe = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const projected = project(lat*radians, lon*radians);
  let land = '', focus = '';
  for (const area of countries) {
    const path = area.rings.map(ids => outline(ids, projected)).join('');
    if (area.code === code) focus = path;
    else land += path;
  }
  const id = 'atlas-' + code;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" role="img" aria-label="Approximate location of ${safe}">
<defs>
<radialGradient id="${id}-sea" cx=".32" cy=".24" r=".8"><stop stop-color="#235e69"/><stop offset=".65" stop-color="#103d4c"/><stop offset="1" stop-color="#081e2e"/></radialGradient>
<linearGradient id="${id}-land" x2=".8" y2="1"><stop stop-color="#98b8ae"/><stop offset=".64" stop-color="#648f8b"/><stop offset="1" stop-color="#426c72"/></linearGradient>
</defs>
<path fill="#0a202d" d="M0 0H320V200H0z"/>
<g fill="none" stroke="#cbb686" stroke-width=".55">
<path opacity=".6" d="M10 26V10H26M294 10H310V26M10 174V190H26M294 190H310V174M18 100H67M253 100H302"/>
<path opacity=".4" stroke-dasharray="1 4" d="M14 57H82M238 57H306M14 143H82M238 143H306"/>
<circle cx="160" cy="100" r="90" stroke-dasharray=".6 2.54" stroke-width="3" opacity=".7"/>
<circle cx="160" cy="100" r="87" opacity=".65"/>
</g>
<g fill="#d9c08b"><path d="M38 88l2 10 7 2-7 2-2 10-2-10-7-2 7-2zM282 88l2 10 7 2-7 2-2 10-2-10-7-2 7-2z"/></g>
<circle cx="160" cy="100" r="84" fill="url(#${id}-sea)"/>
<g transform="translate(160 100) scale(.25)">
<path fill="url(#${id}-land)" stroke="#1d494f" stroke-width="1.2" stroke-linejoin="round" d="${land}"/>
<path fill="none" stroke="#d8ece7" opacity=".26" stroke-width="1.35" d="${grid(lat*radians, lon*radians)}"/>
${focus ? `<path fill="#eab758" stroke="#ffdf97" stroke-width="2" stroke-linejoin="round" d="${focus}"/>` : ''}
<circle r="336" fill="none" stroke="#b3c9bd" stroke-width="2"/>
<circle r="35" fill="none" stroke="#ffdf97" stroke-width="3"/>
<circle r="11" fill="#fff0b7" stroke="#122f37" stroke-width="5"/>
</g></svg>`;
}

module.exports = {locator};
