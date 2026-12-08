import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const send=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return send({error:"Sign in is required."},401);
  const callerClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
  const {data:{user},error}=await callerClient.auth.getUser();if(error||!user)return send({error:"Your session is invalid."},401);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:dev}=await admin.from("platform_developers").select("user_id").eq("user_id",user.id).eq("is_active",true).maybeSingle();
  const body=await req.json(),action=String(body.action||""),schoolId=body.school_id?String(body.school_id):null;
  const log=async(sid:string|null,name:string,details:unknown)=>{await admin.from("school_audit_logs").insert({school_id:sid,actor_id:user.id,action:name,details:details||{}});};
  if(action==="list_schools"){
   if(!dev)return send({error:"Developer access has not been assigned to this account."},403);
   const {data,error}=await admin.from("schools").select("*").order("created_at",{ascending:false});if(error)throw error;
   const {data:counts}=await admin.from("school_memberships").select("school_id,user_id,role,is_active");
   const authUsers:any[]=[];for(let page=1;page<=20;page++){const {data:batch,error:userError}=await admin.auth.admin.listUsers({page,perPage:1000});if(userError)throw userError;authUsers.push(...(batch.users||[]));if(!batch.users||batch.users.length<1000)break;}
   const userMap=new Map(authUsers.map((u:any)=>[u.id,u]));
   return send({schools:(data||[]).map(s=>({...s,memberships:(counts||[]).filter(m=>m.school_id===s.id).map(m=>{const u=userMap.get(m.user_id);return {...m,email:u?.email||null,full_name:u?.user_metadata?.full_name||null,email_confirmed_at:u?.email_confirmed_at||null,invited_at:u?.invited_at||null};})}))});
  }
  if(["approve_school","suspend_school","reactivate_school"].includes(action)){
   if(!dev)return send({error:"Developer access is required."},403);if(!schoolId)return send({error:"School is required."},400);
   const status=action==="suspend_school"?"suspended":"active",update:Record<string,unknown>={status};
   if(status==="active"){update.approved_at=new Date().toISOString();update.approved_by=user.id;}
   const {data,error}=await admin.from("schools").update(update).eq("id",schoolId).select("id,name,status").single();if(error)throw error;
   await log(schoolId,action,{status});return send({school:data,message:status==="active"?"School access activated.":"School access suspended."});
  }
  if(action==="resend_school_invitation"){
   if(!dev)return send({error:"Developer access is required."},403);
   const userId=String(body.user_id||"");if(!schoolId||!userId)return send({error:"School and account are required."},400);
   const {data:membership,error:membershipError}=await admin.from("school_memberships").select("role").eq("school_id",schoolId).eq("user_id",userId).maybeSingle();if(membershipError)throw membershipError;
   if(!membership||!["school_owner","school_admin"].includes(membership.role))return send({error:"Only a school owner or school administrator invitation can be resent here."},403);
   const {data:target,error:targetError}=await admin.auth.admin.getUserById(userId);if(targetError)throw targetError;if(!target.user?.email)return send({error:"Account email not found."},404);
   if(target.user.email_confirmed_at)return send({error:"This invitation has already been completed. No resend is needed."},409);
   const {error:resendError}=await callerClient.auth.resend({type:"signup",email:target.user.email,options:{emailRedirectTo:"https://thomasblessings20-beep.github.io/Edusphere/?invite=1"}});
   if(resendError)throw resendError;
   await log(schoolId,"resend_school_invitation",{user_id:userId,email:target.user.email,role:membership.role});
   return send({success:true,message:"A fresh invitation/confirmation email has been sent to "+target.user.email+"."});
  }
  if(action==="register_school"){
   if(!dev)return send({error:"Developer access is required."},403);
   const name=String(body.name||"").trim(),email=String(body.email||"").trim().toLowerCase(),fullName=String(body.contact_person||"").trim();
   if(!name||!email||!fullName)return send({error:"School name, owner name and owner email are required."},400);
   const {data:list,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000});if(listError)throw listError;
   let owner=list.users.find((u:any)=>u.email?.toLowerCase()===email)||null;
   if(!owner){const {data:invited,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo:"https://thomasblessings20-beep.github.io/Edusphere/",data:{full_name:fullName,school_name:name,phone:body.phone||null}});if(inviteError)throw inviteError;owner=invited.user;}
   if(!owner)return send({error:"Could not create or locate the school owner account."},400);
   const {error:profileError}=await admin.from("profiles").upsert({id:owner.id,full_name:fullName,phone:body.phone||null},{onConflict:"id"});if(profileError)throw profileError;
   const slug=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,42)||"school";
   const levels=Array.isArray(body.education_levels)&&body.education_levels.length?body.education_levels:["primary","secondary"];
   const {data:school,error:schoolError}=await admin.from("schools").insert({name,slug:slug+"-"+crypto.randomUUID().slice(0,6),email,phone:body.phone||null,address:body.address||null,city:body.city||null,state:body.state||null,country:body.country||"Nigeria",registration_number:body.registration_number||null,school_type:body.school_type||null,contact_person:fullName,website:body.website||null,education_levels:levels,status:"pending"}).select("id,name,status").single();if(schoolError)throw schoolError;
   const {error:memberError}=await admin.from("school_memberships").upsert({school_id:school.id,user_id:owner.id,role:"school_owner",is_active:true},{onConflict:"school_id,user_id"});if(memberError)throw memberError;
   await log(school.id,"developer_registered_school",{email,contact_person:fullName});
   return send({success:true,school,message:"School registration created as pending. "+(owner.email_confirmed_at?"The owner can sign in using their existing account.":"An account invitation has been sent to the school owner.")});
  }
  if(action==="assign_school_admin"){
   if(!dev)return send({error:"Developer access is required."},403);
   const email=String(body.email||"").trim().toLowerCase(),fullName=String(body.full_name||"").trim(),phone=String(body.phone||"").trim();
   if(!schoolId||!email||!fullName)return send({error:"School, administrator name and email are required."},400);
   const {data:school,error:schoolError}=await admin.from("schools").select("id,name,status").eq("id",schoolId).single();if(schoolError)throw schoolError;
   if(school.status!=="active")return send({error:"Approve the school before assigning its administrator."},400);
   const {data:list,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000});if(listError)throw listError;
   let target=list.users.find((u:any)=>u.email?.toLowerCase()===email)||null;
   if(!target){const {data:invited,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo:"https://thomasblessings20-beep.github.io/Edusphere/",data:{full_name:fullName,school_id:schoolId,invited_role:"school_admin"}});if(inviteError)throw inviteError;target=invited.user;}
   if(!target)return send({error:"Could not create or locate this administrator account."},400);
   const {error:profileError}=await admin.from("profiles").upsert({id:target.id,full_name:fullName,phone:phone||null},{onConflict:"id"});if(profileError)throw profileError;
   const {error:memberError}=await admin.from("school_memberships").upsert({school_id:schoolId,user_id:target.id,role:"school_admin",is_active:true},{onConflict:"school_id,user_id"});if(memberError)throw memberError;
   await log(schoolId,"assign_school_admin",{email,full_name:fullName,user_id:target.id});
   return send({success:true,message:"School administrator assigned. "+(target.email_confirmed_at?"The existing account can sign in.":"An invitation email has been sent.")});
  }
  if(["toggle_school_user","toggle_class","toggle_student"].includes(action)){
   if(!schoolId)return send({error:"School is required."},400);
   const {data:member}=await admin.from("school_memberships").select("role,is_active").eq("school_id",schoolId).eq("user_id",user.id).maybeSingle();
   const isSchoolAdmin=!!member&&member.is_active&&["school_owner","school_admin"].includes(member.role);
   if(!dev&&!isSchoolAdmin)return send({error:"School administrator access is required."},403);
   const active=body.is_active===true,recordId=String(body.record_id||"");if(!recordId)return send({error:"Select a record."},400);
   
   if(action==="toggle_school_user"&&!dev){const {data:target}=await admin.from("school_memberships").select("role").eq("school_id",schoolId).eq("user_id",recordId).maybeSingle();if(target?.role==="school_owner"||recordId===user.id)return send({error:"A school administrator cannot deactivate the school owner or their own account."},403);}
   let query:any;
   if(action==="toggle_school_user")query=admin.from("school_memberships").update({is_active:active}).eq("school_id",schoolId).eq("user_id",recordId);
   else if(action==="toggle_class")query=admin.from("classes").update({is_active:active}).eq("school_id",schoolId).eq("id",recordId);
   else query=admin.from("student_records").update({is_active:active}).eq("school_id",schoolId).eq("id",recordId);
   const {data,error:updateError}=await query.select("*").maybeSingle();if(updateError)throw updateError;if(!data)return send({error:"Record not found."},404);
   if(action==="toggle_student"&&data.user_id){const {error:memberError}=await admin.from("school_memberships").update({is_active:active}).eq("school_id",schoolId).eq("user_id",data.user_id);if(memberError)throw memberError;}
   await log(schoolId,action,{record_id:recordId,is_active:active});return send({success:true,message:active?"Access activated.":"Access deactivated."});
  }
  return send({error:"Unknown platform action."},400);
 }catch(error){return send({error:error instanceof Error?error.message:"Unexpected error."},400);}
});