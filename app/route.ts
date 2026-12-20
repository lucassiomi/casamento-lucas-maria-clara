import { getChatGPTUser, chatGPTSignInPath } from './chatgpt-auth';
import { plannerHtml } from '../lib/planner-html';
export const dynamic='force-dynamic';
export async function GET(){
 const user=await getChatGPTUser();
 if(!user)return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nosso casamento · Entrar</title><body style="margin:0;background:#f6f5f0;font:16px/1.7 system-ui;color:#293a31;display:grid;place-items:center;min-height:100vh"><main style="max-width:440px;padding:32px"><h1 style="font-family:Georgia;font-weight:400">Nosso casamento</h1><p>Entre com a conta autorizada para acessar os convidados e as decisões.</p><a href="${chatGPTSignInPath('/')}" target="_top" style="display:inline-block;background:#3e5949;color:white;padding:12px 20px;border-radius:9px;text-decoration:none">Entrar com ChatGPT</a></main></body></html>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store, private'}});
 return new Response(plannerHtml,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"}});
}
