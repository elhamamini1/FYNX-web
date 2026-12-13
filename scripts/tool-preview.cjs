'use strict';

// Calculator HTML is also the filter's backing store. Keep the image on the
// static card so keyboard filtering and restoring results reuse decoded images.
module.exports = function toolPreview(href) {
  const key = href.replace(/^\//, '').replace(/\/index\.html$/, '').replace(/\.html$|\/$/, '').replaceAll('/', '-');
  if (!/^[a-z0-9-]+$/.test(key)) throw new Error('Invalid tool preview ' + href);
  return '<img class="tool-preview" src="/assets/img/previews/' + key + '.webp" alt="" width="800" height="400" loading="lazy" decoding="async">';
};
