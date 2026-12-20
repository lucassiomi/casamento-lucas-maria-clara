import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {handleChatRequest} from '../../../lib/chat-service.mjs';
import {CHAT_DEFAULT_MODEL} from '../../../lib/chat-context.mjs';
export const dynamic='force-dynamic';
async function handle(request:Request){
 const user=await getChatGPTUser(),config=env as unknown as Record<string,unknown>;
 return handleChatRequest(request,{db:env.DB,user,apiKey:typeof config.OPENAI_API_KEY==='string'?config.OPENAI_API_KEY:'',model:typeof config.OPENAI_MODEL==='string'?config.OPENAI_MODEL:CHAT_DEFAULT_MODEL,appOrigin:'https://casamento-lucas-maria-clara.enter-6138.chatgpt.site'});
}
export {handle as GET,handle as POST};
