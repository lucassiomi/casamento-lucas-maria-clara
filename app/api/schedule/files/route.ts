import snapshot from '../../../../dados-privados/cronograma.json';
import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {scheduleRequest} from '../../../../lib/schedule-service.mjs';
export const dynamic='force-dynamic';
async function handle(request:Request){
 const user=await getChatGPTUser();
 return scheduleRequest(request,{initialTasks:snapshot.tasks,db:env.DB,bucket:env.BUCKET,userId:user?.userId,appOrigin:'https://casamento-lucas-maria-clara.enter-6138.chatgpt.site'},true);
}
export {handle as GET,handle as POST,handle as DELETE};
