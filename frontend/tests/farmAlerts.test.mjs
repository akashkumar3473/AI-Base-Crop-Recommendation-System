import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastWindow, weatherNotices, taskNotice, waterCheck } from '../src/farmAlerts.js';
import { shift } from '../src/components/calendarTools.js';

const today='2026-12-31';
const farm={name:'East',id:'a',soil_type:'Sandy',irrigation:'available'};
const cycle={id:'b',crop:'Maize',sown:today,days:100,stages:[{name:'initial',day:today}]};
const place={id:'IN'};
const days=[0,1,2].map(i=>({date:shift(today,i),maxC:32,minC:15,rainMm:0,wind:5,thunderstorm:false}));

test('missing, stale or invalid days never stand in for today',()=>{
    assert.deepEqual(forecastWindow([days[1],{...days[0],wind:null},{...days[2],minC:45}],today),[null,days[1],null]);
    assert.deepEqual(forecastWindow(days,shift(today,4)),[null,null,null]);
    assert.equal(weatherNotices(farm,place,days,false).length,0);
});

test('one alert per day, stable across translation and small forecast updates',()=>{
    const notice=(delta,hi=false)=>weatherNotices(farm,place,[{...days[0],...delta}],hi)[0];
    const heat=notice({maxC:38});
    assert.equal(heat.id,notice({maxC:39},true).id);
    assert.notEqual(heat.id,notice({maxC:38,wind:30}).id);
    assert.match(notice({minC:2,rainMm:25,thunderstorm:true,wind:30}).message,/Thunderstorm.*drainage.*frost.*wind/);
});

test('today and overdue reminders exclude completed and future work',()=>{
    const tasks=days.map((d,id)=>({id,day:d.date}));
    const feed=()=>taskNotice({...cycle,tasks},farm,days[1].date,false);
    assert.match(feed()[0].message,/1 due today · 1 overdue/);
    tasks[0].done=today;
    assert.match(feed()[0].message,/0 overdue/);
    tasks[1].done=today;
    assert.deepEqual(feed(),[]);
});

test('dry field advice requires available water, active crop and usable forecast',()=>{
    const check=(f={},d=days,c={},m='dry')=>waterCheck({...cycle,...c},{...farm,...f},d,today,m,false);
    assert.match(check().action,/Consider irrigation/);
    assert.match(check().notes.join(' '),/young roots.*Sandy/);
    assert.match(check({irrigation:'unavailable'}).action,/conservation/);
    assert.match(check({},[days[0],null]).action,/incomplete/);
    assert.match(check({},[days[0],{...days[1],rainMm:10}]).action,/Rain forecast/);
    assert.match(check({},[days[0],{...days[1],thunderstorm:true}]).action,/Storm/);
    assert.match(check({},days,{sown:days[1].date}).action,/Before sowing/);
    assert.match(check({},days,{crop:'Rice'}).action,/local/);
    assert.match(check({},days,{},'wet').action,/excess/);
    assert.match(check({},days,{},'').action,/Check moisture/);
});
