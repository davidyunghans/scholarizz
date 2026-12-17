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
