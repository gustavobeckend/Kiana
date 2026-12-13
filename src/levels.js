'use strict';
function levelThreshold(level){return 50*level*(level+1);}
function progress(xp){
  xp=Math.max(0,Math.floor(Number(xp)||0));
  const level=Math.floor((Math.sqrt(1+xp/12.5)-1)/2);
  const start=levelThreshold(level),next=levelThreshold(level+1);
  return {level,current:xp-start,required:next-start,remaining:next-xp,next,ratio:(xp-start)/(next-start)};
}
module.exports={levelThreshold,progress};
