import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {handleProposalAnalysis} from '../../../../lib/proposal-analysis.mjs';
import {CHAT_DEFAULT_MODEL} from '../../../../lib/chat-context.mjs';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 const user=await getChatGPTUser(),config=env as unknown as Record<string,unknown>;
 return handleProposalAnalysis(request,{db:env.DB,userId:user?.userId,apiKey:typeof config.OPENAI_API_KEY==='string'?config.OPENAI_API_KEY:'',model:typeof config.OPENAI_MODEL==='string'?config.OPENAI_MODEL:CHAT_DEFAULT_MODEL,appOrigin:'https://casamento-lucas-maria-clara.enter-6138.chatgpt.site'});
}
