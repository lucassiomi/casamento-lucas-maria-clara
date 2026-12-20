import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { handleProposalRequest } from '../../../lib/proposal-storage.mjs';

export const dynamic='force-dynamic';
async function handle(request:Request){
 const user=await getChatGPTUser();
 return handleProposalRequest(request,{db:env.DB,bucket:env.BUCKET,userId:user?.userId,appOrigin:'https://casamento-lucas-maria-clara.enter-6138.chatgpt.site'});
}
export {handle as GET,handle as POST,handle as DELETE};
