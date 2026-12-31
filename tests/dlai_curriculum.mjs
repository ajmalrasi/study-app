import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Sanitized public course metadata captured 2026-10-29: no session or captions.
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/dlai_agentic_outline.json',import.meta.url),'utf8'));
const source = fs.readFileSync(new URL('../extension/dlai.js',import.meta.url),'utf8');
class DOMParser {
  parseFromString(html) {
    const match = html.match(/<script id="__NEXT_DATA__">([\s\S]*?)<\/script>/);
    return {querySelector:()=>match ? {textContent:match[1]} : null, querySelectorAll:()=>[]};
  }
}
const ctx = vm.createContext({URL,AbortSignal,DOMParser,location:new URL('https://learn.deeplearning.ai/courses/agentic-ai/lesson/pu5xbv/welcome!')});
vm.runInContext(source.replace('export ',''),ctx);
const target='https://learn.deeplearning.ai/courses/agentic-ai/lesson/pu5xbv/welcome!';
let course, video, props, calls, redirect;
function reset() {
  course=structuredClone(fixture);
  video={videoId:course.lessons.pu5xbv.videoId,tracks:[
    {kind:'subtitles',srcLang:'fr-fr',src:'https://video.deeplearning.ai/fixtures/fr.vtt'},
    {kind:'subtitles',srcLang:'en-us',src:'https://video.deeplearning.ai/fixtures/en.vtt'},
    {kind:'chapters',srcLang:'en-us',src:'https://video.deeplearning.ai/fixtures/chapters.vtt'},
  ]};
  props={courseName:'agentic-ai',lessonId:'pu5xbv',session:{token:'must-never-leave-the-browser'}};
  calls=[];redirect=null;
  ctx.fetch=async url=>{
    calls.push(String(url));
    if (String(url).startsWith('https://learn.deeplearning.ai/')) return {ok:true,url:redirect||url,
      text:async()=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{...props,trpcState:{json:{queries:[{state:{data:course}},{state:{data:{video}}}]}}}}})+'</script>'};
    return {ok:true,text:async()=>'WEBVTT\n\n00:00.000 --> 00:02.000\nA teaching point\n'};
  };
}
reset();
let result=await ctx.fetchDlaiCourse('curriculum',target);
assert.equal(result.complete,true);
assert.equal(result.platform,'deeplearning');
assert.equal(result.platform_course_id,'10074');
assert.equal(result.sections.length,5);
assert.equal(result.item_count,55);
assert.equal(result.sections.flatMap(s=>s.items).filter(i=>i.kind==='video').length,31);
assert.equal(result.sections[1].id,'module-2');
assert.equal(result.sections[1].title,'Module 2: Reflection Design Pattern');
assert(result.sections[0].items.find(i=>i.id==='nae3i1').url.endsWith('what-is-agentic-ai%3F'));
assert.equal(result.sections[0].items.find(i=>i.id==='608l3k05').kind,'other','labs are not missing video transcripts');
assert(!JSON.stringify(result).includes('must-never-leave'),'session data is never transmitted');
reset();
assert.equal((await ctx.fetchDlaiCourse('curriculum','https://learn.deeplearning.ai/courses/agentic-ai')).complete,true,'course overview pages may expose the same complete inventory');

reset();course.listing[4].content.pop();
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/absent/,'a partial module list cannot be marked complete');
reset();course.listing[1].content.push(course.listing[0].content[0]);
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/duplicate/);
reset();delete course.lessons.nae3i1;
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/incomplete/);
reset();course.listing[0].content=[];
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/empty/);
reset();course.listing[0].content[0]={key:'unknown-subtopic',type:'subtopic'};
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/incomplete/,'unknown outline structures fail explicitly');

reset();
const moduleLessonKeys = course.listing[0].content.map(entry => entry.key);
const groupedLessonKeys = moduleLessonKeys.slice(1, 3);
course.listing[0].content.splice(1, 2, {key:'1187',type:'subtopic'});
course.subtopics = {'1187':{id:1187,slug:'example-subtopic',name:'Example subtopic',lessonKeys:groupedLessonKeys}};
result = await ctx.fetchDlaiCourse('curriculum',target);
assert.equal(result.complete,true);
assert.equal(result.item_count,55);
assert.deepEqual(Array.from(result.sections[0].items, item => item.id),moduleLessonKeys,'subtopic lessons stay in module order');
groupedLessonKeys.push(moduleLessonKeys[0]);
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/duplicate/,'duplicates across direct and grouped lessons are rejected');
groupedLessonKeys.length = 0;
assert.match((await ctx.fetchDlaiCourse('curriculum',target)).error,/incomplete/,'empty subtopics are rejected');

reset();result=await ctx.fetchDlaiCourse('caption',target);
assert(result.vtt.startsWith('WEBVTT'));
assert.equal(calls[1],'https://video.deeplearning.ai/fixtures/en.vtt');
assert.equal(calls.length,2,'no video playback or video file downloads');
reset();props.lessonId='nae3i1';
assert.match((await ctx.fetchDlaiCourse('caption',target)).error,/requested video/,'a prior lesson cannot supply captions');
reset();video.videoId=999;
assert.match((await ctx.fetchDlaiCourse('caption',target)).error,/not accessible/);
reset();video=null;
result=await ctx.fetchDlaiCourse('caption',target);
assert(result.error && !result.noCaptions,'restricted access is not misreported as missing captions');
reset();video.tracks=[];
assert.equal((await ctx.fetchDlaiCourse('caption',target)).noCaptions,true);
reset();video.tracks=[];video.subtitle=JSON.stringify({'en-us':{URI:'https://video.deeplearning.ai/fixtures/english.vtt'}});
assert.equal((await ctx.fetchDlaiCourse('caption',target)).src,'https://video.deeplearning.ai/fixtures/english.vtt');
reset();
const htmlFetch=ctx.fetch;
ctx.fetch=async url=>String(url).startsWith('https://learn.deeplearning.ai/') ? htmlFetch(url) : {
  ok:true,text:async()=>String(url).endsWith('en.vtt') ? '#EXTM3U\npart-1.vtt\npart-2.vtt\n'
    : 'WEBVTT\n\n00:00.000 --> 00:02.000\nA teaching point\n'};
const playlist=await ctx.fetchDlaiCourse('caption',target);
assert.equal(playlist.vtt.match(/WEBVTT/g).length,1,'playlist headers are stripped when joining subtitle segments');
assert.equal(playlist.vtt.match(/A teaching point/g).length,2,'all subtitle segments are retained');
reset();redirect='https://auth.deeplearning.ai/login';
assert.match((await ctx.fetchDlaiCourse('caption',target)).error,/sign-in/);
reset();assert.match((await ctx.fetchDlaiCourse('caption',target.replace('agentic-ai','another-course'))).error,/course open/);
reset();video.tracks=[{kind:'subtitles',srcLang:'en',src:'https://evil.example/captions.vtt'}];
assert.match((await ctx.fetchDlaiCourse('caption',target)).error,/outside/);
assert.equal(calls.length,1,'never fetch an unrelated caption host');
console.log('DeepLearning.AI tests passed: five complete modules, 50 exact lesson IDs, 31 videos, caption identity, access errors and session isolation.');

// App Router streams the query cache in chunks and Video.js renders native tracks.
reset();
ctx.location = new URL(target.replace('learn.', 'www.'));
const flight = JSON.stringify({
  identity: {courseSlug: course.slug, lessonSlug: 'pu5xbv', isAuthed: true},
  state: {data: {json: course}, dataUpdateCount: 1}
});
const scripts = [flight.slice(0, 100), flight.slice(100)].map(chunk => ({
  textContent: `self.__next_f.push(${JSON.stringify([1, chunk])})`
}));
const nativeTrack = {kind:'captions', srclang:'en-us', src:'https://video.deeplearning.ai/test.vtt'};
ctx.DOMParser = class {
  parseFromString() {
    return {querySelector: () => null, querySelectorAll: selector => {
      if (selector === 'script') return scripts;
      if (selector === 'video track[src]') return [nativeTrack];
      return [];
    }};
  }
};
ctx.fetch = async url => ({ok:true, url, text:async () => url === nativeTrack.src ? 'WEBVTT\n\n' : ''});
const current = await ctx.fetchDlaiCourse('curriculum', ctx.location.href);
assert.equal(current.item_count, 55);
assert.equal((await ctx.fetchDlaiCourse('caption', target)).src, nativeTrack.src);
scripts.pop();
assert((await ctx.fetchDlaiCourse('curriculum', target)).error);
