'use strict';
// Reuse the same explanations as the standalone lesson pages. IDs and card
// order are stable because saved completion records refer to outline-1 … 5.
const lessons = require('../content/lesson-details.cjs');
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function readers(html, topic) {
  let index = 0;
  const result = html.replace(/<div class="lesson-cards">[\s\S]*?(?=<div class="panel">)/, cards =>
    cards.replace(/(<p class="lesson-desc">[^<]*<\/p>)\s*(?:<details class="read-lesson">[\s\S]*?<\/details>\s*)?/g, (_,desc) => {
      const {sections, example, exercise} = lessons[topic][index++];
      return desc+'\n                <details class="read-lesson"><summary>Read lesson '+index+' of 5</summary>'+
        sections.map(([title,body])=>'<h4>'+esc(title)+'</h4><p>'+esc(body)+'</p>').join('')+
        '<h4>Worked example</h4><p>'+esc(example)+'</p><h4>Try it</h4><p>'+esc(exercise)+'</p></details>\n                ';
    }));
  if (index !== lessons[topic].length) throw Error('Check the lesson order for '+topic);
  return result;
}
module.exports = {readers};
