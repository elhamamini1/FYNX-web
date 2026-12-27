'use strict';
// Terminal course: lesson data, media files and the page wiring.
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const box={window:{}};vm.runInNewContext(read('assets/js/terminal/course-data.js'),box);const L=JSON.parse(JSON.stringify(box.window.FynxCourse));
test('lessons run in order, and the full tour is last',()=>{
 assert.ok(L.length>=31);L.forEach((l,i)=>assert.equal(l.id,i+1));assert.equal(L.at(-1).title,'The whole Terminal in 12 minutes');
});
test('every lesson before the tour explains five panels in full',()=>{
 for(const l of L.slice(0,-1)){assert.equal(l.items.length,5,l.title);for(const i of l.items){assert.equal(i.length,6);i.slice(0,5).forEach(t=>assert.ok(t.trim().length>1,l.title));}assert.ok(l.goal&&l.practice&&l.task,l.title);}
});
test('every lesson has a video, captions and a poster that a Git host accepts',()=>{
 for(const l of L){const f=path.join(root,'assets/media/course',String(l.id).padStart(2,'0'));for(const e of ['.mp4','.vtt','.webp'])assert.ok(fs.existsSync(f+e),f+e);assert.ok(fs.statSync(f+'.mp4').size<100*2**20);assert.match(fs.readFileSync(f+'.vtt','utf8'),/^WEBVTT\n/);}
});
test('the Terminal loads the course and the start-up screen before the application',()=>{
 const h=read('terminal.html'),at=f=>{const i=h.indexOf('/assets/js/terminal/'+f);assert.ok(i>0,f);return i;};
 assert.ok(at('course-data.js')<at('course.js')&&at('course.js')<at('app.js')&&at('setup.js')<at('app.js'));assert.ok(h.includes('/assets/css/terminal-course.css'));
});
test('the start-up screen always lets people in',()=>{const s=read('assets/js/terminal/setup.js');assert.match(s,/MAX = 9000/);assert.match(s,/Open now/);assert.match(s,/age > MAX\) finish\(\)/);});
