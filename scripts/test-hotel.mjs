import vm from 'node:vm';
import {createPlannerFixture} from './planner-ui-fixture.mjs';
const {script,sandbox}=createPlannerFixture();
vm.createContext(sandbox);vm.runInContext(script,sandbox);
vm.runInContext(`
const event={preventDefault(){}};let passed=0;
function test(name,run){run();passed++;console.log('PASS',name);}
state=validateState(JSON.parse(seedJson));clearFilters(false);route('guests');
const id=state.guests[0].id;
test('legacy guests default to no hotel invitation and invalid values are rejected',()=>{
 assert(state.guests.every(g=>g.hotelInvited!==true));const invalid=structuredClone(state);invalid.guests[0].hotelInvited='yes';assert.throws(()=>validateState(invalid));
});
test('marking and reopening a guest persists the individual choice and badge',()=>{
 openGuest(id);assert.equal($('guest-hotel').checked,false);$('guest-hotel').checked=true;submitGuest(event);flushEvents();
 assert.equal(state.guests[0].hotelInvited,true);assert(state.guests.slice(1).every(g=>!g.hotelInvited));assert(guestRow(state.guests[0]).includes('Convidado para o hotel'));
 openGuest(id);assert.equal($('guest-hotel').checked,true);$('guest-dialog').close();flushEvents();
 assert.equal(validateState(JSON.parse(JSON.stringify(state))).guests[0].hotelInvited,true);assert(makeCSV().includes('Convidado para o hotel'));assert(makeCSV().includes(';"Sim";'));
});
test('hotel filters compose with existing filters and clear correctly',()=>{
 $('filter-hotel').value='yes';$('filter-hotel').emit('change');assert.equal(state.guests.filter(guestMatches).length,1);
 $('filter-hotel').value='no';assert.equal(state.guests.filter(guestMatches).length,state.guests.length-1);
 clearFilters();assert.equal($('filter-hotel').value,'all');assert.equal(state.guests.filter(guestMatches).length,state.guests.length);
});
test('100-place counter includes every selected person regardless of visible filters and warns on overflow',()=>{
 const original=structuredClone(state);state.guests.slice(0,101).forEach(g=>g.hotelInvited=true);state.guests[0].status='nao_ira';state.guests[1].kind='bebe';$('filter-hotel').value='no';renderGuests();
 const output=$('hotel-capacity-strip').innerHTML;assert(output.includes('101 de 100 vagas'));assert(output.includes('1 pessoa acima da capacidade'));assert(output.includes('revise os convites'));
 state.guests[100].hotelInvited=false;renderHotelCapacity();assert($('hotel-capacity-strip').innerHTML.includes('Todas as vagas selecionadas'));state=original;clearFilters();
});
test('concurrent changes to another field preserve the hotel invitation through server validation',()=>{
 const original=structuredClone(state),a=structuredClone(state),b=structuredClone(state);a.guests[0].hotelInvited=false;b.guests[0].notes='Outra edição';
 const result=validateState(applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)));
 assert.equal(result.guests[0].hotelInvited,false);assert.equal(result.guests[0].notes,'Outra edição');
 const legacy=structuredClone(original);delete legacy.guests[1].hotelInvited;assert.equal(diffState(legacy,validateState(legacy)).length,0);
});
test('unchecking frees the place and new relatives are not automatically invited',()=>{
 openGuest(id);$('guest-hotel').checked=false;submitGuest(event);flushEvents();assert.equal(state.guests[0].hotelInvited,false);assert($('hotel-capacity-strip').innerHTML.includes('100 vagas disponíveis'));
 openGuest('',{linkedId:id,relation:'Filho'});assert.equal($('guest-hotel').checked,false);$('guest-dialog').close();
});
console.log(passed+' hotel tests passed.');
`,sandbox);
