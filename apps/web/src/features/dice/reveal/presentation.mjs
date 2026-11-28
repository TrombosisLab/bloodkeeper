export // Read model: never derive the rules outcome from the visual simulation.
function bloodkeeperReveal(mode, result) {
  const asset=d=>d.type+'-'+(d.value===10?'critical-10':d.type==='hunger'&&d.value===1?'bestial-1':d.value>=6?'success-6-9':d.type==='hunger'?'fail-2-5':'fail-1-5');
  const list=mode==='rouse'||mode==='discipline'?result.rolls.map(value=>({type:'normal',value})):result.roll.dice;
  const dice=list.map(d=>({value:d.value,type:d.type,numbered:mode==='d10',asset:mode==='d10'?null:asset(d)}));
  let title,detail;
  if(mode==='rouse'||mode==='discipline'){
    title=result.success?'Control superado':'Control fallido';
    detail='Resultado usado: '+result.selectedResult+' · Hambre '+result.hungerBefore+' → '+result.hungerAfter;
    if(result.consequence?.kind==='hungerFrenzyTestRequired')detail+=' · Prueba de frenesí, dificultad '+result.consequence.difficulty;
    if(result.consequence?.kind==='torporTriggered')detail+=' · Letargo';
  }else if(mode==='d10'){
    title='Resultado d10';detail=dice.map(d=>d.value).join(' · ');
  }else{
    const r=result.roll, labels={critical:'Crítico',messy_critical:'Crítico conflictivo',bestial_failure:'Fallo bestial'};
    title=labels[r.specialResult]||(r.isSuccessful?'Éxito':'Fallo');
    title+=' · '+r.totalSuccesses+(r.totalSuccesses===1?' éxito':' éxitos');
    const normal=dice.filter(d=>d.type==='normal').length;detail=normal+' normales · '+(dice.length-normal)+' de Hambre';
  }
  return {dice,title,detail};
}
