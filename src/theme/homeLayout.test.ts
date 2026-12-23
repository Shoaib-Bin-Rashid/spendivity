import {expect,it} from 'vitest';
import {homeLayout} from './homeLayout';
it.each([[320,568],[360,640],[375,667],[393,765],[412,915],[640,360],[760,350],[844,390],[880,700],[1440,900]])('fits %i x %i',(width,height)=>{
  const {size,wide,body,pad,gap}=homeLayout(width,height,true,34);
  expect(size).toBeGreaterThanOrEqual(44);
  expect(size*4+24).toBeLessThanOrEqual(pad);
  expect((wide?body+pad+32:body)+32).toBeLessThanOrEqual(width);
  if(wide)expect(size*5+gap*4+24).toBeLessThanOrEqual(height);
  if(!wide&&height>=720)expect(size*5+gap*5+82+314+34).toBeLessThanOrEqual(height);
  if(!wide&&height===640)expect(size*5+gap*5+70+278+34).toBeLessThanOrEqual(height);
  if(height<=390)expect(wide).toBe(true);
});
