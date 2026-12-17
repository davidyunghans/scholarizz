import test from 'node:test';
import assert from 'node:assert/strict';
import {planSections,sectionQuestion} from '../lib/course/curriculum.js';
import {extractBatch} from '../lib/course/extraction.js';
import {validateLesson} from '../lib/course/scenes.js';
import {nextReview} from '../lib/course/adaptation.js';
import {sectionLimit} from '../lib/course/budget.js';
import {summarizeJobs} from '../lib/course/metrics.js';
import {publicTopicKey} from '../lib/course/knowledge.js';
import {collectCitations} from '../lib/research.js';
test('section planning preserves locations and stable keys',()=>{
 const sections=planSections([{location:'Page 1',text:'abc'},{location:'Page 2',text:'def'},{location:'Page 3',text:'ghi'}],6);
 assert.equal(sections.length,2);assert.equal(sections[0].key,'section:0');assert.equal(sections[1].elements[0].location,'Page 3');
 assert.match(sectionQuestion(sections[1]),/Section 2/);
});
test('text extraction checkpoints batches',async()=>{
 const bytes=Buffer.from('x'.repeat(25000));
 const first=await extractBatch(bytes,'lecture.txt',0,2);assert.equal(first.next,2);
 const last=await extractBatch(bytes,'lecture.txt',2,2);assert.equal(last.next,null);assert.equal(last.total,3);
});
test('lesson validation and review',()=>{
 assert.throws(()=>validateLesson({steps:[]}));
 assert.equal(validateLesson({title:'A',steps:[{title:'B',text:'C'}]}).steps[0].drawing.label,'B');
 assert.equal(nextReview(4,1).mode,'prerequisite');assert.equal(nextReview(4,4).mode,'advance');
});
test('public cache excludes arbitrary private text',()=>{
 assert.equal(publicTopicKey('Private lecture by Student A'),null);
 assert.equal(publicTopicKey('Fractions'),publicTopicKey('fractions'));
});
test('metrics and citation filtering',()=>{
 assert.equal(summarizeJobs([{stage:'extract',state:'complete',attempts:2},{stage:'lesson',state:'failed'}]).failed,1);
 assert.equal(collectCitations({x:[{type:'url_citation',url:'https://example.edu/a'},{type:'url_citation',url:'http://unsafe.test'}]}).length,1);
 assert.ok(sectionLimit()>=1);
});
import {partBytes,maxBytes,partCount,partPath,partSize} from '../lib/course/uploads.js';
import {publicTopics} from '../lib/research.js';
test('large private files split into bounded, unique parts',()=>{
 assert.equal(partCount(maxBytes),25);
 assert.equal(partCount(partBytes+1),2);
 assert.equal(partSize(partBytes+1,1),1);
 assert.equal(partPath('a/file.pdf',1,0),'a/file.pdf');
 assert.notEqual(partPath('a/file.pdf',2,0),partPath('a/file.pdf',2,1));
 assert.throws(()=>partPath('a',2,2));
});
test('public research queries exclude private document text',()=>{
 assert.deepEqual(publicTopics(['Student Jane Doe email jane@example.com','Explain photosynthesis']),['photosynthesis']);
 assert.deepEqual(publicTopics(['Private Student Jane Doe']),[]);
});
