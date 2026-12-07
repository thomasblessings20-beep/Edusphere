import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const cors={"Access-Control-Allow-Origin":"https://thomasblessings20-beep.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};
const allowedEmail="reeceaondowase@gmail.com";
const setupCodeHash="6295a1fe33829b26c959128f81ff601d0797e6a41850da4ac38b29152ec1e739";
async function sha256(value:string){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 const send=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="GET"&&req.method!=="POST")return send({error:"Method not allowed."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {count,error:countError}=await admin.from("platform_developers").select("user_id",{count:"exact",head:true});
  if(countError)throw countError;
  if(req.method==="GET")return send({registration_open:(count||0)===0});
  const body=await req.json().catch(()=>({}));
  if(body?.action==="register"){
   if((count||0)>0)return send({error:"The one-time Super Admin registration has already been completed."},409);
   if(typeof body.setup_code!=="string"||await sha256(body.setup_code)!==setupCodeHash)return send({error:"The one-time setup code is incorrect."},403);
   const email=String(body.email||"").trim().toLowerCase(),password=String(body.password||""),fullName=String(body.full_name||"").trim();
   if(email!==allowedEmail)return send({error:"This first Super Admin registration is reserved for the authorised email address."},403);
   if(password.length<8)return send({error:"Choose a password with at least 8 characters."},400);
   if(!fullName)return send({error:"Enter your full name."},400);
   let user;
   const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:fullName}});
   if(created.error){
    if(!/already been registered|already exists/i.test(created.error.message))throw created.error;
    const {data:listed,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
    if(listError)throw listError;
    const existing=listed.users.find((u:any)=>(u.email||"").toLowerCase()===allowedEmail);
    if(!existing)throw created.error;
    const updated=await admin.auth.admin.updateUserById(existing.id,{password,email_confirm:true,user_metadata:{...existing.user_metadata,full_name:fullName}});
    if(updated.error)throw updated.error;
    user=updated.data.user;
   }else user=created.data.user;
   const inserted=await admin.from("platform_developers").insert({user_id:user.id,email:allowedEmail,is_active:true});
   if(inserted.error){
    if(inserted.error.code==="23505")return send({error:"The one-time Super Admin registration has already been completed."},409);
    throw inserted.error;
   }
   return send({success:true,role:"super_admin",email:allowedEmail,message:"Super Admin account created. You can now sign in."});
  }
  const authorization=req.headers.get("Authorization")||"";
  if(!authorization.startsWith("Bearer "))return send({error:"Please sign in first."},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:{user},error:userError}=await userClient.auth.getUser();
  if(userError||!user)return send({error:"Your sign-in session is invalid. Please sign in again."},401);
  if((user.email||"").trim().toLowerCase()!==allowedEmail)return send({error:"This account is not authorised as the EduSphere Super Admin."},403);
  const {data:existing,error:existingError}=await admin.from("platform_developers").select("user_id,is_active").eq("user_id",user.id).maybeSingle();
  if(existingError)throw existingError;
  if(existing?.is_active)return send({success:true,already_registered:true,role:"super_admin"});
  return send({error:"Super Admin registration has not been completed."},403);
 }catch(error){return send({error:error instanceof Error?error.message:"Unexpected setup error."},400);}
});