import test from 'node:test';
import assert from 'node:assert/strict';
import {studyNotes} from '../lib/course/study-notes.js';
test('extractive notes preserve the source and provide answerable recall',()=>{
 const text='Photosynthesis converts light energy into chemical energy in plants.';
 const notes=studyNotes([{text}]);
 assert.equal(notes.steps[0].text,text);
 assert.ok(notes.practice[0].answers.length);
 assert.ok(!notes.practice[0].question.includes(notes.practice[0].answers[0]));
});
test('empty or fragmentary material does not generate a lesson',()=>{
 assert.equal(studyNotes([{text:'Slide 1\nIntroduction'}]),null);
});
