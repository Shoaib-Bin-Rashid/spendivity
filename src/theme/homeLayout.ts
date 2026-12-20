export function homeLayout(width:number,height:number,multiple:boolean,extraReserved=0){
  const wide=width>=880||(width>=640&&height<560);
  const column=Math.floor((width-64)/2);
  const body=Math.min(wide?column:width-32,440);
  const pad=wide?Math.min(column,364):body;
  const gap=wide?(height<370?4:8):(height<700?5:7);
  const reserved=wide
    ? 79+5*gap
    : 82+5*gap+(multiple?306:288)+extraReserved;
  const size=Math.max(48,Math.floor(Math.min(72,(pad-24)/4,(height-reserved)/5)));
  return {body,pad,wide,gap,size};
}
