import {writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {plannerHtml} from '../lib/planner-html.ts';
import {validateState} from '../lib/state-model.mjs';
import {gCheck} from '../lib/schedule-model.mjs';
import plan from '../dados-privados/planejamento.json' with {type:'json'};
import schedule from '../dados-privados/cronograma.json' with {type:'json'};

const state = validateState(plan.state);
const tasks = gCheck(schedule.tasks);
const serialize = value => JSON.stringify(value).replaceAll('<','\\u003c');
function replaceOnce(html, marker, replacement) {
  if (html.split(marker).length !== 2) throw new Error('Revise a marcação da prévia: '+marker);
  return html.replace(marker, () => replacement);
}
let html = replaceOnce(plannerHtml, 'type="application/json">null</script>', 'type="application/json">'+serialize(state)+'</script>');
html = replaceOnce(html, 'local?gCheck(JSON.parse(local)):gSeed()', 'local?gCheck(JSON.parse(local)):'+serialize(tasks));
html = replaceOnce(html, "'casamento-lucas-maria-clara-v1'", "'previa-privada-"+plan.revision+"-"+schedule.revision+"'");
new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
writeFileSync(new URL('../previa-privada.html',import.meta.url), html, {mode:0o600});
console.log('Prévia local em previa-privada.html:',state.guests.length,'convidados,',state.suppliers.length,'fornecedores e',tasks.length,'tarefas. Não publique o HTML.');
