import assert from 'node:assert/strict';
import {Vehicle,Timer,dt,L} from './src/motion.mjs';
import {Race} from './src/race.mjs';
import {newDriver,control} from './src/field.mjs';
import {lineAt,best,target} from './src/challenge.mjs';
import {finish} from './src/line.mjs';
import {Recorder,pack,unpack} from './src/tape.mjs';

assert.equal(dt,1/120);
assert.equal(target,'1:37.110');
assert.equal(lineAt(0).x,3.55);
assert.ok(Math.abs(lineAt(finish).d-L)<0.2);
assert.equal(best(true,91),'1:31.000');
assert.equal(best(true,98),'1:31.000');
assert.equal(best(false),'—');
for(const solo of [false,true]){
 const player=new Vehicle(), clock=new Timer(), race=new Race(player,clock,true,5);
 assert.deepEqual(race.entries.map(p=>p.slot),[1,0,-1]);
 if(solo){race.entries=[race.me];race.rivals=[]}
 // Only this test drives the player's car.
 race.me.pilot=newDriver(1);
 const tape=solo?null:new Recorder(player,clock,true,race);
 while(race.tick<180/dt&&!race.entries.every(r=>r.finish)){
  const input=race.me.hold||race.me.finish?{gas:0,brake:1,steer:0,hand:false}:control(race.me,race);
  race.step(input);tape?.write(input)
 }
 assert.ok(race.entries.every(r=>r.finish>0));
 if(tape){
  const copy=await unpack(pack(tape.snapshot()));
  assert.equal(copy.entries.length,3);
  assert.deepEqual(copy.entries.map(p=>p.finish),race.entries.map(p=>p.finish))
 }
 console.log(solo?'Solo':'Grid',race.entries.map(p=>p.finish.toFixed(3)))
}
