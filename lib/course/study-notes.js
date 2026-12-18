// Build a small, explicitly extractive study aid when synthesis is unavailable.
export function studyNotes(documents) {
  const sentences = documents.flatMap(d => String(d.text || '')
    .replace(/\r/g,'').split(/\n+|(?<=[.!?])\s+/)
    .map(s => s.replace(/\s+/g,' ').trim())
    .filter(s => s.length >= 45 && s.length <= 380 && /[.!?]$/.test(s)));
  const unique = [...new Set(sentences)].slice(0, 6);
  if (!unique.length) return null;
  const steps = unique.map((text, i) => ({
    title: ['Main idea','Supporting point','Connect the ideas','Another detail','Further detail','Review'][i],
    text, drawing:{label:text.slice(0,100)}
  }));
  const practice = [];
  for (const text of unique) {
    const words = [...text.matchAll(/\b[a-zA-Z]{8,}\b/g)].filter(m => !/^(themselves|something|therefore|however|students|information)$/i.test(m[0]));
    const word = words.sort((a,b) => b[0].length-a[0].length)[0];
    if (!word) continue;
    practice.push({question:'Fill in the missing term · '+text.slice(0,word.index)+'_____ '+text.slice(word.index+word[0].length).trimStart(),
      answers:[word[0]],hint:'The term starts with '+word[0][0]+'.',explanation:text});
    if (practice.length===2) break;
  }
  return {title:'Study notes from your material',intro:'AI synthesis is unavailable. Review these selected passages and test your recall. Check them against the original material.',
    steps,practice,answer:''};
}
