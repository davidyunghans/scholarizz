export function nextReview(attempts,correct){
if(!attempts)return {mode:'practice',reason:'Complete a practice question first.'};
const accuracy=correct/attempts;
return accuracy<0.7?{mode:'prerequisite',reason:'Review the underlying concept.'}:{mode:'advance',reason:'Continue to the next section.'};
}
