const SUPABASE_URL="https://ipvriimoeuphpuwtlpex.supabase.co";
const SUPABASE_KEY="sb_publishable_o6iCb-Qgo25FoiFMm8qEtg_88ldzIlj";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{storage:window.sessionStorage,storageKey:"edusphere-auth-session",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const modal=document.getElementById("modal"),content=document.getElementById("modal-content"),toast=document.getElementById("toast");
document.getElementById("year").textContent=new Date().getFullYear();
let currentMemberships=[];
let selectedLoginSchoolId=null;
function notify(message){toast.textContent=message;toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),3600)}
async function functionFailureMessage(error,fallback){
 try{
  const response=error?.context;
  if(response){
   const copy=typeof response.clone==="function"?response.clone():response;
   try{const data=await copy.json();if(data?.error)return String(data.error);if(data?.message)return String(data.message);}catch(_){}
   try{const raw=await response.clone().text();if(raw)return raw.slice(0,500);}catch(_){}
  }
 }catch(_){}
 return error?.message||fallback||"The request could not be completed. Please try again.";
}

async function loadAdmissionOcrLibraries(){
 if(!window.Tesseract) await new Promise((ok,bad)=>{const x=document.createElement("script");x.src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";x.onload=ok;x.onerror=()=>bad(new Error("Text reader could not load. Check your internet connection."));document.head.appendChild(x);});
 if(!window.pdfjsLib){await new Promise((ok,bad)=>{const x=document.createElement("script");x.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";x.onload=ok;x.onerror=()=>bad(new Error("PDF reader could not load."));document.head.appendChild(x);});window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";}
}
async function extractAdmissionText(file,onProgress=()=>{}){
 await loadAdmissionOcrLibraries();const parts=[];
 if(file.type==="application/pdf"||file.name.toLowerCase().endsWith(".pdf")){
  const pdf=await window.pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,limit=Math.min(pdf.numPages,8);
  for(let n=1;n<=limit;n++){const page=await pdf.getPage(n),content=await page.getTextContent(),lineMap=new Map();for(const item of content.items){const y=Math.round(item.transform?.[5]||0);lineMap.set(y,(lineMap.get(y)||"")+" "+item.str);}const embedded=[...lineMap.entries()].sort((a,b)=>b[0]-a[0]).map(x=>x[1].trim()).join("\n").trim();if(embedded.length>40){parts.push(embedded);onProgress(Math.round(n/limit*100));continue;}const v=page.getViewport({scale:1.6}),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");canvas.width=v.width;canvas.height=v.height;await page.render({canvasContext:ctx,viewport:v}).promise;const r=await window.Tesseract.recognize(canvas,"eng",{logger:m=>{if(m.status==="recognizing text")onProgress(Math.round(((n-1)+(m.progress||0))/limit*100));}});parts.push(r.data.text||"");}
 }else if(file.type.startsWith("image/")){const r=await window.Tesseract.recognize(file,"eng",{logger:m=>{if(m.status==="recognizing text")onProgress(Math.round((m.progress||0)*100));}});parts.push(r.data.text||"");}else throw new Error("Choose a PDF or image file.");
 return parts.join("\n");
}
function extractAdmissionNames(text){
 const out=[],skip=["name","full name","student name","admission","admission form","registration","date","date of birth","dob","gender","sex","class","arm","s/no","serial number","guardian","parent","phone","address","school","signature","passport","photograph","student list","list of students"];
 for(const raw of String(text||"").split(/\r?\n/)){const v=raw.replace(/^\s*\d+[.)-]?\s*/,"").trim().replace(/\s{2,}/g," ");if(v.length<5||v.length>90||skip.includes(v.toLowerCase())||/\d{3,}/.test(v)||!/^[a-zA-Z][a-zA-Z .,'-]+$/.test(v))continue;if(!out.some(x=>x.toLowerCase()===v.toLowerCase()))out.push(v.toUpperCase());}
 return out.slice(0,500);
}
function admissionFieldValue(text,labels){
 const lines=String(text||"").split(/\r?\n/);for(const label of labels){const line=lines.find(x=>x.trim().toLowerCase().startsWith(label.toLowerCase()));if(line){const cut=line.indexOf(":");if(cut>=0)return line.slice(cut+1).trim();const dash=line.indexOf("-");if(dash>=0)return line.slice(dash+1).trim();}}return "";
}
function fillPermanentAdmissionFromText(text,form){
 const name=admissionFieldValue(text,["student full name","full name","student name","name"]),dob=admissionFieldValue(text,["date of birth","dob"]),gender=admissionFieldValue(text,["gender","sex"]),guardian=admissionFieldValue(text,["guardian name","parent name"]),phone=admissionFieldValue(text,["guardian phone","parent phone","phone number","phone"]);
 if(name)form.elements.full_name.value=name.toUpperCase();if(/^\d{4}-\d{2}-\d{2}$/.test(dob))form.elements.date_of_birth.value=dob;if(/female/i.test(gender))form.elements.gender.value="Female";else if(/male/i.test(gender))form.elements.gender.value="Male";if(guardian)form.elements.guardian_name.value=guardian;if(phone)form.elements.guardian_phone.value=phone.replace(/[^+\d]/g,"");
}
function closeModal(){modal.hidden=true}
let nigeriaLocationsPromise=null;

function loadNigeriaLocations(){
 if(!nigeriaLocationsPromise)nigeriaLocationsPromise=fetch("./data/nigeria_locations.json").then(r=>{if(!r.ok)throw new Error("Could not load Nigeria location directory");return r.json()});
 return nigeriaLocationsPromise;
}
function fillSelect(select,items,placeholder){
 select.innerHTML='<option value="">'+escapeHtml(placeholder)+'</option>'+items.map(item=>'<option value="'+escapeHtml(item)+'">'+escapeHtml(item)+'</option>').join("");
 select.disabled=!items.length;
}
function attachLocationSelectors(form){
 const country=form.elements.country,state=form.elements.state,lga=form.elements.lga,town=form.elements.city;
 if(!country||!state||!lga||!town)return;
 fillSelect(country,["Nigeria"],"Choose country");
 country.value="Nigeria";
 fetch("https://countriesnow.space/api/v0.1/countries").then(r=>r.json()).then(result=>{const selected=country.value;const names=(result.data||[]).map(x=>typeof x==="string"?x:x.country).filter(Boolean);if(names.length){fillSelect(country,[...new Set(["Nigeria",...names])].sort((a,b)=>a.localeCompare(b)),"Choose country");country.value=names.includes(selected)||selected==="Nigeria"?selected:"Nigeria";}}).catch(()=>{});
 const reset=(select,label)=>fillSelect(select,[],label);
 const loadStates=async()=>{
  reset(state,"Loading states…");reset(lga,"Choose a state first");reset(town,"Choose a local area first");
  if(country.value==="Nigeria"){
   try{const data=await loadNigeriaLocations();fillSelect(state,data.states.map(x=>x.name),"Choose state");}
   catch(e){notify(e.message);}
  }else{
   reset(lga,"Not separately used for this country");reset(town,"Loading towns…");
   try{
    const response=await fetch("https://countriesnow.space/api/v0.1/countries/states",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({country:country.value})});
    const result=await response.json();const states=(result.data?.states||[]).map(x=>typeof x==="string"?x:x.name).filter(Boolean);
    fillSelect(state,states,"Choose state");
   }catch(_){reset(state,"States unavailable — retry by changing country");}
  }
 };
 country.addEventListener("change",loadStates);
 state.addEventListener("change",async()=>{
  reset(lga,"Loading local areas…");reset(town,"Choose a local area first");
  lga.disabled=false;
  if(!state.value)return;
  if(country.value==="Nigeria"){
   try{const data=await loadNigeriaLocations();const selected=data.states.find(x=>x.name===state.value);fillSelect(lga,(selected?.lgas||[]).map(x=>x.name),"Choose LGA");}
   catch(e){notify(e.message);}
  }else{
   try{
    const response=await fetch("https://countriesnow.space/api/v0.1/countries/state/cities",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({country:country.value,state:state.value})});
    const result=await response.json();const places=result.data||[];
    fillSelect(lga,["Not applicable"],"Local government / district");lga.value="Not applicable";lga.disabled=true;
    fillSelect(town,places,"Choose town / city");
   }catch(_){reset(lga,"Local areas unavailable");}
  }
 });
 lga.addEventListener("change",async()=>{
  reset(town,"Loading towns…");
  if(!lga.value||country.value!=="Nigeria")return;
  if(country.value==="Nigeria"){
   try{const data=await loadNigeriaLocations();const selected=data.states.find(x=>x.name===state.value)?.lgas.find(x=>x.name===lga.value);fillSelect(town,selected?.areas||[],"Choose town / community");}
   catch(e){notify(e.message);}
  }
 });
 loadStates();
}
function showForm(mode){
 modal.hidden=false;
 const register=mode==="register",developer=mode==="developer",developerRegister=mode==="developer-register";
 content.innerHTML=register?`<h2 id="modal-title">Register your school</h2><p class="sub">Create your secure school owner account. Your school will be submitted for platform approval.</p><form id="school-form"><input name="company_fax" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-10000px" value="">
 <label class="field"><span>School name</span><input name="school" required maxlength="120" placeholder="e.g. Bright Future Academy"></label>
 <label class="field"><span>Your full name</span><input name="fullName" required maxlength="100" placeholder="School proprietor / administrator"></label>
 <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required placeholder="you@school.com"></label>
 <label class="field"><span>Phone number</span><input name="phone" autocomplete="tel" required placeholder="+234..."></label>
 <label class="field"><span>School address</span><input name="address" required placeholder="Street / area"></label>
 <label class="field"><span>Country</span><select name="country" required><option value="Nigeria" selected>Nigeria</option></select></label>
 <label class="field"><span>State</span><select name="state" required disabled><option value="">Loading states…</option></select></label>
 <label class="field"><span>Local Government Area / District</span><select name="lga" required disabled><option value="">Choose a state first</option></select></label>
 <label class="field"><span>Town / community</span><select name="city" required disabled><option value="">Choose an LGA first</option></select></label>
 <label class="field"><span>School registration number (if available)</span><input name="registration_number"></label>
 <label class="field"><span>School type</span><select name="school_type"><option value="private">Private</option><option value="public">Public / Government</option><option value="mission">Mission / Faith-based</option><option value="other">Other</option></select></label>
 <label class="field"><span>School website (optional)</span><input name="website" type="url" placeholder="https://"></label>
 <label class="field"><span>Education level</span><select name="level"><option value="primary_secondary">Primary and secondary</option><option value="primary">Primary only</option><option value="secondary">Secondary only</option></select></label>
 <label class="field"><span>Create password</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label>
 <button class="btn btn-primary" type="submit">Create school account →</button></form>
 <p class="switch-text">Already registered? <button class="text-button" data-action="login">Sign in</button></p>`:
 developerRegister?`<h2 id="modal-title">First Super Admin registration</h2><p class="sub">This one-time setup is reserved for the authorised EduSphere platform owner. Use the email below and create your own private password.</p><form id="developer-register-form">
 <label class="field"><span>Full name</span><input name="fullName" required maxlength="100" autocomplete="name" placeholder="Your full name"></label>
 <label class="field"><span>Authorised email address</span><input name="email" type="email" value="reeceaondowase@gmail.com" readonly></label>
 <label class="field"><span>Create password</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label>
 <button class="btn btn-primary" type="submit">Send verification code →</button></form>
 <p class="exam-hint">After creating your password, EduSphere will email you a verification code. Enter that code on the next screen to activate your one-time Super Admin registration.</p>
 <p class="switch-text">Already registered? <button class="text-button" data-action="developer">Sign in</button></p>`:
 `<h2 id="modal-title">${developer?"Developer sign in":"Welcome back"}</h2><p class="sub">${developer?"Sign in with the authorised EduSphere Super Admin account.":"Sign in to your EduSphere workspace."}</p><form id="login-form">
 <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required placeholder="Your registered email" ${developer?'value="reeceaondowase@gmail.com"':''}></label>
 ${!developer?'<label class="field"><span>Select your school</span><select name="school_id" required><option value="">Loading registered schools…</option></select><small class="field-hint">Choose the school you want to sign in to.</small></label>':''}
 <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required placeholder="Your password"></label>
 <button class="btn btn-primary" type="submit">Sign in securely →</button></form>`;
 content.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>showForm(b.dataset.action)));
 if(developer){
  db.functions.invoke("claim-first-developer",{method:"GET"}).then(({data,error})=>{
   if(!error&&data?.registration_open){
    const p=document.createElement("p");p.className="switch-text";
    p.innerHTML='First-time setup? <button class="text-button" type="button">Register as Super Admin</button>';
    p.querySelector("button").addEventListener("click",()=>showForm("developer-register"));
    content.appendChild(p);
   }
  }).catch(()=>{});
 }
 const form=content.querySelector("form");
 attachLocationSelectors(form);
 if(!developer&&!register&&!developerRegister){
  const schoolSelect=form.querySelector('[name="school_id"]');
  db.from("schools").select("id,name,city,state,status").in("status",["active","pending"]).order("name").then(({data,error})=>{
   if(error){schoolSelect.innerHTML='<option value="">Could not load schools — refresh and try again</option>';schoolSelect.disabled=true;notify("Could not load the school directory: "+error.message);return;}
   const schools=data||[];
   schoolSelect.innerHTML='<option value="">Choose your school</option>'+schools.map(s=>'<option value="'+escapeHtml(s.id)+'">'+escapeHtml(s.name)+((s.city||s.state)?' — '+escapeHtml([s.city,s.state].filter(Boolean).join(", ")):"")+(s.status==="pending"?" (Awaiting approval)":"")+'</option>').join("");
   schoolSelect.disabled=false;
   if(!schools.length){schoolSelect.innerHTML='<option value="">No schools are currently available</option>';schoolSelect.disabled=true;}
  });
 }
 form.addEventListener("submit",async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  button.disabled=true;
  button.textContent=developerRegister?"Creating Super Admin account…":register?"Creating secure account…":"Signing in…";
  try{
   const data=Object.fromEntries(new FormData(form));
   if(developerRegister){
    const {data:auth,error}=await db.auth.signUp({email:data.email,password:data.password,options:{emailRedirectTo:`${window.location.origin}${window.location.pathname}`,data:{full_name:data.fullName}}});
    if(error&&/already registered|already been registered|user exists/i.test(error.message||"")){
     const otp=await db.auth.signInWithOtp({email:data.email,options:{shouldCreateUser:false}});
     if(otp.error)throw otp.error;
     showDeveloperVerification(data.email,data.fullName,data.password,"email");
    }else if(error)throw error;
    else if(auth.session){
     const claim=await db.functions.invoke("claim-first-developer",{body:{action:"claim",full_name:data.fullName}});
     if(claim.error)throw new Error(claim.error.message||"Could not activate Super Admin access.");
     notify("Super Admin registration completed.");
     await loadWorkspace();
    }else{
     showDeveloperVerification(data.email,data.fullName,data.password,"signup");
    }
   }else if(register){
    const result=await db.functions.invoke("school-registration",{body:{action:"register_school",school:data.school,full_name:data.fullName,email:data.email,phone:data.phone,address:data.address,country:data.country,state:data.state,lga:data.lga,city:data.city,registration_number:data.registration_number,school_type:data.school_type,website:data.website,level:data.level,password:data.password,company_fax:data.company_fax||""}});
    if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"School registration could not be completed.");
    content.innerHTML='<div class="success-panel"><span class="role-login-icon">🏫</span><h2>Registration submitted</h2><p class="sub">'+escapeHtml(result.data?.message||"Your school registration has been received and is awaiting platform approval.")+'</p><p>Your login account has already been created. You do not need to verify your email. Once the developer approves the school, sign in using the email address and password you created.</p><button class="btn btn-primary" id="school-registration-login">Continue to sign in</button></div>';
    document.getElementById("school-registration-login").onclick=()=>showForm("login");
   }else{
    selectedLoginSchoolId=developer?null:data.school_id;
    const {data:auth,error}=await db.auth.signInWithPassword({email:data.email,password:data.password});if(error)throw error;
    if(developer){
     const claim=await db.functions.invoke("claim-first-developer");
     if(claim.error)throw new Error(claim.error.message||"This account is not authorised as the EduSphere Super Admin.");
    }else{
     await provisionSchool();
    }
    await loadWorkspace();
   }
  }catch(err){
   notify(err.message||"Something went wrong. Please try again.");
   button.disabled=false;
   button.textContent=developerRegister?"Create Super Admin account →":register?"Create school account →":"Sign in securely →";
  }
 });
}
async function showDeveloperVerification(email,fullName,password,otpType){
 content.innerHTML='<h2>Verify your email with code</h2><p class="sub">We sent a verification code to <b>'+escapeHtml(email)+'</b>. Enter the code from your email below to finish setting up your EduSphere Super Admin account.</p><form id="developer-verify-form"><label class="field"><span>Email verification code</span><input name="token" inputmode="numeric" autocomplete="one-time-code" required minlength="6" maxlength="8" placeholder="Enter the code from your email"></label><button class="btn btn-primary" type="submit">Verify email and activate account →</button></form><button class="btn btn-quiet" id="developer-resend-code" type="button">Resend verification code</button><p class="switch-text" id="developer-resend-status">If the email has not arrived, check spam or promotions. You can request another code after the cooldown.</p>';
 const form=document.getElementById("developer-verify-form");
 const resend=document.getElementById("developer-resend-code");
 const resendStatus=document.getElementById("developer-resend-status");
 let resendTimer=null;
 const startResendCooldown=()=>{resend.disabled=true;let left=60;resend.textContent='Resend code in '+left+'s';resendTimer=setInterval(()=>{left--;if(left<=0){clearInterval(resendTimer);resend.disabled=false;resend.textContent='Resend verification code';}else resend.textContent='Resend code in '+left+'s';},1000);};
 startResendCooldown();
 resend.onclick=async()=>{resend.disabled=true;resend.textContent='Sending code…';resendStatus.textContent='Requesting a new verification code…';try{const result=otpType==='signup'?await db.auth.resend({type:'signup',email}):await db.auth.signInWithOtp({email,options:{shouldCreateUser:false}});if(result.error)throw result.error;resendStatus.textContent='A new code has been requested. Check your inbox, spam and promotions folders.';startResendCooldown();}catch(err){const message=err.message||'Could not resend the code.';resendStatus.textContent=message.toLowerCase().includes('rate limit')?'Email sending limit reached. Wait before requesting again; the resend button will not bypass the provider limit.':message;resend.disabled=false;resend.textContent='Resend verification code';}};

 form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector("button"),token=new FormData(form).get("token").trim();btn.disabled=true;btn.textContent="Verifying email…";
  try{
   const verified=await db.auth.verifyOtp({email,token,type:otpType});
   if(verified.error)throw verified.error;
   if(otpType==="email"){const changed=await db.auth.updateUser({password});if(changed.error)throw changed.error;}
   const claim=await db.functions.invoke("claim-first-developer",{body:{action:"claim",full_name:fullName}});
   if(claim.error)throw new Error(claim.error.message||"Email verified, but Super Admin activation failed. Please contact support.");
   notify("Email verified. Super Admin account activated.");
   await loadWorkspace();
  }catch(err){notify(err.message||"The code could not be verified. Check it and try again.");btn.disabled=false;btn.textContent="Verify email and activate account →";}
 };
}
async function provisionSchool(){
 const {data:{session}}=await db.auth.getSession();if(!session)return;
 const meta=session.user.user_metadata||{};if(!meta.school_name||!meta.full_name)return;
 const {error}=await db.functions.invoke("provision-school");if(error)throw new Error(error.message||"Could not finish school setup.");
}
async function attachEnvironmentLogout(){
 const head=document.querySelector("main .workspace-head");
 if(!head||head.querySelector("#environment-signout"))return;
 const button=document.createElement("button");button.type="button";button.id="environment-signout";button.className="btn btn-outline";button.textContent="Sign out";
 head.appendChild(button);
 button.onclick=async()=>{button.disabled=true;button.textContent="Signing out…";const {error}=await db.auth.signOut({scope:"local"});if(error){notify(error.message);button.disabled=false;button.textContent="Sign out";return;}location.reload();};
}
async function loadWorkspace(){
 const {data:{user}}=await db.auth.getUser();if(!user)return;
 const developerResult=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});if(!developerResult.error&&developerResult.data?.schools){await renderDeveloperDashboard(developerResult.data.schools,user);return;}
 const {data:members,error}=await db.from("school_memberships").select("role,school_id,is_active,schools(id,name,status)").eq("user_id",user.id).eq("is_active",true);
 if(error)throw error;
 currentMemberships=members||[];
 if(selectedLoginSchoolId){
  currentMemberships=currentMemberships.filter(m=>m.school_id===selectedLoginSchoolId);
  if(!currentMemberships.length){
   const {data:chosen}=await db.from("schools").select("name").eq("id",selectedLoginSchoolId).maybeSingle();
   const schoolName=chosen?.name||"the selected school";
   closeModal();
   document.querySelector("main").innerHTML='<section class="workspace"><div class="workspace-note"><h2>School access not assigned</h2><p>Your login was successful, but this account is not assigned to '+escapeHtml(schoolName)+'. Please select the school linked to your account.</p><button class="btn btn-primary" id="choose-school-again">Sign out and choose another school</button></div></section>';
   document.getElementById("choose-school-again").onclick=async()=>{selectedLoginSchoolId=null;await db.auth.signOut({scope:"local"});location.reload();};
   return;
  }
 }
 closeModal();
 if(!currentMemberships.length){content.innerHTML='<h2>Account awaiting access</h2><p class="sub">Your account is signed in, but it is not yet connected to a school. Ask your school administrator for an invitation.</p>';modal.hidden=false;return;}
 const name=user.user_metadata?.full_name||user.email;
 document.querySelector("main").innerHTML=`<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">YOUR EDUSPHERE WORKSPACE</span><h1>Welcome, ${escapeHtml(name)}</h1><p>Choose a school workspace to continue.</p></div><button class="btn btn-outline" id="signout">Sign out</button></div><div class="workspace-grid">${currentMemberships.map(m=>`<article class="workspace-card"><span class="workspace-icon">🏫</span><h3>${escapeHtml(m.schools?.name||"School")}</h3><p>${escapeHtml(m.role.replaceAll("_"," "))}</p><span class="status-tag">${escapeHtml(m.schools?.status||"active")}</span>${m.schools?.status==="active"?'<button class="btn btn-primary open-school" data-school="'+m.school_id+'">Open school →</button>':'<button class="btn btn-outline" type="button" disabled>Awaiting platform approval</button><small>Your school workspace will unlock after the EduSphere developer approves the registration.</small>'}</article>`).join("")}</div><div class="workspace-note"><b>Next:</b> School dashboards, student records, lessons, notes, assignments and examinations are being activated in stages.</div></section>`;
 document.getElementById("signout").onclick=async()=>{await db.auth.signOut({scope:"local"});location.reload()};
 document.querySelectorAll(".open-school").forEach(b=>b.onclick=()=>showSchoolRoleChooser(b.dataset.school));
}
async function renderDeveloperDashboard(schools,user){
 closeModal();currentMemberships=[];const main=document.querySelector("main");
 const cards=schools.map(s=>{const people=s.memberships||[],owners=people.filter(x=>x.role==="school_owner"),admins=people.filter(x=>x.role==="school_admin"),accounts=[...owners,...admins],pending=accounts.filter(x=>!x.email_confirmed_at).length;
 const rows=people.length?people.map(x=>'<div class="school-invite-row"><div><b>'+escapeHtml(x.full_name||x.email||x.role)+'</b><small>'+escapeHtml(x.email||"Email unavailable")+' · '+escapeHtml(x.role.replaceAll("_"," "))+'</small></div><span class="status-tag '+(x.email_confirmed_at?'status-active':'status-pending')+'">'+(x.email_confirmed_at?'Login ready':'Login setup needed')+'</span>'+(x.user_id!==user.id?(["school_owner","school_admin"].includes(x.role)?(!x.email_confirmed_at?'<button type="button" class="btn btn-primary activate-school-user" data-school="'+s.id+'" data-user="'+x.user_id+'">Activate existing login</button>':'')+'<button type="button" class="btn btn-outline set-school-user-password" data-school="'+s.id+'" data-user="'+x.user_id+'">Reset login password</button>':'')+'<button type="button" class="btn btn-outline remove-platform-user" data-school="'+s.id+'" data-user="'+x.user_id+'" data-email="'+escapeHtml(x.email||"")+'">Remove user</button>':'<small>Current developer account</small>')+(["school_owner","school_admin"].includes(x.role)?'<form class="school-account-activation-form" data-school="'+s.id+'" data-user="'+x.user_id+'" hidden><input type="password" name="password" minlength="8" required autocomplete="new-password" placeholder="Enter new password (8+ characters)"><input type="password" name="confirm_password" minlength="8" required autocomplete="new-password" placeholder="Confirm new password"><button type="submit" class="btn btn-primary">Save new password</button><small>The new password takes effect immediately.</small></form>':'')+'</div>').join(""):'<p class="empty-state">No user accounts are assigned to this school yet.</p>';
 return '<article class="developer-school-card"><button type="button" class="registered-school-open" data-id="'+s.id+'" aria-expanded="false"><span class="developer-card-head"><span class="role-login-icon">🏫</span><span class="status-tag status-'+escapeHtml(s.status)+'">'+escapeHtml(s.status)+'</span></span><span class="registered-school-name">'+escapeHtml(s.name)+'</span><span class="registered-school-address">'+escapeHtml([s.address,s.city,s.state,s.country].filter(Boolean).join(", "))+'</span><span class="developer-school-meta"><span>Owner accounts: '+owners.length+'</span><span>School admins: '+admins.length+'</span><span>Registered: '+new Date(s.created_at).toLocaleDateString()+'</span><span>Accounts needing setup: '+pending+'</span></span><span class="registered-school-hint">View school and account details ↓</span></button><div class="registered-school-details" id="school-details-'+s.id+'" hidden><div class="school-detail-grid"><div><small>School email</small><b>'+escapeHtml(s.email||"Not provided")+'</b></div><div><small>Contact person</small><b>'+escapeHtml(s.contact_person||"Not provided")+'</b></div><div><small>Phone</small><b>'+escapeHtml(s.phone||"Not provided")+'</b></div><div><small>Registration number</small><b>'+escapeHtml(s.registration_number||"Not provided")+'</b></div><div><small>School type</small><b>'+escapeHtml(s.school_type||"Not provided")+'</b></div><div><small>Website</small><b>'+escapeHtml(s.website||"Not provided")+'</b></div></div><h4>School user accounts and access</h4><div class="school-invite-list">'+rows+'</div></div><div class="developer-actions">'+(s.status==="active"?'<button class="btn btn-outline school-suspend" data-id="'+s.id+'">Restrict school</button>':s.status==="suspended"?'<button class="btn btn-primary school-approve" data-id="'+s.id+'">Restore school access</button><button type="button" class="btn btn-outline school-delete" data-id="'+s.id+'">Delete account</button>':s.status==="deleted"?'<button type="button" class="btn btn-primary school-restore" data-id="'+s.id+'">Restore deleted account</button>':'<button class="btn btn-primary school-approve" data-id="'+s.id+'">Approve school</button>')+'<button class="btn btn-outline assign-admin" data-id="'+s.id+'" '+(s.status!=="active"?'disabled':'')+'>＋ Assign school admin</button></div><form class="assign-admin-form" data-school="'+s.id+'" hidden><input name="full_name" required placeholder="Administrator full name"><input name="email" type="email" required placeholder="Administrator email"><input name="phone" placeholder="Phone (optional)"><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Set password (at least 8 characters)"><input name="confirm_password" type="password" minlength="8" required autocomplete="new-password" placeholder="Confirm password"><p class="admin-create-feedback" role="alert" aria-live="polite"></p><button class="btn btn-primary" type="submit">Create administrator account</button></form></article>';
 }).join("");
 main.innerHTML='<section class="developer-dashboard"><div class="workspace-head"><div><span class="eyebrow">EDUSPHERE PLATFORM CONTROL</span><h1>Developer dashboard</h1><p>Welcome, '+escapeHtml(user.user_metadata?.full_name||user.email)+' · Approve schools, assign administrators and control access.</p></div><button class="btn btn-outline" id="developer-signout">Sign out</button></div><div class="developer-summary"><button type="button" class="developer-filter-card" data-filter="all"><b>'+schools.length+'</b><span>Registered schools</span></button><button type="button" class="developer-filter-card" data-filter="pending"><b>'+schools.filter(s=>s.status==="pending").length+'</b><span>Awaiting approval</span></button><button type="button" class="developer-filter-card" data-filter="active"><b>'+schools.filter(s=>s.status==="active").length+'</b><span>Active schools</span></button><button type="button" class="developer-filter-card" data-filter="suspended"><b>'+schools.filter(s=>s.status==="suspended").length+'</b><span>Restricted schools</span></button><button type="button" class="developer-filter-card" data-filter="deleted"><b>'+schools.filter(s=>s.status==="deleted").length+'</b><span>Deleted accounts</span></button></div><div class="developer-school-filters"><button type="button" class="btn btn-outline" data-filter="all">All</button><button type="button" class="btn btn-outline" data-filter="pending">Pending</button><button type="button" class="btn btn-outline" data-filter="active">Active</button><button type="button" class="btn btn-outline" data-filter="suspended">Restricted</button><button type="button" class="btn btn-outline" data-filter="deleted">Deleted</button></div><div class="developer-heading"><div><span class="eyebrow">CREATE ACCOUNTS</span><h2>Register a school and owner account</h2><p>The developer creates the owner login and sets its password. No confirmation email is required.</p></div></div><form id="developer-school-create" class="assign-admin-form"><input name="name" required placeholder="School name"><input name="contact_person" required placeholder="Owner full name"><input name="email" type="email" required placeholder="Owner email"><input name="phone" placeholder="Phone number"><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Set password (at least 8 characters)"><input name="confirm_password" type="password" minlength="8" required autocomplete="new-password" placeholder="Confirm password"><button class="btn btn-primary" type="submit">Create account</button><p class="exam-hint">The developer must securely give the owner their login email and password. The school will still await platform approval.</p></form><div class="developer-heading"><div><span class="eyebrow">SCHOOL REGISTRATION</span><h2>Registered schools</h2><p>Open any school to review its registration details and account status.</p></div></div><div class="developer-school-grid">'+(cards||'<p class="empty-state">No schools have registered yet.</p>')+'</div></section>';
 document.getElementById("developer-signout").onclick=async()=>{await db.auth.signOut({scope:"local"});location.reload()};
 const schoolCreate=document.getElementById("developer-school-create");schoolCreate.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(schoolCreate)),btn=schoolCreate.querySelector("button");if(d.password!==d.confirm_password){notify("The passwords do not match.");return;}btn.disabled=true;btn.textContent="Creating account…";const r=await db.functions.invoke("platform-console",{body:{action:"register_school",name:d.name,contact_person:d.contact_person,email:d.email,phone:d.phone,password:d.password}});if(r.error||r.data?.error){notify(r.data?.error||r.error?.message||"Could not create school account.");btn.disabled=false;btn.textContent="Create account";}else{notify(r.data.message);const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});if(!fresh.error)renderDeveloperDashboard(fresh.data.schools,user);}};
 main.querySelectorAll(".registered-school-open").forEach(b=>b.onclick=()=>{const p=document.getElementById("school-details-"+b.dataset.id),open=p.hidden;p.hidden=!open;b.setAttribute("aria-expanded",String(open));});
 main.querySelectorAll(".school-approve,.school-suspend,.school-delete,.school-restore").forEach(b=>b.onclick=async()=>{const action=b.classList.contains("school-suspend")?"suspend_school":b.classList.contains("school-delete")?"delete_school_account":b.classList.contains("school-restore")?"restore_school_account":"approve_school";const message=action==="suspend_school"?"Restrict this school's access?":action==="delete_school_account"?"Move this restricted school account to Deleted? It remains recoverable.":"Restore this school account and activate access?";if(!confirm(message))return;b.disabled=true;const r=await db.functions.invoke("platform-console",{body:{action,school_id:b.dataset.id}});if(r.error||r.data?.error){notify(r.data?.error||r.error?.message||"Could not update school.");b.disabled=false;return;}notify(r.data.message);const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});if(!fresh.error)renderDeveloperDashboard(fresh.data.schools,user);});
 main.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{const filter=b.dataset.filter;main.querySelectorAll(".developer-school-card").forEach(card=>{card.hidden=filter!=="all"&&card.dataset.status!==filter;});main.querySelectorAll("[data-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.filter===filter)));const list=main.querySelector(".developer-school-grid");if(list)list.scrollIntoView({behavior:"smooth",block:"start"});});
 main.querySelectorAll(".developer-school-card").forEach(card=>{const id=card.querySelector(".registered-school-open")?.dataset.id;card.dataset.status=schools.find(x=>x.id===id)?.status||"unknown";});
 main.querySelectorAll(".assign-admin").forEach(b=>b.onclick=()=>{const form=main.querySelector('.assign-admin-form[data-school="'+b.dataset.id+'"]');form.hidden=!form.hidden;});
 main.querySelectorAll(".assign-admin-form[data-school]").forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button"),feedback=form.querySelector(".admin-create-feedback");
  feedback.textContent="";feedback.className="admin-create-feedback";
  if(d.password!==d.confirm_password){feedback.textContent="The passwords do not match. Please enter the same password in both fields.";feedback.classList.add("is-error");notify(feedback.textContent);return;}
  btn.disabled=true;btn.textContent="Creating administrator account…";
  try{
   const r=await db.functions.invoke("platform-console",{body:{action:"assign_school_admin",school_id:form.dataset.school,full_name:d.full_name,email:d.email,phone:d.phone,password:d.password}});
   if(r.error||r.data?.error){
    const message=r.data?.error||await functionFailureMessage(r.error,"Could not create administrator account.");
    feedback.textContent=message;feedback.classList.add("is-error");notify(message);
    btn.disabled=false;btn.textContent="Create administrator account";return;
   }
   feedback.textContent=r.data?.message||"Administrator account created successfully.";feedback.classList.add("is-success");notify(feedback.textContent);
   const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});
   if(fresh.error){const message=await functionFailureMessage(fresh.error,"Account created, but the dashboard could not refresh.");feedback.textContent+=" "+message;btn.disabled=false;btn.textContent="Create administrator account";return;}
   renderDeveloperDashboard(fresh.data.schools,user);
  }catch(error){
   const message=await functionFailureMessage(error,"A network or server error interrupted account creation. Check your connection and try again.");
   feedback.textContent=message;feedback.classList.add("is-error");notify(message);btn.disabled=false;btn.textContent="Create administrator account";
  }
 });
 main.querySelectorAll(".activate-school-user").forEach(b=>b.onclick=async()=>{
  if(!confirm("Activate this account and keep its existing password? The user will no longer need email verification."))return;
  b.disabled=true;b.textContent="Activating…";
  try{const r=await db.functions.invoke("platform-console",{body:{action:"activate_school_user_account",school_id:b.dataset.school,user_id:b.dataset.user,keep_existing_password:true}});
   if(r.error||r.data?.error)throw new Error(r.data?.error||r.error?.message||"Could not activate account.");
   notify(r.data.message||"Account activated.");const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});
   if(!fresh.error)renderDeveloperDashboard(fresh.data.schools,user);else{b.disabled=false;b.textContent="Activate existing login";}
  }catch(error){notify(error.message||"Could not activate account.");b.disabled=false;b.textContent="Activate existing login";}
 });
 main.querySelectorAll(".set-school-user-password").forEach(b=>b.onclick=()=>{const form=b.closest(".school-invite-row")?.querySelector(".school-account-activation-form");if(form)form.hidden=!form.hidden;});
 main.querySelectorAll(".school-account-activation-form").forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button");
  if(d.password!==d.confirm_password){notify("The passwords do not match.");return;}
  if(d.password.length<8){notify("Use at least 8 characters for the password.");return;}
  btn.disabled=true;btn.textContent="Activating…";
  try{const r=await db.functions.invoke("platform-console",{body:{action:"activate_school_user_account",school_id:form.dataset.school,user_id:form.dataset.user,password:d.password}});
   if(r.error||r.data?.error)throw new Error(r.data?.error||r.error?.message||"Could not activate account.");
   notify(r.data.message||"Account activated.");const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});
   if(!fresh.error)renderDeveloperDashboard(fresh.data.schools,user);else{btn.disabled=false;btn.textContent="Activate account";}
  }catch(error){notify(error.message||"Could not activate account.");btn.disabled=false;btn.textContent="Activate account";}
 });
 main.querySelectorAll(".remove-platform-user").forEach(b=>b.onclick=async()=>{const email=b.dataset.email||"this user";if(!confirm("PERMANENTLY REMOVE "+email+" from EduSphere? This deletes the user's sign-in account and removes access across all schools. This cannot be undone."))return;b.disabled=true;b.textContent="Removing…";const r=await db.functions.invoke("platform-console",{body:{action:"delete_user",school_id:b.dataset.school,user_id:b.dataset.user}});if(r.error||r.data?.error){notify(r.data?.error||r.error?.message||"Could not remove this user.");b.disabled=false;b.textContent="Remove user";return;}notify(r.data.message||"User removed.");const fresh=await db.functions.invoke("platform-console",{body:{action:"list_schools"}});if(!fresh.error)renderDeveloperDashboard(fresh.data.schools,user);});

}
function showSchoolRoleChooser(id){
 const m=currentMemberships.find(x=>x.school_id===id);if(!m)return;if(m.schools?.status==="suspended"){notify("This school has been suspended by the EduSphere developer.");return;}
 const school=m.schools||{},main=document.querySelector("main");
 if(school.status==="pending"){main.innerHTML='<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">SCHOOL REGISTRATION REVIEW</span><h1>'+escapeHtml(school.name)+'</h1><p>Your school application has been received and is awaiting EduSphere developer approval.</p></div><span class="status-tag status-pending">Pending approval</span></div><div class="workspace-note">You will be able to open the full school dashboard after the developer approves your school registration. Please check back later.</div><button class="btn btn-outline" id="back-schools">Back to my account</button></section>';document.getElementById("back-schools").onclick=loadWorkspace;attachEnvironmentLogout();return;}
 const roles=[
  {key:"school_admin",title:"School Admin",icon:"🏫",desc:"School settings, staff, classes, examinations and reports",allowed:["school_owner","school_admin"]},
  {key:"class_teacher",title:"Class Teacher",icon:"👩‍🏫",desc:"Class activities, subjects, questions and examinations",allowed:["teacher","class_teacher"]},
  {key:"form_master",title:"Form Master / Mistress",icon:"📋",desc:"Class supervision, examination monitoring and result compilation",allowed:["form_master"]},
  {key:"student",title:"Student",icon:"🎓",desc:"Lessons, assignments, examinations and personal results",allowed:["student"]}
 ];
 main.innerHTML=`<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">SCHOOL PORTAL ACCESS</span><h1>${escapeHtml(school.name)}</h1><p>Select the account workspace you have been assigned by this school.</p></div><button class="btn btn-outline" id="back-schools">My schools</button></div><div class="role-login-grid">${roles.map(r=>{const allowed=r.allowed.includes(m.role);return '<article class="role-login-card '+(allowed?'role-available':'role-locked')+'"><div class="role-login-icon">'+r.icon+'</div><h3>'+r.title+'</h3><p>'+r.desc+'</p><button class="btn '+(allowed?'btn-primary':'btn-outline')+' role-enter" data-role="'+r.key+'" '+(allowed?'':'disabled')+'>'+(allowed?'Enter as '+r.title:'Not assigned to this account')+' →</button></article>';}).join("")}</div><p class="role-access-note">For security, each button only opens a role linked to your signed-in school account. Ask your school administrator to create or assign another staff or student account if needed.</p><button class="btn btn-outline" id="role-signout">Sign out</button></section>`;
 document.getElementById("back-schools").onclick=loadWorkspace;
 document.getElementById("role-signout").onclick=async()=>{await db.auth.signOut({scope:"local"});location.reload()};
 main.querySelectorAll(".role-enter:not(:disabled)").forEach(b=>b.onclick=()=>showSchoolDashboard(id,b.dataset.role));
}
async function showSchoolDashboard(id,portalRole){
 const membership=currentMemberships.find(x=>x.school_id===id);if(!membership)return;
 const permitted={school_admin:["school_owner","school_admin"],class_teacher:["teacher","class_teacher"],form_master:["form_master"],student:["student"]};
 if(membership.schools?.status==="suspended"){notify("This school is suspended. Contact EduSphere support.");return;}
 if(!permitted[portalRole]?.includes(membership.role)){notify("This account is not assigned to that school role.");return;}
 const m={...membership,role:portalRole==="school_admin"?membership.role:portalRole};
 const school=m.schools||{},main=document.querySelector("main"),canManage=["school_owner","school_admin"].includes(m.role),isStaff=["teacher","class_teacher","form_master","sub_admin"].includes(m.role);let isFormTeacher=["form_master","class_teacher","sub_admin"].includes(m.role);
  const {data:{user:activeUser}}=await db.auth.getUser();let staffSubjectAssignments=[],staffFormClassIds=[],staffFormAssignments=[],staffSubAdminClassIds=[];if(isStaff){const [sa,fa,sub]=await Promise.all([db.from("teacher_subject_assignments").select("class_id,arm_id,subject_id").eq("school_id",id).eq("teacher_user_id",activeUser.id),db.from("class_form_teachers").select("class_id,arm_id").eq("school_id",id).eq("teacher_user_id",activeUser.id),db.from("class_sub_admins").select("class_id").eq("school_id",id).eq("user_id",activeUser.id)]);if(sa.error||fa.error||sub.error){notify((sa.error||fa.error||sub.error).message);return;}staffSubjectAssignments=sa.data||[];staffFormAssignments=fa.data||[];staffSubAdminClassIds=(sub.data||[]).map(x=>x.class_id);staffFormClassIds=[...new Set([...staffFormAssignments.map(x=>x.class_id),...staffSubAdminClassIds])];isFormTeacher=isFormTeacher||staffFormAssignments.length>0;}
 main.innerHTML='<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">SCHOOL CONTROL CENTRE</span><h1>'+escapeHtml(school.name)+'</h1><p>Role: '+escapeHtml(m.role.replaceAll("_"," "))+' · Approval: '+escapeHtml(school.status)+'</p></div><button class="btn btn-outline" id="back-schools">My schools</button></div><button type="button" class="btn btn-primary lesson-jump" id="open-lessons">📚 Lessons &amp; Notes</button><div class="school-tools" id="school-lessons"><div class="tool-heading"><div><span class="eyebrow">ACADEMIC SETUP</span><h2>Build your classrooms</h2><p>Create the classes, subjects and learning materials your school uses.</p></div><span class="status-tag">'+escapeHtml(school.status)+'</span></div><div class="tool-columns"><form class="tool-form" id="class-form"><h3>＋ Add a class</h3><label>Class name<input name="name" required maxlength="60" placeholder="e.g. Primary 4"></label><label>Education level<select name="level" required><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="nursery">Nursery</option></select></label><button class="btn btn-primary" type="submit">Save class</button></form><form class="tool-form" id="subject-form"><h3>＋ Add a subject</h3><label>Subject name<input name="name" required maxlength="80" placeholder="e.g. Mathematics"></label><label>Subject code (optional)<input name="code" maxlength="20" placeholder="e.g. MTH"></label><button class="btn btn-primary" type="submit">Save subject</button></form></div><div class="tool-columns lesson-column"><form class="tool-form" id="lesson-form"><h3>＋ Create a lesson or note</h3><div class="lesson-create-choice"><button type="button" class="btn btn-outline" id="lesson-ai-generate">✦ Create directly with AI</button><span>or upload your own material below</span></div><label>Lesson title<input name="title" required maxlength="140" placeholder="e.g. Fractions and decimals"></label><label>Class<select name="class_id" id="lesson-class"><option value="">All classes / not assigned</option></select></label><label>Subject<select name="subject_id" id="lesson-subject"><option value="">Choose a subject (optional)</option></select></label><label>AI instructions / learning objectives (optional)<textarea name="ai_instructions" rows="3" placeholder="Tell AI the topic, class level, objectives, duration and teaching approach…"></textarea></label><label>Lesson notes<textarea name="body" rows="6" placeholder="Write your lesson here, or use Create directly with AI…"></textarea></label><div class="lesson-upload-box"><b>📎 Upload existing lesson material</b><small>PDF, Word, PowerPoint or text · Maximum 20 MB</small><input name="lesson_file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain"></div><label>External resource link (optional)<input name="resource_url" type="url" placeholder="https://…"></label><label class="check-label"><input name="published" type="checkbox"> Publish this lesson to the school</label><button class="btn btn-primary" type="submit">Save lesson</button></form><div class="tool-list"><h3>School classes</h3><div id="class-list" class="data-list"><p>Loading classes…</p></div><h3>Subjects</h3><div id="subject-list" class="data-list"><p>Loading subjects…</p></div></div></div><div class="tool-list lesson-list"><h3>Lessons & notes</h3><div id="lesson-list" class="data-list"><p>Loading lessons…</p></div></div></div><section class="admin-controls" id="admin-controls"><div class="tool-heading"><div><span class="eyebrow">SCHOOL ADMINISTRATION</span><h2>Manage classes, staff and students</h2><p>Activate or deactivate accounts and classes without deleting school records.</p></div></div><div class="admin-control-grid"><article class="admin-control-panel"><h3>Classes</h3><div id="admin-class-list">Loading…</div></article><article class="admin-control-panel"><h3>Teachers and form masters</h3><div id="admin-staff-list">Loading…</div></article><article class="admin-control-panel"><h3>Students</h3><div id="admin-student-list">Loading…</div></article></div></section><section class="exam-centre" id="exam-centre"><div class="exam-heading"><div><span class="eyebrow">EXAMINATION MANAGEMENT</span><h2>Exams, marks & result compilation</h2><p>Prepare question banks, set examinations, review submissions and compile scores.</p></div><span class="exam-chip">Academic tools</span></div><div id="exam-centre-content"><p class="empty-state">Loading examination tools…</p></div></section><div class="workspace-note">School status: <b>'+escapeHtml(school.status)+'</b>. New schools remain pending until the EduSphere platform team approves them.</div></section>';
 void renderExamCentre(id,m.role);
 document.getElementById("back-schools").onclick=loadWorkspace;
 attachEnvironmentLogout();
 if(!canManage){document.querySelector(".school-tools").hidden=true;document.getElementById("admin-controls").hidden=true;document.querySelector(".lesson-jump").hidden=true;}
 const overview=document.createElement("section");overview.className="edu-role-overview";overview.innerHTML="<div class='edu-overview-top'><div><span class='eyebrow'>"+(canManage?"SCHOOL MANAGEMENT OVERVIEW":m.role==="form_master"?"FORM TEACHER WORKSPACE":m.role==="student"?"STUDENT LEARNING SPACE":"TEACHER WORKSPACE")+"</span><h2>"+(canManage?"Your school at a glance":m.role==="form_master"?"Your assigned class":"Your learning and teaching space")+"</h2><p>"+(canManage?"A live overview of school operations and academic activity.":m.role==="form_master"?"Review class records from all subject teachers and enter marks only for subjects assigned to you.":"Work with your assigned classes and subjects.")+"</p></div><span class='edu-live-pill'>● SCHOOL WORKSPACE</span></div><div class='edu-stat-grid' id='edu-stat-grid'></div><div class='edu-quick-grid' id='edu-quick-grid'></div>";document.querySelector(".workspace").insertBefore(overview,document.querySelector(".school-tools"));
 const stats=await Promise.all([db.rpc("school_student_directory",{p_school_id:id}),db.from("school_memberships").select("user_id",{count:"exact",head:true}).eq("school_id",id).eq("is_active",true).in("role",["teacher","class_teacher","form_master","sub_admin"]),db.from("classes").select("id",{count:"exact",head:true}).eq("school_id",id).eq("is_active",true),db.from("subjects").select("id",{count:"exact",head:true}).eq("school_id",id)]);const vals=[(stats[0].data||[]).filter(x=>x.is_active).length,...stats.slice(1).map(x=>x.count||0)];document.getElementById("edu-stat-grid").innerHTML=[["👩‍🎓",vals[0],"Total students","students-directory"],["👩‍🏫",vals[1],"Teaching staff","staff-directory"],["🏫",vals[2],"Active classes","classes-browser"],["📚",vals[3],"Registered subjects","subjects-directory"]].map(x=>"<button type='button' class='edu-stat-card' data-target='"+x[3]+"'><span>"+x[0]+"</span><b>"+x[1]+"</b><small>"+x[2]+"</small><em>View details →</em></button>").join("");
 let openDashboardModule;
 const quick=canManage?[["📋","Records","open-records"],["🎓","Admissions","open-admissions"],["🏫","Registered classes","classes-browser"],["👥","Staff management","staff-management"],["🧪","Examinations","exam-centre"],["📚","Lessons & notes","open-lessons"],["⚙️","Academic setup","school-lessons"]]:[["📋",isFormTeacher?"Class records":"My records","open-records"],["🧪","Examinations","exam-centre"],["📚","Lessons & notes","open-lessons"]];
 document.getElementById("edu-quick-grid").innerHTML=quick.map(x=>"<button type='button' class='edu-quick-card' data-target='"+x[2]+"'><span>"+x[0]+"</span><b>"+x[1]+"</b><small>Open workspace →</small></button>").join("");
 document.getElementById("edu-quick-grid").onclick=e=>{const b=e.target.closest("[data-target]");if(b)openDashboardModule(b.dataset.target);};document.getElementById("edu-stat-grid").onclick=e=>{const b=e.target.closest("[data-target]");if(b)openDashboardModule(b.dataset.target);};

 let classBrowser=null,staffWorkspace=null,directoryWorkspace=null,reloadStaffManagement=()=>{};
 staffWorkspace=document.createElement("section");staffWorkspace.className="edu-module-page";staffWorkspace.hidden=true;
 staffWorkspace.innerHTML="";
 document.querySelector(".workspace").appendChild(staffWorkspace);
 
staffWorkspace.innerHTML="<button type='button' class='btn btn-outline edu-page-back' id='edu-staff-back'>← Back to dashboard</button><div class='edu-module-heading'><span class='eyebrow'>PEOPLE & ACCESS</span><h2>Staff management</h2><p>Register staff, view current staff accounts and assign roles and teaching responsibilities.</p></div><div class='edu-staff-tabbar'><button type='button' class='active' data-staff-tab='existing'>Existing staff</button><button type='button' data-staff-tab='register'>Register new staff</button><button type='button' data-staff-tab='assign'>Assign responsibilities</button></div><section class='edu-staff-pane' data-staff-pane='existing'><div class='edu-staff-directory-head'><div><h3>Existing staff accounts</h3><p>View login email, role and access status. Existing passwords cannot be retrieved; use Reset password to issue new credentials.</p></div><button type='button' class='btn btn-outline' id='edu-staff-refresh'>Refresh staff list</button></div><div id='edu-staff-directory-list'><p class='empty-state'>Loading staff accounts…</p></div></section><section class='edu-staff-pane' data-staff-pane='register' hidden><div class='edu-staff-formcard'><h3>Register a new staff member</h3><p>Create an active account directly without email confirmation.</p><form id='edu-staff-register-form' class='edu-create-form'><label>Full name<input name='full_name' required></label><label>Login email<input name='email' type='email' required></label><label>Initial password<input name='password' type='password' minlength='8' required></label><label>Phone (optional)<input name='phone' type='tel'></label><fieldset class='edu-role-checks'><legend>Staff responsibilities <small>Select one or more</small></legend><label><input type='checkbox' name='roles' value='teacher'> Subject Teacher</label><label><input type='checkbox' name='roles' value='class_teacher'> Class Teacher</label><label><input type='checkbox' name='roles' value='form_master'> Form Teacher / Form Mistress</label><label><input type='checkbox' name='roles' value='sub_admin'> Sub-admin</label></fieldset><label id='edu-new-staff-class-wrap' hidden>Assigned class<select name='class_id'></select></label><label id='edu-new-staff-arm-wrap' hidden>Form teacher's arm<select name='arm_id'><option value=''>Choose one arm</option></select><small>A form teacher is assigned to one arm only, not the entire class.</small></label><button type='submit' class='btn btn-primary'>Create staff account</button><p id='edu-staff-register-feedback' class='records-feedback'></p></form></div></section><section class='edu-staff-pane' data-staff-pane='assign' hidden><div class='edu-staff-formcard'><h3>Assign a subject teacher</h3><form id='edu-staff-subject-form' class='edu-create-form'><label>Class<select name='class_id' required></select></label><label>Arm<select name='arm_id'><option value=''>All arms / class-wide</option></select></label><label>Subject<select name='subject_id' required></select></label><label>Teacher<select name='teacher_user_id' required></select></label><button type='submit' class='btn btn-primary'>Save subject assignment</button><p id='edu-staff-subject-feedback' class='records-feedback'></p></form></div><div class='edu-staff-formcard'><h3>Assign a form teacher or sub-admin</h3><form id='edu-staff-role-form' class='edu-create-form'><label>Staff member<select name='user_id' required></select></label><label>Responsibility<select name='role'><option value='form_master'>Form Teacher</option><option value='class_teacher'>Class Teacher</option><option value='sub_admin'>Sub-admin</option><option value='teacher'>Subject Teacher</option></select></label><label>Assigned class<select name='class_id'></select></label><label id='edu-staff-assign-arm-wrap' hidden>Form teacher's arm<select name='arm_id'><option value=''>Choose one arm</option></select></label><button class='btn btn-primary' type='submit'>Save responsibility</button><p id='edu-staff-role-feedback' class='records-feedback'></p></form></div><div class='edu-staff-formcard'><h3>Current subject assignments</h3><div id='edu-staff-assignment-list'><p class='empty-state'>Loading assignments…</p></div></div></section>";
staffWorkspace.querySelector("#edu-staff-back").onclick=()=>{staffWorkspace.hidden=true;overview.hidden=false;};if(!canManage){staffWorkspace.querySelectorAll("[data-staff-tab='register'],[data-staff-tab='assign'],[data-staff-pane='register'],[data-staff-pane='assign']").forEach(x=>x.hidden=true);staffWorkspace.querySelector(".edu-module-heading h2").textContent="Staff directory";staffWorkspace.querySelector(".edu-module-heading p").textContent="View staff names, responsibilities and available educational profiles. Editing is restricted to school administrators.";}
const staffTabButtons=[...staffWorkspace.querySelectorAll("[data-staff-tab]")],staffTabPanes=[...staffWorkspace.querySelectorAll("[data-staff-pane]")];
staffTabButtons.forEach(button=>button.onclick=()=>{staffTabButtons.forEach(x=>x.classList.toggle("active",x===button));staffTabPanes.forEach(x=>x.hidden=x.dataset.staffPane!==button.dataset.staffTab);});
const staffClassQ=await db.from("classes").select("id,name,is_active").eq("school_id",id).order("name");
const staffArmQ=await db.from("class_arms").select("id,class_id,arm").eq("school_id",id).order("arm");
const staffSubjectQ=await db.from("subjects").select("id,name").eq("school_id",id).order("name");
const staffSetupError=staffClassQ.error||staffArmQ.error||staffSubjectQ.error;
const staffClasses=staffClassQ.data||[],staffArms=staffArmQ.data||[],staffSubjects=staffSubjectQ.data||[];
const staffClassOptions="<option value=''>Choose class</option>"+staffClasses.map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("");
const staffNewForm=staffWorkspace.querySelector("#edu-staff-register-form"),staffRoleInputs=[...staffNewForm.querySelectorAll("input[name='roles']")],staffClassWrap=staffWorkspace.querySelector("#edu-new-staff-class-wrap"),staffArmWrap=staffWorkspace.querySelector("#edu-new-staff-arm-wrap");
staffNewForm.elements.class_id.innerHTML=staffClassOptions;
staffWorkspace.querySelector("#edu-staff-subject-form").elements.class_id.innerHTML=staffClassOptions;
staffWorkspace.querySelector("#edu-staff-role-form").elements.class_id.innerHTML=staffClassOptions;
staffWorkspace.querySelector("#edu-staff-subject-form").elements.subject_id.innerHTML="<option value=''>Choose subject</option>"+staffSubjects.map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("");
const staffArmOptions=classId=>"<option value=''>Choose one arm</option>"+staffArms.filter(x=>x.class_id===classId).map(x=>"<option value='"+x.id+"'>Arm "+escapeHtml(x.arm)+"</option>").join("");
const selectedNewStaffRoles=()=>staffRoleInputs.filter(x=>x.checked).map(x=>x.value);
const syncNewStaffRole=()=>{const roles=selectedNewStaffRoles(),needsClass=roles.some(x=>["class_teacher","form_master","sub_admin"].includes(x)),needsArm=roles.includes("form_master"),previousArm=staffNewForm.elements.arm_id.value;staffClassWrap.hidden=!needsClass;staffNewForm.elements.class_id.required=needsClass;staffArmWrap.hidden=!needsArm;staffNewForm.elements.arm_id.required=needsArm;staffNewForm.elements.arm_id.innerHTML=staffArmOptions(staffNewForm.elements.class_id.value);if(needsArm&&[...staffNewForm.elements.arm_id.options].some(x=>x.value===previousArm))staffNewForm.elements.arm_id.value=previousArm;if(!needsArm)staffNewForm.elements.arm_id.value="";};
staffRoleInputs.forEach(x=>x.onchange=syncNewStaffRole);
staffNewForm.elements.class_id.onchange=()=>{staffNewForm.elements.arm_id.innerHTML=staffArmOptions(staffNewForm.elements.class_id.value);};
syncNewStaffRole();
const staffSubjectForm=staffWorkspace.querySelector("#edu-staff-subject-form"),staffRoleForm=staffWorkspace.querySelector("#edu-staff-role-form");
staffRoleForm.elements.arm_id.innerHTML=staffArmOptions("");
staffRoleForm.elements.class_id.onchange=()=>{staffRoleForm.elements.arm_id.innerHTML=staffArmOptions(staffRoleForm.elements.class_id.value);};
staffSubjectForm.elements.class_id.onchange=()=>{staffSubjectForm.elements.arm_id.innerHTML="<option value=''>All arms / class-wide</option>"+staffArms.filter(x=>x.class_id===staffSubjectForm.elements.class_id.value).map(x=>"<option value='"+x.id+"'>Arm "+escapeHtml(x.arm)+"</option>").join("");};
let staffRows=[];
async function refreshStaffDirectory(){
 const box=staffWorkspace.querySelector("#edu-staff-directory-list");box.innerHTML="<p class='empty-state'>Loading staff accounts…</p>";
 if(staffSetupError){box.innerHTML="<p class='records-error'>"+escapeHtml(staffSetupError.message)+"</p>";return;}
 try{
  let directory=[];
  if(canManage){
   const result=await db.functions.invoke("platform-console",{body:{action:"list_school_staff",school_id:id}});
   if(result.error||result.data?.error)throw new Error(result.error?.message||result.data.error);
   directory=result.data?.staff||[];
  }else{
   const [members,subjects,forms,subs]=await Promise.all([
    db.from("school_memberships").select("user_id,role,is_active,profiles(id,full_name,phone)").eq("school_id",id).eq("is_active",true).in("role",["teacher","class_teacher","form_master","sub_admin"]),
    db.from("teacher_subject_assignments").select("teacher_user_id").eq("school_id",id),
    db.from("class_form_teachers").select("teacher_user_id").eq("school_id",id),
    db.from("class_sub_admins").select("user_id").eq("school_id",id)
   ]);
   if(members.error||subjects.error||forms.error||subs.error)throw new Error((members.error||subjects.error||forms.error||subs.error).message);
   const map=new Map();
   (members.data||[]).forEach(x=>map.set(x.user_id,{user_id:x.user_id,role:x.role,is_active:x.is_active,profiles:x.profiles,roles:[x.role]}));
   const ensure=uid=>{if(!map.has(uid))map.set(uid,{user_id:uid,role:"teacher",is_active:true,profiles:{full_name:"Staff member"},roles:[]});return map.get(uid);};
   (subjects.data||[]).forEach(x=>{const row=ensure(x.teacher_user_id);if(!row.roles.includes("teacher"))row.roles.push("teacher");});
   (forms.data||[]).forEach(x=>{const row=ensure(x.teacher_user_id);if(!row.roles.includes("form_master"))row.roles.push("form_master");});
   (subs.data||[]).forEach(x=>{const row=ensure(x.user_id);if(!row.roles.includes("sub_admin"))row.roles.push("sub_admin");});
   directory=[...map.values()];
  }
  staffRows=directory;
  const profileResult=await db.from("school_staff_profiles").select("user_id,highest_qualification,institution,course_of_study,educational_background,specialization,graduation_year,professional_certifications,employment_date,passport_path").eq("school_id",id);
  if(profileResult.error)throw profileResult.error;
  const profileMap=new Map((profileResult.data||[]).map(x=>[x.user_id,x]));
  const staffOptions="<option value=''>Choose staff member</option>"+staffRows.map(x=>"<option value='"+x.user_id+"'>"+escapeHtml(x.profiles?.full_name||"Staff")+" · "+escapeHtml((x.roles||[x.role]).map(r=>r.replaceAll("_"," ")).join(" + "))+"</option>").join("");
  staffRoleForm.elements.user_id.innerHTML=staffOptions;staffSubjectForm.elements.teacher_user_id.innerHTML=staffOptions;
  if(!staffRows.length){box.innerHTML="<div class='edu-staff-empty'><b>No staff accounts registered yet.</b><p>Staff profiles will appear here after registration.</p></div>";return;}
  const profileCards=await Promise.all(staffRows.map(async x=>{const p=profileMap.get(x.user_id)||{};let passportUrl="";if(p.passport_path){const signed=await db.storage.from("school-passports").createSignedUrl(p.passport_path,3600);passportUrl=signed.data?.signedUrl||"";}return {x,p,passportUrl};}));
  box.innerHTML=profileCards.map(({x,p,passportUrl})=>{
   const roles=escapeHtml((x.roles||[x.role]).map(r=>r.replaceAll("_"," ")).join(" + "));
   const passport=passportUrl?"<img class='edu-staff-passport' src='"+escapeHtml(passportUrl)+"' alt='Staff passport'>":"<div class='edu-staff-passport-placeholder'>👤<small>No passport</small></div>";
   const edit=canManage?"<details class='edu-staff-profile-editor'><summary>Edit staff profile & educational background</summary><form class='edu-staff-profile-form' data-user='"+x.user_id+"'><div class='edu-staff-profile-grid'><label>Full name<input name='full_name' required value='"+escapeHtml(x.profiles?.full_name||"")+"'></label><label>Phone<input name='phone' type='tel' value='"+escapeHtml(x.profiles?.phone||"")+"'></label><label>Highest qualification<input name='highest_qualification' value='"+escapeHtml(p.highest_qualification||"")+"' placeholder='e.g. B.Ed, B.Sc, NCE'></label><label>Institution attended<input name='institution' value='"+escapeHtml(p.institution||"")+"' placeholder='University / College'></label><label>Course of study<input name='course_of_study' value='"+escapeHtml(p.course_of_study||"")+"' placeholder='e.g. Mathematics Education'></label><label>Area of specialisation<input name='specialization' value='"+escapeHtml(p.specialization||"")+"' placeholder='Teaching subject / speciality'></label><label>Graduation year<input name='graduation_year' type='number' min='1950' max='2100' value='"+escapeHtml(p.graduation_year||"")+"'></label><label>Employment date<input name='employment_date' type='date' value='"+escapeHtml(p.employment_date||"")+"'></label><label class='edu-staff-wide'>Other educational background<textarea name='educational_background' rows='2' placeholder='Additional degrees, training and academic history'>"+escapeHtml(p.educational_background||"")+"</textarea></label><label class='edu-staff-wide'>Professional certifications<textarea name='professional_certifications' rows='2' placeholder='TRCN, teaching certificates, professional courses'>"+escapeHtml(p.professional_certifications||"")+"</textarea></label><label class='edu-staff-wide'>Passport photograph<input type='file' name='passport' accept='image/jpeg,image/png,image/webp' capture='environment'><small>JPG, PNG or WebP. Maximum 5 MB.</small></label></div><button type='submit' class='btn btn-primary'>Save staff details</button><p class='records-feedback edu-staff-profile-feedback'></p></form></details>":"";
   return "<article class='edu-staff-row edu-staff-directory-card' data-user='"+x.user_id+"'><div class='edu-staff-profile-top'>"+passport+"<div class='edu-staff-main'><b>"+escapeHtml(x.profiles?.full_name||"Staff member")+"</b><small>"+(canManage?"Login: "+escapeHtml(x.email||"Not available"):"Staff member")+"</small><small>"+roles+" · "+(x.is_active?"Active":"Deactivated")+"</small>"+(p.highest_qualification?"<small>"+escapeHtml(p.highest_qualification)+(p.course_of_study?" · "+escapeHtml(p.course_of_study):"")+"</small>":"<small>Educational background not yet added</small>")+(p.institution?"<small>"+escapeHtml(p.institution)+"</small>":"")+"</div></div>"+edit+(canManage?"<div class='edu-staff-actions'><label>Change role<select class='edu-existing-role'><option value='teacher' "+(x.role==="teacher"?"selected":"")+">Subject Teacher</option><option value='class_teacher' "+(x.role==="class_teacher"?"selected":"")+">Class Teacher</option><option value='form_master' "+(x.role==="form_master"?"selected":"")+">Form Teacher</option><option value='sub_admin' "+(x.role==="sub_admin"?"selected":"")+">Sub-admin</option></select></label><label class='edu-existing-class-wrap' hidden>Assigned class<select class='edu-existing-class'>"+staffClassOptions+"</select></label><label class='edu-existing-arm-wrap' hidden>Form teacher's arm<select class='edu-existing-arm'><option value=''>Choose one arm</option></select></label><button type='button' class='btn btn-primary edu-save-role'>Save role</button><label>New password<input class='edu-reset-password-input' type='password' minlength='8' placeholder='At least 8 characters'></label><button type='button' class='btn btn-outline edu-reset-password'>Reset password</button><button type='button' class='btn btn-outline edu-toggle-staff' data-active='"+(!x.is_active)+"'>"+(x.is_active?"Deactivate":"Reactivate")+"</button><p class='records-feedback edu-staff-feedback'></p></div>":"")+"</article>";
  }).join("");
  if(canManage){
   box.querySelectorAll(".edu-staff-profile-form").forEach(form=>form.onsubmit=async e=>{
    e.preventDefault();const uid=form.dataset.user,fd=new FormData(form),feedback=form.querySelector(".edu-staff-profile-feedback"),button=form.querySelector("button[type='submit']"),file=fd.get("passport");
    const details={school_id:id,user_id:uid,highest_qualification:fd.get("highest_qualification")||null,institution:fd.get("institution")||null,course_of_study:fd.get("course_of_study")||null,specialization:fd.get("specialization")||null,graduation_year:fd.get("graduation_year")?Number(fd.get("graduation_year")):null,employment_date:fd.get("employment_date")||null,educational_background:fd.get("educational_background")||null,professional_certifications:fd.get("professional_certifications")||null,updated_at:new Date().toISOString()};
    button.disabled=true;button.textContent="Saving…";
    try{
     const identity=await db.functions.invoke("platform-console",{body:{action:"update_school_staff_identity",school_id:id,user_id:uid,full_name:fd.get("full_name"),phone:fd.get("phone")}});if(identity.error||identity.data?.error)throw new Error(identity.error?.message||identity.data.error);
     if(file&&file.size){if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw new Error("Choose a JPG, PNG or WebP image no larger than 5 MB.");const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg",path=id+"/staff/"+uid+"/"+Date.now()+"."+ext;const upload=await db.storage.from("school-passports").upload(path,file,{upsert:true,contentType:file.type});if(upload.error)throw upload.error;details.passport_path=path;}
     const save=await db.from("school_staff_profiles").upsert(details,{onConflict:"school_id,user_id"});if(save.error)throw save.error;feedback.textContent="Staff details saved successfully.";await refreshStaffDirectory();
    }catch(error){feedback.textContent=error.message||"Could not save staff details.";}finally{button.disabled=false;button.textContent="Save staff details";}
   });
   box.querySelectorAll(".edu-staff-row").forEach(row=>{
    const userId=row.dataset.user,role=row.querySelector(".edu-existing-role"),cls=row.querySelector(".edu-existing-class"),wrap=row.querySelector(".edu-existing-class-wrap"),armWrap=row.querySelector(".edu-existing-arm-wrap"),armSelect=row.querySelector(".edu-existing-arm"),feedback=row.querySelector(".edu-staff-feedback");
    const sync=()=>{wrap.hidden=!["class_teacher","form_master","sub_admin"].includes(role.value);cls.required=!wrap.hidden;armWrap.hidden=role.value!=="form_master";armSelect.required=role.value==="form_master";armSelect.innerHTML=staffArmOptions(cls.value);};role.onchange=sync;cls.onchange=sync;sync();
    row.querySelector(".edu-save-role").onclick=async()=>{const r=await db.functions.invoke("platform-console",{body:{action:"update_school_staff_role",school_id:id,user_id:userId,role:role.value,class_id:cls.value||null,arm_id:armSelect.value||null}});feedback.textContent=r.error?.message||r.data?.error||r.data?.message||"Role updated.";if(!r.error&&!r.data?.error)await refreshStaffDirectory();};
    row.querySelector(".edu-reset-password").onclick=async()=>{const password=row.querySelector(".edu-reset-password-input").value;if(password.length<8){feedback.textContent="Enter a password with at least 8 characters.";return;}const r=await db.functions.invoke("platform-console",{body:{action:"set_school_user_password",school_id:id,user_id:userId,password}});feedback.textContent=r.error?.message||r.data?.error||r.data?.message||"Password reset.";if(!r.error&&!r.data?.error)row.querySelector(".edu-reset-password-input").value="";};
    row.querySelector(".edu-toggle-staff").onclick=async e=>{const button=e.currentTarget;const r=await db.functions.invoke("platform-console",{body:{action:"toggle_school_user",school_id:id,record_id:userId,is_active:button.dataset.active==="true"}});feedback.textContent=r.error?.message||r.data?.error||r.data?.message||"Account status updated.";if(!r.error&&!r.data?.error)await refreshStaffDirectory();};
   });
  }
 }catch(error){box.innerHTML="<p class='records-error'>"+escapeHtml(error?.message||"Could not load staff directory.")+"</p>";}
}
reloadStaffManagement=refreshStaffDirectory;
staffWorkspace.querySelector("#edu-staff-refresh").onclick=refreshStaffDirectory;
staffNewForm.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(staffNewForm)),roles=selectedNewStaffRoles(),feedback=staffWorkspace.querySelector("#edu-staff-register-feedback"),button=staffNewForm.querySelector("button[type='submit']");if(!roles.length){feedback.textContent="Select at least one staff responsibility.";return;}if(roles.includes("form_master")&&!data.arm_id){feedback.textContent="Choose one arm for the form teacher.";return;}button.disabled=true;button.textContent="Creating account…";try{const r=await db.functions.invoke("platform-console",{body:{action:"create_school_user",school_id:id,roles,full_name:data.full_name,email:data.email,password:data.password,phone:data.phone,class_id:data.class_id||null,arm_id:data.arm_id||null}});if(r.error||r.data?.error)throw new Error(r.error?.message||r.data?.error||"Could not create staff account.");feedback.textContent=(r.data?.message||"Staff account created.")+" Initial password: "+data.password+". Share it privately.";staffNewForm.reset();syncNewStaffRole();staffNewForm.elements.arm_id.innerHTML=staffArmOptions("");await refreshStaffDirectory();}catch(error){feedback.textContent=error.message;}finally{button.disabled=false;button.textContent="Create staff account";}};
staffSubjectForm.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(staffSubjectForm)),feedback=staffWorkspace.querySelector("#edu-staff-subject-feedback"),button=staffSubjectForm.querySelector("button[type='submit']");button.disabled=true;try{const {data:{user}}=await db.auth.getUser();const r=await db.from("teacher_subject_assignments").insert({school_id:id,class_id:data.class_id,arm_id:data.arm_id||null,subject_id:data.subject_id,teacher_user_id:data.teacher_user_id,assigned_by:user.id});if(r.error)throw r.error;feedback.textContent="Subject teacher assigned successfully.";await refreshStaffAssignments();}catch(error){feedback.textContent=error.message||"Could not save assignment.";}finally{button.disabled=false;}};
staffRoleForm.elements.role.onchange=()=>{const isForm=staffRoleForm.elements.role.value==="form_master";staffWorkspace.querySelector("#edu-staff-assign-arm-wrap").hidden=!isForm;staffRoleForm.elements.arm_id.required=isForm;};staffRoleForm.elements.role.onchange();
staffRoleForm.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(staffRoleForm)),feedback=staffWorkspace.querySelector("#edu-staff-role-feedback");if(data.role==="form_master"&&!data.arm_id){feedback.textContent="Choose one arm for this form teacher.";return;}const r=await db.functions.invoke("platform-console",{body:{action:"update_school_staff_role",school_id:id,user_id:data.user_id,role:data.role,class_id:data.class_id||null,arm_id:data.arm_id||null}});feedback.textContent=r.error?.message||r.data?.error||r.data?.message||"Responsibility saved.";if(!r.error&&!r.data?.error)await refreshStaffDirectory();};
async function refreshStaffAssignments(){
 const box=staffWorkspace.querySelector("#edu-staff-assignment-list"),r=await db.from("teacher_subject_assignments").select("id,class_id,arm_id,subject_id,teacher_user_id").eq("school_id",id);
 if(r.error){box.innerHTML="<p class='records-error'>"+escapeHtml(r.error.message)+"</p>";return;}
 const rows=r.data||[],nameMap=new Map(staffRows.map(x=>[x.user_id,x.profiles?.full_name||x.email||"Teacher"]));
 box.innerHTML=rows.length?rows.map(x=>"<article class='edu-roster-row'><div><b>"+escapeHtml(staffClasses.find(c=>c.id===x.class_id)?.name||"Class")+" · "+escapeHtml(staffSubjects.find(y=>y.id===x.subject_id)?.name||"Subject")+"</b><small>"+escapeHtml(nameMap.get(x.teacher_user_id)||"Assigned teacher")+" · "+escapeHtml(staffArms.find(a=>a.id===x.arm_id)?.arm||"All arms")+"</small></div><button type='button' class='btn btn-outline' data-remove-assignment='"+x.id+"'>Remove</button></article>").join(""):"<p class='empty-state'>No subject teachers have been assigned yet.</p>";
 box.querySelectorAll("[data-remove-assignment]").forEach(button=>button.onclick=async()=>{const r=await db.from("teacher_subject_assignments").delete().eq("school_id",id).eq("id",button.dataset.removeAssignment);if(r.error)notify(r.error.message);else refreshStaffAssignments();});
}
await refreshStaffDirectory();await refreshStaffAssignments();

 classBrowser=document.createElement("section");classBrowser.className="edu-module-page";classBrowser.hidden=true;
 classBrowser.innerHTML="<button type='button' class='btn btn-outline edu-page-back' id='edu-classes-back'>← Back to dashboard</button><div class='edu-module-heading'><span class='eyebrow'>SCHOOL DIRECTORY</span><h2>Registered classes</h2><p>Choose a class, then an arm, to see its students, subject teachers and attendance.</p></div><div id='edu-class-browser-stage'><p class='empty-state'>Loading classes…</p></div>";
 document.querySelector(".workspace").appendChild(classBrowser);
 classBrowser.querySelector("#edu-classes-back").onclick=()=>{classBrowser.hidden=true;overview.hidden=false;};
 async function renderClassBrowser(){
  const stage=classBrowser.querySelector("#edu-class-browser-stage");
  stage.innerHTML="<p class='empty-state'>Loading registered classes…</p>";
  const result=await db.from("classes").select("id,name,level,is_active").eq("school_id",id).order("name");
  if(result.error){stage.innerHTML="<p class='records-error'>"+escapeHtml(result.error.message)+"</p>";return;}
  stage.innerHTML="";
  (result.data||[]).forEach(klass=>{
   const b=document.createElement("button");b.type="button";b.className="edu-browser-card";
   b.innerHTML="<span>🏫</span><b>"+escapeHtml(klass.name)+"</b><small>"+escapeHtml(klass.level||"Class")+"</small><strong>Open class →</strong>";
   b.onclick=()=>renderClassArms(klass);stage.appendChild(b);
  });
  if(!(result.data||[]).length)stage.innerHTML="<p class='empty-state'>No registered classes yet.</p>";
 }
 async function renderClassArms(klass){
  const stage=classBrowser.querySelector("#edu-class-browser-stage");stage.innerHTML="<button type='button' class='btn btn-outline' id='edu-class-back'>← All classes</button><h3>"+escapeHtml(klass.name)+" · Select arm</h3><p class='empty-state'>Loading arms…</p>";
  stage.querySelector("#edu-class-back").onclick=renderClassBrowser;
  const result=await db.from("class_arms").select("id,arm").eq("school_id",id).eq("class_id",klass.id).order("arm");
  if(result.error){stage.lastElementChild.textContent=result.error.message;return;}
  stage.querySelector(".empty-state")?.remove();
  (result.data||[]).forEach(arm=>{
   const b=document.createElement("button");b.type="button";b.className="edu-browser-card";
   b.innerHTML="<span>📚</span><b>Arm "+escapeHtml(arm.arm)+"</b><small>"+escapeHtml(klass.name)+"</small><strong>Open arm →</strong>";
   b.onclick=()=>renderClassArm(klass,arm);stage.appendChild(b);
  });
  if(!(result.data||[]).length)stage.insertAdjacentHTML("beforeend","<p class='empty-state'>No arms have been registered.</p>");
 }
 async function renderClassArm(klass,arm){
  const stage=classBrowser.querySelector("#edu-class-browser-stage");
  stage.innerHTML="<button type='button' class='btn btn-outline' id='edu-arm-back'>← Arms</button><h3>"+escapeHtml(klass.name)+" · Arm "+escapeHtml(arm.arm)+"</h3><div class='edu-detail-tabs'><button type='button' class='active' data-view='students'>Students</button><button type='button' data-view='teachers'>Subject teachers</button><button type='button' data-view='attendance'>Attendance</button></div><div id='edu-arm-detail-content'><p class='empty-state'>Loading arm details…</p></div>";
  stage.querySelector("#edu-arm-back").onclick=()=>renderClassArms(klass);
  const content=stage.querySelector("#edu-arm-detail-content");
  const [sr,tr,ar]=await Promise.all([
   db.from("student_records").select("id,full_name,admission_number,is_active,gender").eq("school_id",id).eq("class_id",klass.id).eq("arm_id",arm.id).order("full_name"),
   db.from("teacher_subject_assignments").select("teacher_user_id,subject_id,arm_id").eq("school_id",id).eq("class_id",klass.id),
   db.from("attendance").select("student_id,attendance_date,status").eq("school_id",id).eq("class_id",klass.id).order("attendance_date",{ascending:false}).limit(600)
  ]);
  if(sr.error||tr.error||ar.error){content.innerHTML="<p class='records-error'>"+escapeHtml((sr.error||tr.error||ar.error).message)+"</p>";return;}
  const pupils=sr.data||[],pupilIds=pupils.map(p=>p.id),att=(ar.data||[]).filter(x=>pupilIds.includes(x.student_id));
  const teacherIds=[...new Set((tr.data||[]).map(x=>x.teacher_user_id))],subjectIds=[...new Set((tr.data||[]).map(x=>x.subject_id))];
  const [pr,subr]=await Promise.all([
   teacherIds.length?db.from("profiles").select("id,full_name").in("id",teacherIds):Promise.resolve({data:[],error:null}),
   subjectIds.length?db.from("subjects").select("id,name").in("id",subjectIds):Promise.resolve({data:[],error:null})
  ]);
  if(pr.error||subr.error){content.innerHTML="<p class='records-error'>"+escapeHtml((pr.error||subr.error).message)+"</p>";return;}
  const names=new Map((pr.data||[]).map(x=>[x.id,x.full_name])),subjects=new Map((subr.data||[]).map(x=>[x.id,x.name]));
  const assignments=(tr.data||[]).filter(x=>!x.arm_id||x.arm_id===arm.id);
  function show(view){
   if(view==="students"){
    content.innerHTML="<div class='edu-detail-summary'><b>"+pupils.length+"</b><span>Students registered in this arm</span></div>"+(pupils.length?"<div class='edu-roster-list'>"+pupils.map((p,i)=>"<article class='edu-roster-row'><span>"+(i+1)+"</span><div><b>"+escapeHtml(p.full_name||"Unnamed student")+"</b><small>"+escapeHtml(p.admission_number||"No admission number")+"</small></div><span class='status-tag'>"+(p.is_active?"Active":"Inactive")+"</span></article>").join("")+"</div>":"<p class='empty-state'>No students are registered in this arm. Use Admissions to add students.</p>");
   }else if(view==="teachers"){
    content.innerHTML="<div class='edu-detail-summary'><b>"+assignments.length+"</b><span>Subject teacher assignments</span></div>"+(assignments.length?"<div class='edu-roster-list'>"+assignments.map(x=>"<article class='edu-roster-row'><div><b>"+escapeHtml(subjects.get(x.subject_id)||"Subject")+"</b><small>"+escapeHtml(names.get(x.teacher_user_id)||"Assigned teacher")+"</small></div></article>").join("")+"</div>":"<p class='empty-state'>No subject teachers assigned yet. Open Staff Management → Staff Responsibilities.</p>");
   }else{
    const dates=[...new Set(att.map(x=>x.attendance_date))],present=att.filter(x=>String(x.status).toLowerCase()==="present").length,absent=att.filter(x=>String(x.status).toLowerCase()==="absent").length;
    content.innerHTML="<div class='edu-attendance-stats'><article><b>"+dates.length+"</b><small>Days recorded</small></article><article><b>"+present+"</b><small>Present entries</small></article><article><b>"+absent+"</b><small>Absent entries</small></article></div>"+(att.length?"<div class='edu-roster-list'>"+att.slice(0,120).map(x=>{const p=pupils.find(y=>y.id===x.student_id);return "<article class='edu-roster-row'><div><b>"+escapeHtml(p?.full_name||"Student")+"</b><small>"+escapeHtml(x.attendance_date)+"</small></div><span class='status-tag'>"+escapeHtml(x.status)+"</span></article>";}).join("")+"</div>":"<p class='empty-state'>No attendance records exist for this arm yet.</p>");
   }
  }
  stage.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{stage.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x===b));show(b.dataset.view);});
  show("students");
 }

 directoryWorkspace=document.createElement("section");directoryWorkspace.className="edu-module-page";directoryWorkspace.hidden=true;
 directoryWorkspace.innerHTML="<button type='button' class='btn btn-outline edu-page-back' id='edu-directory-back'>← Back to dashboard</button><div class='edu-module-heading'><span class='eyebrow' id='edu-directory-eyebrow'>SCHOOL DIRECTORY</span><h2 id='edu-directory-title'>Directory</h2><p id='edu-directory-description'>Browse school information.</p></div><div id='edu-directory-tools'></div><div id='edu-directory-stage'><p class='empty-state'>Choose a directory.</p></div>";
 document.querySelector(".workspace").appendChild(directoryWorkspace);
 directoryWorkspace.querySelector("#edu-directory-back").onclick=()=>{directoryWorkspace.hidden=true;overview.hidden=false;};
 const classOrderName=name=>{const n=String(name||"").toLowerCase().replace(/\\s+/g," ").trim();const m=n.match(/^(basic|jss|sss)\\s*(\\d+)/);if(!m)return 999;const base={basic:0,jss:10,sss:20}[m[1]];return base+Number(m[2]);};
 async function openStudentsDirectory(){
  directoryWorkspace.hidden=false;overview.hidden=true;staffWorkspace.hidden=true;classBrowser.hidden=true;document.querySelector(".school-tools").hidden=true;
  const title=directoryWorkspace.querySelector("#edu-directory-title"),desc=directoryWorkspace.querySelector("#edu-directory-description"),tools=directoryWorkspace.querySelector("#edu-directory-tools"),stage=directoryWorkspace.querySelector("#edu-directory-stage");
  directoryWorkspace.querySelector("#edu-directory-eyebrow").textContent="STUDENT DIRECTORY";title.textContent="Registered students";desc.textContent="Browse every registered learner by class and arm, from Basic 7 through SSS 3.";tools.innerHTML="<label class='edu-directory-search'>Search students<input id='edu-student-directory-search' type='search' placeholder='Search by name or admission number'></label>";stage.innerHTML="<p class='empty-state'>Loading registered students…</p>";
  const [classesQ,studentsQ,armsQ]=await Promise.all([
   db.from("classes").select("id,name,level").eq("school_id",id),
   db.rpc("school_student_directory",{p_school_id:id}),
   db.from("class_arms").select("id,class_id,arm").eq("school_id",id).order("arm")
  ]);
  if(classesQ.error||studentsQ.error||armsQ.error){stage.innerHTML="<p class='records-error'>"+escapeHtml((classesQ.error||studentsQ.error||armsQ.error).message)+"</p>";return;}
  const classes=(classesQ.data||[]).sort((a,b)=>classOrderName(a.name)-classOrderName(b.name)||a.name.localeCompare(b.name)),students=studentsQ.data||[],arms=armsQ.data||[];
  function draw(filter=""){
   const term=filter.trim().toLowerCase();
   stage.innerHTML=classes.map(klass=>{
    const classStudents=students.filter(x=>x.class_id===klass.id&&(!term||(x.full_name||"").toLowerCase().includes(term)||(x.admission_number||"").toLowerCase().includes(term)));
    if(!classStudents.length)return "";
    const classArms=arms.filter(a=>a.class_id===klass.id).sort((a,b)=>a.arm.localeCompare(b.arm));
    const armSections=classArms.map(arm=>{const rows=classStudents.filter(x=>x.arm_id===arm.id);if(!rows.length)return "";return "<section class='edu-directory-arm'><h4>"+escapeHtml(klass.name)+" · Arm "+escapeHtml(arm.arm)+" <small>"+rows.length+" students</small></h4><div class='edu-directory-student-list'>"+rows.map((x,i)=>"<article class='edu-roster-row'><span>"+(i+1)+"</span><div><b>"+escapeHtml(x.full_name||"Unnamed student")+"</b><small>"+escapeHtml(x.admission_number||"No admission number")+(x.gender?" · "+escapeHtml(x.gender):"")+"</small></div><span class='status-tag'>"+(x.is_active?"Active":"Inactive")+"</span></article>").join("")+"</div></section>";}).join("");
    const noArm=classStudents.filter(x=>!x.arm_id);return "<section class='edu-directory-class'><div class='edu-directory-class-head'><h3>"+escapeHtml(klass.name)+"</h3><b>"+classStudents.length+" students</b></div>"+armSections+(noArm.length?"<section class='edu-directory-arm'><h4>Arm not assigned <small>"+noArm.length+" students</small></h4><div class='edu-directory-student-list'>"+noArm.map((x,i)=>"<article class='edu-roster-row'><span>"+(i+1)+"</span><div><b>"+escapeHtml(x.full_name||"Unnamed student")+"</b><small>"+escapeHtml(x.admission_number||"No admission number")+"</small></div><span class='status-tag'>"+(x.is_active?"Active":"Inactive")+"</span></article>").join("")+"</div></section>":"")+"</section>";
   }).join("")||"<p class='empty-state'>No registered students match this search.</p>";
  }
  draw();tools.querySelector("#edu-student-directory-search").oninput=e=>draw(e.target.value);
 }
 async function openSubjectsDirectory(){
  directoryWorkspace.hidden=false;overview.hidden=true;staffWorkspace.hidden=true;classBrowser.hidden=true;document.querySelector(".school-tools").hidden=true;
  const title=directoryWorkspace.querySelector("#edu-directory-title"),desc=directoryWorkspace.querySelector("#edu-directory-description"),tools=directoryWorkspace.querySelector("#edu-directory-tools"),stage=directoryWorkspace.querySelector("#edu-directory-stage");
  directoryWorkspace.querySelector("#edu-directory-eyebrow").textContent="ACADEMIC DIRECTORY";title.textContent="Registered subjects by class";desc.textContent=canManage?"Review each class and arm's subjects. Add subjects to a class or arm, or remove an assignment without deleting historical scores.":"Browse subjects registered for each class and arm. This is a view-only directory.";
  stage.innerHTML="<p class='empty-state'>Loading subjects and class assignments…</p>";
  const [classesQ,armsQ,subjectsQ,classLinksQ,armLinksQ]=await Promise.all([
   db.from("classes").select("id,name,level").eq("school_id",id),
   db.from("class_arms").select("id,class_id,arm").eq("school_id",id).order("arm"),
   db.from("subjects").select("id,name,code").eq("school_id",id).order("name"),
   db.from("class_subjects").select("class_id,subject_id").eq("school_id",id),
   db.from("class_arm_subjects").select("class_id,arm_id,subject_id").eq("school_id",id)
  ]);
  const error=classesQ.error||armsQ.error||subjectsQ.error||classLinksQ.error||armLinksQ.error;if(error){stage.innerHTML="<p class='records-error'>"+escapeHtml(error.message)+"</p>";return;}
  const classes=(classesQ.data||[]).sort((a,b)=>classOrderName(a.name)-classOrderName(b.name)||a.name.localeCompare(b.name)),arms=armsQ.data||[],subjects=subjectsQ.data||[],classLinks=classLinksQ.data||[],armLinks=armLinksQ.data||[];
  const sss=klass=>/^sss\\s*\\d/i.test(klass.name||"");
  function draw(){
   stage.innerHTML=classes.map(klass=>{
    const classWide=classLinks.filter(x=>x.class_id===klass.id),classArms=arms.filter(a=>a.class_id===klass.id);
    const renderSubjects=(links,arm=null)=>"<div class='edu-subject-chip-list'>"+(links.length?links.map(link=>{const sub=subjects.find(x=>x.id===link.subject_id);if(!sub)return "";return "<span class='edu-subject-chip'>"+escapeHtml(sub.name)+(canManage?"<button type='button' data-remove-subject='1' data-class='"+klass.id+"' data-arm='"+(arm?.id||"")+"' data-subject='"+sub.id+"' aria-label='Remove "+escapeHtml(sub.name)+" from "+escapeHtml(klass.name)+"'>×</button>":"")+"</span>";}).join(""):"<p class='empty-state'>No subjects assigned yet.</p>")+"</div>";
    let content;if(sss(klass)){content=classArms.map(arm=>{const links=armLinks.filter(x=>x.class_id===klass.id&&x.arm_id===arm.id);return "<section class='edu-subject-arm'><h4>Arm "+escapeHtml(arm.arm)+" <small>"+({A:"Science",B:"Arts",C:"Commercial"}[arm.arm]||"")+"</small></h4>"+(classWide.length?"<small>Class-wide subjects</small>"+renderSubjects(classWide):"")+renderSubjects(links,arm)+"</section>";}).join("");}else{content="<section class='edu-subject-arm'><h4>All arms / class-wide</h4>"+renderSubjects(classWide)+"</section>";}
    return "<section class='edu-directory-class'><div class='edu-directory-class-head'><h3>"+escapeHtml(klass.name)+"</h3><span>"+(sss(klass)?"Arm-specific subject lists":"Class-wide subject list")+"</span></div>"+content+"</section>";
   }).join("")||"<p class='empty-state'>No classes are registered yet.</p>";
   if(canManage)stage.querySelectorAll("[data-remove-subject]").forEach(button=>button.onclick=async()=>{const q=db.from(button.dataset.arm?"class_arm_subjects":"class_subjects").delete().eq("school_id",id).eq("class_id",button.dataset.class).eq("subject_id",button.dataset.subject);const r=button.dataset.arm?await q.eq("arm_id",button.dataset.arm):await q;if(r.error)notify(r.error.message);else{notify("Subject removed from this class/arm. Existing student scores are preserved.");draw();}});
  }
  if(canManage){
   tools.innerHTML="<form id='edu-subject-add-form' class='edu-subject-add-form'><h3>＋ Add a subject to a class</h3><label>Class<select name='class_id' required><option value=''>Choose class</option>"+classes.map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("")+"</select></label><label id='edu-subject-arm-wrap' hidden>Arm<select name='arm_id'><option value=''>Choose arm</option></select></label><label>Existing subject<select name='subject_id'><option value=''>Choose subject</option>"+subjects.map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("")+"</select></label><div class='edu-subject-or'>OR register a new subject</div><label>New subject name<input name='new_subject_name' placeholder='Enter new subject name'></label><button type='submit' class='btn btn-primary'>Add subject to class</button><p class='records-feedback' id='edu-subject-add-feedback'></p></form>";
   const form=tools.querySelector("#edu-subject-add-form"),classSelect=form.elements.class_id,armWrap=tools.querySelector("#edu-subject-arm-wrap"),armSelect=form.elements.arm_id;
   const updateArms=()=>{const klass=classes.find(x=>x.id===classSelect.value),specific=klass&&sss(klass);armWrap.hidden=!specific;armSelect.required=!!specific;armSelect.innerHTML="<option value=''>Choose arm</option>"+arms.filter(x=>x.class_id===classSelect.value).map(x=>"<option value='"+x.id+"'>Arm "+escapeHtml(x.arm)+"</option>").join("");};classSelect.onchange=updateArms;
   form.onsubmit=async e=>{e.preventDefault();const fd=new FormData(form),klass=classes.find(x=>x.id===fd.get("class_id")),armId=fd.get("arm_id"),newName=String(fd.get("new_subject_name")||"").trim(),feedback=form.querySelector("#edu-subject-add-feedback");if(!klass){feedback.textContent="Choose a class.";return;}if(sss(klass)&&!armId){feedback.textContent="Choose the SSS arm for this subject.";return;}let subjectId=fd.get("subject_id");try{if(newName){let found=subjects.find(x=>x.name.toLowerCase()===newName.toLowerCase());if(!found){const created=await db.from("subjects").insert({school_id:id,name:newName,code:null}).select("id,name,code").single();if(created.error)throw created.error;found=created.data;subjects.push(found);}subjectId=found.id;}if(!subjectId)throw new Error("Choose an existing subject or enter a new subject name.");const table=sss(klass)?"class_arm_subjects":"class_subjects",payload=sss(klass)?{school_id:id,class_id:klass.id,arm_id:armId,subject_id:subjectId}:{school_id:id,class_id:klass.id,subject_id:subjectId};const saved=await db.from(table).insert(payload);if(saved.error){if(saved.error.code==="23505")throw new Error("That subject is already assigned here.");throw saved.error;}feedback.textContent="Subject added successfully.";form.reset();updateArms();draw();}catch(err){feedback.textContent=err.message||"Could not add subject.";}}
  }else tools.innerHTML="<p class='edu-readonly-note'>View-only access. Only the school administrator can add or remove subject assignments.</p>";
  draw();
 }
 if(m.role==="student"){
  document.getElementById("edu-stat-grid").hidden=true;document.getElementById("edu-quick-grid").hidden=true;
  document.querySelector(".school-tools").hidden=true;document.getElementById("admin-controls").hidden=true;document.getElementById("exam-centre").hidden=false;document.querySelector(".lesson-jump").hidden=true;document.querySelector(".workspace-note").hidden=true;
  const portal=document.createElement("section");portal.className="edu-student-portal";portal.id="student-portal";portal.innerHTML="<div class='edu-student-welcome'><div><span class='eyebrow'>MY LEARNING SPACE</span><h2>Student dashboard</h2><p>Your personal academic records, learning materials and examinations.</p></div><span class='edu-student-cap'>🎓</span></div><div class='edu-student-stats' id='edu-student-stats'></div><div class='edu-student-grid'><section class='edu-student-card'><h3>📊 My academic results</h3><div id='edu-student-results'>Loading your results…</div></section><section class='edu-student-card'><h3>📚 Published lessons & notes</h3><div id='edu-student-lessons'>Loading learning materials…</div></section></div><section class='edu-student-card'><h3>🧪 My examinations</h3><div id='edu-student-exams'>Loading examinations…</div></section>";
  document.querySelector(".workspace").insertBefore(portal,document.getElementById("exam-centre"));
  const {data:student,error:studentError}=await db.from("student_records").select("id,full_name,admission_number,date_of_birth,gender,classes(name),class_arms(arm)").eq("school_id",id).eq("user_id",activeUser.id).eq("is_active",true).maybeSingle();
  if(studentError){document.getElementById("edu-student-results").textContent="Could not load your student profile: "+studentError.message;return;}
  if(!student){document.getElementById("edu-student-results").textContent="Your login is active, but no admission record is linked. Please contact your school administrator.";return;}
  const [scores,lessons,exams,attempts]=await Promise.all([
   db.from("student_subject_scores").select("id,first_ca,second_ca,project,exam_score,total_score,term,session_name,updated_at,subjects(name)").eq("school_id",id).eq("student_record_id",student.id).order("updated_at",{ascending:false}),
   db.from("lessons").select("id,title,body,resource_url,created_at,subjects(name)").eq("school_id",id).eq("published",true).or("class_id.is.null,class_id.eq."+((await db.from("student_records").select("class_id").eq("id",student.id).single()).data?.class_id||"00000000-0000-0000-0000-000000000000")).order("created_at",{ascending:false}),
   db.from("exams").select("id,title,status,starts_at,duration_minutes,subjects(name)").eq("school_id",id).in("status",["scheduled","live","published"]).order("starts_at",{ascending:true}),
   db.from("exam_attempts").select("id,total_score,max_score,submitted_at,exams(title,status)").eq("school_id",id).eq("student_id",activeUser.id).order("started_at",{ascending:false})
  ]);
  const allScores=scores.data||[],avg=allScores.length?allScores.reduce((n,x)=>n+Number(x.total_score||0),0)/allScores.length:0;
  document.getElementById("edu-student-stats").innerHTML=[["🎓",student.full_name||"Student","Student"],["🪪",student.admission_number,"Admission number"],["🏫",student.classes?.name||"—","Class"],["📈",avg.toFixed(1)+"%","Recorded subject average"]].map(x=>"<article><span>"+x[0]+"</span><b>"+escapeHtml(String(x[1]))+"</b><small>"+x[2]+"</small></article>").join("");
  const grade=n=>n>=75?"A":n>=65?"B":n>=55?"C":n>=45?"D":n>=40?"E":"F";
  document.getElementById("edu-student-results").innerHTML=allScores.length?"<div class='edu-student-table-wrap'><table class='edu-student-table'><thead><tr><th>Subject</th><th>Term</th><th>Session</th><th>Total</th><th>Grade</th></tr></thead><tbody>"+allScores.map(x=>"<tr><td>"+escapeHtml(x.subjects?.name||"Subject")+"</td><td>"+escapeHtml(x.term)+"</td><td>"+escapeHtml(x.session_name)+"</td><td>"+Number(x.total_score||0).toFixed(1)+"</td><td><b>"+grade(Number(x.total_score||0))+"</b></td></tr>").join("")+"</tbody></table></div>":"<p class='empty-state'>Your subject results will appear here after teachers save and publish/record your marks.</p>";
  document.getElementById("edu-student-lessons").innerHTML=lessons.data?.length?lessons.data.map(x=>"<article class='edu-student-list-item'><b>"+escapeHtml(x.title)+"</b><small>"+escapeHtml(x.subjects?.name||"General lesson")+"</small><p>"+escapeHtml((x.body||"").slice(0,220))+"</p>"+(x.resource_url?"<a href='"+escapeHtml(x.resource_url)+"' target='_blank' rel='noopener'>Open learning material ↗</a>":"")+"</article>").join(""):"<p class='empty-state'>No published lessons for your class yet.</p>";
  const examItems=exams.data||[];document.getElementById("edu-student-exams").innerHTML=examItems.length?examItems.map(x=>"<article class='edu-student-list-item'><b>"+escapeHtml(x.title)+"</b><small>"+escapeHtml(x.subjects?.name||"General exam")+" · "+escapeHtml(x.status)+" · "+x.duration_minutes+" minutes</small>"+(x.starts_at?"<small>"+new Date(x.starts_at).toLocaleString()+"</small>":"")+"</article>").join(""):"<p class='empty-state'>No examinations have been scheduled for your class yet.</p>";
  await renderStudentCBT(id);
  if(attempts.data?.length){document.getElementById("edu-student-exams").insertAdjacentHTML("beforeend","<h4>My submitted exam results</h4>"+attempts.data.map(x=>"<article class='edu-student-list-item'><b>"+escapeHtml(x.exams?.title||"Examination")+"</b><small>Score: "+(x.total_score??"Pending")+" / "+x.max_score+" · "+(x.submitted_at?"Submitted":"In progress")+"</small></article>").join(""));}
  return;
 }
 if(canManage||isStaff){
  const recordButton=document.createElement("button");recordButton.type="button";recordButton.className="btn btn-primary";recordButton.id="open-records";recordButton.textContent="📋 Records";
  document.querySelector(".workspace-head").appendChild(recordButton);
  const recordPanel=document.createElement("section");recordPanel.id="records-panel";recordPanel.className="records-panel";recordPanel.hidden=true;
  recordPanel.innerHTML='<div class="records-heading"><div><span class="eyebrow">STUDENT RECORDS</span><h2>Records administration</h2><p>Choose a class, select its arm, choose a subject and enter student scores.</p></div><button type="button" class="btn btn-outline" id="records-back-dashboard">Back to dashboard</button></div><div id="records-breadcrumb" class="records-breadcrumb">All classes</div><div id="records-stage" class="records-stage"><p class="empty-state">Loading registered classes…</p></div>';
  document.querySelector(".workspace").insertBefore(recordPanel,document.querySelector(".school-tools"));
  
  const admissionButton=document.createElement("button");admissionButton.type="button";admissionButton.className="btn btn-primary";admissionButton.id="open-admissions";admissionButton.textContent="🎓 Admissions";admissionButton.hidden=!canManage;
  document.querySelector(".workspace-head").appendChild(admissionButton);
  const admissionPanel=document.createElement("section");admissionPanel.id="admissions-panel";admissionPanel.className="records-panel admissions-panel";admissionPanel.hidden=true;
  admissionPanel.innerHTML='<div class="records-heading"><div><span class="eyebrow">STUDENT ENROLMENT</span><h2>Admissions</h2><p>Choose a class and arm, then register learners temporarily in bulk or complete permanent admission individually.</p></div><button type="button" class="btn btn-outline" id="admissions-back-dashboard">Back to dashboard</button></div><div id="admissions-breadcrumb" class="records-breadcrumb">All registered classes</div><div id="admissions-stage" class="records-stage"><p class="empty-state">Loading classes…</p></div>';
  document.querySelector(".workspace").insertBefore(admissionPanel,document.querySelector(".school-tools"));
  const hideDashboardSections=view=>{const hidden=!!view;overview.hidden=hidden;document.querySelector(".school-tools").hidden=hidden;document.querySelector(".lesson-jump").hidden=hidden;const note=document.querySelector(".workspace-note");if(note)note.hidden=hidden;recordPanel.hidden=view!=="records";admissionPanel.hidden=view!=="admissions";const admin=document.getElementById("admin-controls"),exam=document.getElementById("exam-centre");if(admin)admin.hidden=true;if(exam)exam.hidden=true;};
  let admissionClass=null,admissionArm=null;
  function activateAcademicPanel(name){const tab=document.querySelector(".academic-tab[data-tab='"+name+"']");if(tab)tab.click();}
  function addModuleBackButton(section){if(!section)return;let bar=section.querySelector(":scope > .edu-module-toolbar");if(!bar){bar=document.createElement("div");bar.className="edu-module-toolbar";const back=document.createElement("button");back.type="button";back.className="btn btn-outline";back.textContent="← Back to dashboard";const note=document.createElement("span");note.className="edu-module-context";note.textContent="EduSphere school workspace";bar.append(back,note);section.insertBefore(bar,section.firstChild);back.onclick=()=>{if(classBrowser)classBrowser.hidden=true;if(staffWorkspace)staffWorkspace.hidden=true;overview.hidden=false;document.querySelector(".school-tools").hidden=true;document.querySelector(".lesson-jump").hidden=true;document.querySelector(".workspace-note").hidden=true;recordPanel.hidden=true;admissionPanel.hidden=true;const a=document.getElementById("admin-controls"),x=document.getElementById("exam-centre");if(a)a.hidden=true;if(x)x.hidden=true;};}}
  openDashboardModule=function(target){
   if(target==="open-records"){recordButton.click();overview.hidden=true;return;}
   if(target==="open-admissions"){admissionButton.click();overview.hidden=true;return;}
   const schoolTools=document.getElementById("school-lessons"),admin=document.getElementById("admin-controls"),exam=document.getElementById("exam-centre"),note=document.querySelector(".workspace-note");
   overview.hidden=true;recordPanel.hidden=true;admissionPanel.hidden=true;document.querySelector(".lesson-jump").hidden=true;if(note)note.hidden=true;
   schoolTools.hidden=false;if(classBrowser)classBrowser.hidden=true;if(staffWorkspace)staffWorkspace.hidden=true;if(directoryWorkspace)directoryWorkspace.hidden=true;
   if(target==="classes-browser"){schoolTools.hidden=true;classBrowser.hidden=false;renderClassBrowser();classBrowser.scrollIntoView({behavior:"smooth",block:"start"});return;}
   if(target==="staff-management"||target==="staff-directory"){schoolTools.hidden=true;staffWorkspace.hidden=false;staffWorkspace.querySelector("[data-staff-tab='existing']")?.click();reloadStaffManagement();staffWorkspace.scrollIntoView({behavior:"smooth",block:"start"});return;}
   if(target==="students-directory"){openStudentsDirectory();directoryWorkspace.scrollIntoView({behavior:"smooth",block:"start"});return;}
   if(target==="subjects-directory"){openSubjectsDirectory();directoryWorkspace.scrollIntoView({behavior:"smooth",block:"start"});return;}
   if(target==="open-lessons"){activateAcademicPanel("lessons");addModuleBackButton(schoolTools);}
   else if(target==="school-lessons"){activateAcademicPanel("classes");addModuleBackButton(schoolTools);}
   else if(target==="admin-controls"){activateAcademicPanel("administration");if(admin)admin.hidden=false;if(exam)exam.hidden=true;addModuleBackButton(admin);admin?.scrollIntoView({behavior:"smooth",block:"start"});return;}
   else if(target==="exam-centre"){activateAcademicPanel("administration");if(admin)admin.hidden=true;if(exam)exam.hidden=false;addModuleBackButton(exam);exam?.scrollIntoView({behavior:"smooth",block:"start"});return;}
   schoolTools.scrollIntoView({behavior:"smooth",block:"start"});
  };
  recordButton.onclick=()=>{hideDashboardSections("records");renderRecordClasses();};
  document.getElementById("records-back-dashboard").onclick=()=>{hideDashboardSections(null);document.querySelector(".school-tools").hidden=true;document.querySelector(".lesson-jump").hidden=true;document.querySelector(".workspace-note").hidden=true;};
  admissionButton.onclick=()=>{hideDashboardSections("admissions");renderAdmissionClasses();};
  document.getElementById("admissions-back-dashboard").onclick=()=>{hideDashboardSections(null);document.querySelector(".school-tools").hidden=true;document.querySelector(".lesson-jump").hidden=true;document.querySelector(".workspace-note").hidden=true;};
  async function renderAdmissionClasses(){
   admissionClass=null;admissionArm=null;
   document.getElementById("admissions-breadcrumb").textContent="All registered classes";
   const stage=document.getElementById("admissions-stage");stage.innerHTML='<p class="empty-state">Loading classes…</p>';
   const {data,error}=await db.from("classes").select("id,name,level,is_active").eq("school_id",id).order("name");
   if(error){stage.innerHTML='<p class="records-error">Could not load classes: '+escapeHtml(error.message)+'</p>';return;}
   stage.innerHTML=data?.length?'<div class="records-card-grid">'+data.map(x=>'<button type="button" class="records-choice-card admission-class-choice" data-id="'+x.id+'"><span class="records-choice-icon">🏫</span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.level)+' class</small><span>Open class →</span></button>').join("")+'</div>':'<p class="empty-state">No classes have been registered yet. Add classes in Academic Setup first.</p>';
   stage.querySelectorAll(".admission-class-choice").forEach(b=>b.onclick=()=>renderAdmissionArms(b.dataset.id,data.find(x=>x.id===b.dataset.id)));
  }
  async function renderAdmissionArms(classId,klass){
   admissionClass=klass;admissionArm=null;
   document.getElementById("admissions-breadcrumb").textContent=klass.name+" / Select arm";
   const stage=document.getElementById("admissions-stage");stage.innerHTML='<p class="empty-state">Loading arms…</p>';
   const {data,error}=await db.from("class_arms").select("id,arm").eq("school_id",id).eq("class_id",classId).order("arm");
   if(error){stage.innerHTML='<p class="records-error">Could not load arms: '+escapeHtml(error.message)+'</p>';return;}
   stage.innerHTML='<button type="button" class="btn btn-outline" id="admissions-back-classes">← All classes</button><h3>'+escapeHtml(klass.name)+' — choose an arm</h3><div class="records-card-grid">'+["A","B","C"].map(letter=>{const arm=(data||[]).find(x=>x.arm===letter);return arm?'<button type="button" class="records-choice-card admission-arm-choice" data-id="'+arm.id+'"><span class="records-choice-icon">📚</span><b>Arm '+letter+'</b><small>'+escapeHtml(klass.name)+' · '+letter+'</small><span>Open arm →</span></button>':'<div class="records-choice-card"><b>Arm '+letter+'</b><small>Not created</small></div>';}).join("")+'</div>';
   document.getElementById("admissions-back-classes").onclick=renderAdmissionClasses;
   stage.querySelectorAll(".admission-arm-choice").forEach(b=>b.onclick=()=>renderAdmissionTypes(b.dataset.id,data.find(x=>x.id===b.dataset.id)));
  }
  async function renderAdmissionTypes(armId,arm){
   admissionArm=arm;
   document.getElementById("admissions-breadcrumb").textContent=admissionClass.name+" / Arm "+arm.arm+" / Admission type";
   const stage=document.getElementById("admissions-stage");
   stage.innerHTML='<button type="button" class="btn btn-outline" id="admissions-back-arms">← Arms</button><h3>'+escapeHtml(admissionClass.name)+' · Arm '+arm.arm+'</h3><div class="admission-type-grid"><button type="button" class="admission-type-card" id="temporary-admission-open"><span>📝</span><b>Temporary Admission</b><small>Register many student names at once. Admission numbers are generated automatically, and records can be completed later.</small><strong>Open temporary admission →</strong></button><button type="button" class="admission-type-card" id="permanent-admission-open"><span>🎓</span><b>Permanent Admission</b><small>Register one student at a time with passport photograph and full personal and guardian details.</small><strong>Open permanent admission →</strong></button></div>';
   document.getElementById("admissions-back-arms").onclick=()=>renderAdmissionArms(admissionClass.id,admissionClass);
   document.getElementById("temporary-admission-open").onclick=renderTemporaryAdmission;
   document.getElementById("permanent-admission-open").onclick=()=>renderPermanentAdmission(null);
  }
  async function loadAdmissionRoster(){
   const roster=document.getElementById("admission-roster");if(!roster)return;
   roster.innerHTML='<p class="empty-state">Loading admission register…</p>';
   const {data,error}=await db.from("student_records").select("id,full_name,admission_number,admission_type,admission_document_url,created_at").eq("school_id",id).eq("class_id",admissionClass.id).eq("arm_id",admissionArm.id).eq("is_active",true).order("created_at",{ascending:false});
   if(error){roster.innerHTML='<p class="records-error">Could not load admissions: '+escapeHtml(error.message)+'</p>';return;}
   const rows=data||[];
   const temporary=rows.filter(x=>x.admission_type==="temporary");
   const permanent=rows.filter(x=>x.admission_type!=="temporary");
   roster.innerHTML='<h3>Temporary records ('+temporary.length+')</h3>'+(temporary.length?temporary.map(s=>'<div class="admission-register-row"><label>Student name<input class="temporary-name-edit" data-id="'+s.id+'" value="'+escapeHtml(s.full_name||"")+'"></label><span><small>Admission number</small><b>'+escapeHtml(s.admission_number)+'</b></span><div class="admission-row-actions"><button type="button" class="btn btn-outline save-temporary-name" data-id="'+s.id+'">Save name</button><button type="button" class="btn btn-primary complete-temporary" data-id="'+s.id+'">Complete as permanent →</button></div></div>').join(""):'<p class="empty-state">No temporary admissions in this arm yet.</p>')+'<h3>Permanent records ('+permanent.length+')</h3>'+(permanent.length?permanent.map(s=>'<div class="admission-register-row"><span><b>'+escapeHtml(s.full_name||"Student")+'</b><small>'+escapeHtml(s.admission_number)+(s.admission_document_url?' · Admission form attached':'')+'</small></span><span class="status-tag">Permanent</span></div>').join(""):'<p class="empty-state">No permanent admissions in this arm yet.</p>');
   roster.querySelectorAll(".temporary-name-edit").forEach(input=>{input.style.textTransform="uppercase";input.addEventListener("input",()=>{const pos=input.selectionStart;input.value=input.value.toUpperCase();input.setSelectionRange(pos,pos);});});
   roster.querySelectorAll(".save-temporary-name").forEach(button=>button.onclick=async()=>{const input=roster.querySelector('.temporary-name-edit[data-id="'+button.dataset.id+'"]'),name=input.value.trim();if(!name){notify("Enter the student's name.");return;}button.disabled=true;const {error}=await db.from("student_records").update({full_name:name}).eq("id",button.dataset.id).eq("school_id",id).eq("admission_type","temporary");button.disabled=false;if(error)notify("Could not update the name: "+error.message);else notify("Temporary admission updated.");});
   roster.querySelectorAll(".complete-temporary").forEach(button=>button.onclick=()=>renderPermanentAdmission(button.dataset.id));
  }

  async function renderTemporaryAdmission(){
   document.getElementById("admissions-breadcrumb").textContent=admissionClass.name+" / Arm "+admissionArm.arm+" / Temporary admission";
   const stage=document.getElementById("admissions-stage");
   stage.innerHTML='<button type="button" class="btn btn-outline" id="admissions-back-types">← Admission options</button><h3>Temporary admission — '+escapeHtml(admissionClass.name)+' · Arm '+admissionArm.arm+'</h3><p>Use this admission register like a spreadsheet. Enter one student name in each row, add more rows when needed, then save the whole list together. Admission numbers are created automatically.</p><form id="temporary-admission-form" class="temporary-admission-form"><div class="temporary-admission-toolbar"><b>Bulk student register</b><button type="button" class="btn btn-outline" id="temporary-add-rows">＋ Add 10 rows</button></div><div class="admission-upload-tools"><b>Import student names</b><label class="btn btn-outline">Choose from device files<input id="temporary-import-file" type="file" accept=".pdf,image/*" hidden></label><label class="btn btn-outline">Use camera<input id="temporary-import-camera" type="file" accept="image/*" capture="environment" hidden></label><small>Upload a PDF or photo of a class list. EduSphere will read the names and place them in the sheet for review.</small><p id="temporary-import-status" class="records-feedback" role="status"></p></div><div class="temporary-admission-table-wrap"><table class="temporary-admission-table"><thead><tr><th>#</th><th>Student full name</th><th>Action</th></tr></thead><tbody id="temporary-admission-rows"></tbody></table></div><small>Only student names and system-generated admission numbers are stored temporarily. You can edit names or complete each record as a permanent admission later.</small><button class="btn btn-primary" type="submit">Register all entered names →</button><p class="records-feedback" id="temporary-admission-feedback" role="status"></p></form><div id="admission-roster"></div>';
   document.getElementById("admissions-back-types").onclick=()=>renderAdmissionTypes(admissionArm.id,admissionArm);
   const rows=document.getElementById("temporary-admission-rows");
   const addRows=(count=10)=>{const start=rows.children.length;for(let i=0;i<count;i++){const tr=document.createElement("tr");tr.innerHTML='<td>'+(start+i+1)+'</td><td><input class="temp-name-cell" type="text" maxlength="160" style="text-transform:uppercase" placeholder="Student full name"></td><td><button type="button" class="temporary-remove-row" aria-label="Remove row">Remove</button></td>';const nameInput=tr.querySelector(".temp-name-cell");nameInput.addEventListener("input",()=>{const pos=nameInput.selectionStart;nameInput.value=nameInput.value.toUpperCase();nameInput.setSelectionRange(pos,pos);});tr.querySelector("button").onclick=()=>{tr.remove();[...rows.children].forEach((row,index)=>row.cells[0].textContent=String(index+1));};rows.appendChild(tr);}};
   addRows(10);
   document.getElementById("temporary-add-rows").onclick=()=>{if(rows.children.length>=500){notify("The register is limited to 500 rows per batch.");return;}addRows(Math.min(10,500-rows.children.length));};
   const importStatus=document.getElementById("temporary-import-status");
   const importNames=async file=>{if(!file)return;if(file.size>15*1024*1024){importStatus.textContent="File is larger than 15 MB.";return;}importStatus.textContent="Reading document…";try{const txt=await extractAdmissionText(file,p=>{importStatus.textContent="Reading document… "+p+"%";}),names=extractAdmissionNames(txt);if(!names.length){importStatus.textContent="No names recognised. Try a clearer PDF or photo, or type names manually.";return;}const blanks=[...rows.querySelectorAll(".temp-name-cell")].filter(x=>!x.value.trim()).length;if(names.length>blanks){if(rows.children.length+names.length-blanks>500)throw new Error("Import exceeds the 500-row limit.");addRows(names.length-blanks);}const inputs=[...rows.querySelectorAll(".temp-name-cell")];let j=0;for(const name of names){while(j<inputs.length&&inputs[j].value.trim())j++;if(j<inputs.length)inputs[j++].value=name;}importStatus.textContent=names.length+" possible names extracted. Review and correct the rows before registering.";}catch(err){importStatus.textContent=err.message||"Could not read document.";}};document.getElementById("temporary-import-file").onchange=e=>{importNames(e.target.files[0]);e.target.value="";};document.getElementById("temporary-import-camera").onchange=e=>{importNames(e.target.files[0]);e.target.value="";};

   document.getElementById("temporary-admission-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),feedback=document.getElementById("temporary-admission-feedback");const names=[...rows.querySelectorAll(".temp-name-cell")].map(x=>x.value.trim()).filter(Boolean);if(!names.length){feedback.textContent="Enter at least one student name.";return;}if(names.length>500){feedback.textContent="A maximum of 500 names can be registered at once.";return;}button.disabled=true;button.textContent="Registering "+names.length+" students…";const {data,error}=await db.rpc("register_temporary_admissions",{p_school_id:id,p_class_id:admissionClass.id,p_arm_id:admissionArm.id,p_names:names});button.disabled=false;button.textContent="Register all entered names →";if(error){feedback.textContent="Admissions were not saved: "+error.message;return;}feedback.textContent=(data||[]).length+" temporary admission(s) registered successfully. Their admission numbers have been generated.";rows.innerHTML="";addRows(10);notify("Temporary admissions saved.");await loadAdmissionRoster();};
   await loadAdmissionRoster();
  }
  async function renderPermanentAdmission(existingId){
   let existing=null;
   if(existingId){const result=await db.from("student_records").select("id,full_name,admission_number,date_of_birth,gender,guardian_name,guardian_phone,home_address,previous_school,passport_url,admission_document_url").eq("id",existingId).eq("school_id",id).maybeSingle();if(result.error){notify("Could not open temporary record: "+result.error.message);return;}existing=result.data;}
   document.getElementById("admissions-breadcrumb").textContent=admissionClass.name+" / Arm "+admissionArm.arm+" / Permanent admission";
   const stage=document.getElementById("admissions-stage");
   stage.innerHTML='<button type="button" class="btn btn-outline" id="admissions-back-types">← Admission options</button><h3>'+(existing?'Complete temporary admission':'Permanent admission')+' — '+escapeHtml(admissionClass.name)+' · Arm '+admissionArm.arm+'</h3><form id="permanent-admission-form" class="permanent-admission-form"><label>Student full name *<input name="full_name" required value="'+escapeHtml(existing?.full_name||"")+'"></label><label>Date of birth<input name="date_of_birth" type="date" value="'+escapeHtml(existing?.date_of_birth||"")+'"></label><label>Gender<select name="gender"><option value="">Select gender</option><option '+(existing?.gender==="Female"?"selected":"")+' value="Female">Female</option><option '+(existing?.gender==="Male"?"selected":"")+' value="Male">Male</option></select></label><label>Parent / Guardian name<input name="guardian_name" value="'+escapeHtml(existing?.guardian_name||"")+'"></label><label>Parent / Guardian phone<input name="guardian_phone" type="tel" value="'+escapeHtml(existing?.guardian_phone||"")+'"></label><label>Home address<textarea name="home_address" rows="2">'+escapeHtml(existing?.home_address||"")+'</textarea></label><label>Previous school (optional)<input name="previous_school" value="'+escapeHtml(existing?.previous_school||"")+'"></label><div class="admission-upload-tools"><b>Student passport photograph</b><label class="btn btn-outline">Choose passport from files<input name="passport_file" type="file" accept="image/*" hidden></label><label class="btn btn-outline">Take passport photo<input name="passport_camera" type="file" accept="image/*" capture="environment" hidden></label><small>Select a passport image or take a photo. An existing passport remains saved unless replaced.</small></div><div class="admission-passport-preview">'+(existing?.passport_url?'<small>Current passport file is saved.</small>':'Passport photograph will be stored securely in the school passport folder.')+'</div><div class="admission-upload-tools"><b>Admission form / supporting document</b><label class="btn btn-outline">Choose document from files<input name="admission_document_file" type="file" accept=".pdf,image/*" hidden></label><label class="btn btn-outline">Scan with camera<input name="admission_document_camera" type="file" accept="image/*" capture="environment" hidden></label><small>Upload a PDF or photo of the admission form. EduSphere will extract details for your review.</small><p id="permanent-import-status" class="records-feedback" role="status"></p><div id="permanent-document-preview" class="admission-document-preview">Your uploaded admission form will be attached to this student record.</div></div><button class="btn btn-primary" type="submit">'+(existing?'Save permanent student record':'Register permanent admission')+' →</button><p class="records-feedback" id="permanent-admission-feedback" role="status"></p></form>';
   document.getElementById("admissions-back-types").onclick=()=>renderAdmissionTypes(admissionArm.id,admissionArm);
   const permanentForm=document.getElementById("permanent-admission-form"),importStatus=document.getElementById("permanent-import-status"),docPreview=document.getElementById("permanent-document-preview");
   const importPermanentDocument=async file=>{if(!file)return;if(file.size>15*1024*1024){importStatus.textContent="File is larger than 15 MB.";return;}importStatus.textContent="Reading admission form…";try{const txt=await extractAdmissionText(file,p=>{importStatus.textContent="Reading admission form… "+p+"%";});fillPermanentAdmissionFromText(txt,permanentForm);docPreview.textContent="Document read. Review extracted fields above and correct mistakes before saving. The original file will be attached when saved.";importStatus.textContent="Extraction complete. Review details before saving.";}catch(err){importStatus.textContent=err.message||"Could not read document.";}};permanentForm.elements.admission_document_file.onchange=e=>importPermanentDocument(e.target.files[0]);permanentForm.elements.admission_document_camera.onchange=e=>importPermanentDocument(e.target.files[0]);
   const permanentName=document.querySelector("#permanent-admission-form [name='full_name']");permanentName.style.textTransform="uppercase";permanentName.addEventListener("input",()=>{const pos=permanentName.selectionStart;permanentName.value=permanentName.value.toUpperCase();permanentName.setSelectionRange(pos,pos);});
   document.getElementById("permanent-admission-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),button=form.querySelector('button[type="submit"]'),feedback=document.getElementById("permanent-admission-feedback"),fullName=String(fd.get("full_name")||"").trim(),file=form.elements.passport_file.files[0]||form.elements.passport_camera.files[0],documentFile=form.elements.admission_document_file.files[0]||form.elements.admission_document_camera.files[0];if(!fullName){feedback.textContent="Enter the student's full name.";return;}if(!existing&&!file){feedback.textContent="Choose a passport image or take a passport photo.";return;}if(file&&(!file.type.startsWith("image/")||file.size>5*1024*1024)){feedback.textContent="Choose an image file no larger than 5 MB.";return;}button.disabled=true;button.textContent="Saving student admission…";let passportPath=existing?.passport_url||null,admissionDocumentPath=existing?.admission_document_url||null;if(file){if(!file.type.startsWith("image/")||file.size>5*1024*1024){feedback.textContent="Passport photo must be an image no larger than 5 MB.";button.disabled=false;return;}const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");passportPath=id+"/admissions/"+Date.now()+"-passport-"+safeName;const upload=await db.storage.from("school-passports").upload(passportPath,file,{upsert:false,contentType:file.type});if(upload.error){feedback.textContent="Passport upload failed: "+upload.error.message;button.disabled=false;button.textContent=existing?"Save permanent student record →":"Register permanent admission →";return;}}if(documentFile){if(documentFile.size>15*1024*1024||!(documentFile.type==="application/pdf"||documentFile.type.startsWith("image/"))){feedback.textContent="Admission document must be a PDF or image no larger than 15 MB.";button.disabled=false;return;}const safeDoc=documentFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");admissionDocumentPath=id+"/admissions/"+Date.now()+"-form-"+safeDoc;const docUpload=await db.storage.from("school-passports").upload(admissionDocumentPath,documentFile,{upsert:false,contentType:documentFile.type});if(docUpload.error){feedback.textContent="Admission document upload failed: "+docUpload.error.message;button.disabled=false;button.textContent=existing?"Save permanent student record →":"Register permanent admission →";return;}}const details={full_name:fullName,date_of_birth:String(fd.get("date_of_birth")||"")||null,gender:String(fd.get("gender")||"")||null,guardian_name:String(fd.get("guardian_name")||"").trim()||null,guardian_phone:String(fd.get("guardian_phone")||"").trim()||null,home_address:String(fd.get("home_address")||"").trim()||null,previous_school:String(fd.get("previous_school")||"").trim()||null,passport_url:passportPath,admission_document_url:admissionDocumentPath,admission_type:"permanent",class_id:admissionClass.id,arm_id:admissionArm.id,is_active:true};let result;if(existing){result=await db.from("student_records").update(details).eq("id",existing.id).eq("school_id",id).select("id").single();}else{const generated=await db.rpc("generate_school_admission_number",{p_school_id:id});if(generated.error){feedback.textContent="Could not generate an admission number: "+generated.error.message;button.disabled=false;button.textContent="Register permanent admission →";return;}result=await db.from("student_records").insert({...details,school_id:id,admission_number:generated.data}).select("id").single();}button.disabled=false;button.textContent=existing?"Save permanent student record →":"Register permanent admission →";if(result.error){feedback.textContent="Student record was not saved: "+result.error.message;return;}notify(existing?"Temporary record completed as permanent admission.":"Permanent admission registered successfully.");await renderAdmissionTypes(admissionArm.id,admissionArm);};
  }

  recordButton.onclick=()=>{hideDashboardSections("records");renderRecordClasses();};
  document.getElementById("records-back-dashboard").onclick=()=>hideDashboardSections(null);
  let recordClass=null,recordArm=null,recordSubject=null;
  async function renderRecordClasses(){
   recordClass=null;recordArm=null;recordSubject=null;
   document.getElementById("records-breadcrumb").textContent="All registered classes";
   const stage=document.getElementById("records-stage");stage.innerHTML='<p class="empty-state">Loading classes…</p>';
   const {data,error}=await db.from("classes").select("id,name,level,is_active").eq("school_id",id).order("name");
   if(error){stage.innerHTML='<p class="records-error">Could not load classes: '+escapeHtml(error.message)+'</p>';return;}
   const visibleClasses=canManage?data:(data||[]).filter(c=>staffFormClassIds.includes(c.id)||staffSubjectAssignments.some(a=>a.class_id===c.id));
    stage.innerHTML=visibleClasses?.length?'<div class="records-card-grid">'+visibleClasses.map(c=>'<button type="button" class="records-choice-card record-class-choice" data-id="'+c.id+'"><span class="records-choice-icon">🏫</span><b>'+escapeHtml(c.name)+'</b><small>'+escapeHtml(c.level)+' class</small><span>Open class →</span></button>').join("")+'</div>':'<p class="empty-state">No active classes are registered yet. Add classes in Academic Setup first.</p>';
   stage.querySelectorAll(".record-class-choice").forEach(b=>b.onclick=()=>renderRecordArms(b.dataset.id,data.find(c=>c.id===b.dataset.id)));
  }
  async function renderRecordArms(classId,klass){
   recordClass=klass;recordArm=null;recordSubject=null;
   document.getElementById("records-breadcrumb").textContent=klass.name+" / Select arm";
   const stage=document.getElementById("records-stage");stage.innerHTML='<p class="empty-state">Loading arms…</p>';
   const {data,error}=await db.from("class_arms").select("id,arm").eq("school_id",id).eq("class_id",classId).order("arm");
   if(error){stage.innerHTML='<p class="records-error">Could not load class arms: '+escapeHtml(error.message)+'</p>';return;}
   const formAssignmentsForClass=staffFormAssignments.filter(x=>x.class_id===classId),hasWholeClassAssignment=formAssignmentsForClass.some(x=>!x.arm_id),isSubAdminForClass=staffSubAdminClassIds.includes(classId),visibleArms=canManage||isSubAdminForClass||hasWholeClassAssignment?data:(data||[]).filter(a=>formAssignmentsForClass.some(x=>x.arm_id===a.id)||staffSubjectAssignments.some(x=>x.class_id===classId&&(!x.arm_id||x.arm_id===a.id))),armLetters=canManage||isSubAdminForClass||hasWholeClassAssignment?["A","B","C"]:(isFormTeacher&&formAssignmentsForClass.length?visibleArms.map(x=>x.arm):["A","B","C"]);
   stage.innerHTML='<button type="button" class="btn btn-outline" id="records-back-classes">← All classes</button><h3>'+escapeHtml(klass.name)+' — choose an arm</h3><div class="records-card-grid">'+armLetters.map(letter=>{const arm=visibleArms?.find(x=>x.arm===letter);return arm?'<button type="button" class="records-choice-card record-arm-choice" data-id="'+arm.id+'"><span class="records-choice-icon">📚</span><b>Arm '+letter+'</b><small>'+escapeHtml(klass.name)+' · '+letter+'</small><span>Open arm →</span></button>':'';}).join("")+'</div>';
   document.getElementById("records-back-classes").onclick=renderRecordClasses;
   stage.querySelectorAll(".record-arm-choice").forEach(b=>b.onclick=()=>renderRecordSubject(b.dataset.id,data.find(x=>x.id===b.dataset.id)));
  }
  async function renderRecordSubject(armId,arm){
   recordArm=arm;recordSubject=null;
   document.getElementById("records-breadcrumb").textContent=recordClass.name+" / Arm "+arm.arm+" / Select subject";
   const stage=document.getElementById("records-stage");stage.innerHTML='<p class="empty-state">Loading subjects…</p>';
   const sss=/^sss\s*\d/i.test(recordClass.name||"");
   const {data:assignedSubjects,error:assignmentError}=sss
    ?await db.from("class_arm_subjects").select("subjects(id,name,code)").eq("school_id",id).eq("class_id",recordClass.id).eq("arm_id",armId)
    :await db.from("class_subjects").select("subjects(id,name,code)").eq("school_id",id).eq("class_id",recordClass.id);
   let data=(assignedSubjects||[]).map(x=>x.subjects).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name));
    if(!canManage&&!staffSubAdminClassIds.includes(recordClass.id)&&!staffFormAssignments.some(f=>f.class_id===recordClass.id&&(!f.arm_id||f.arm_id===armId)))data=data.filter(sub=>staffSubjectAssignments.some(a=>a.class_id===recordClass.id&&a.subject_id===sub.id&&(!a.arm_id||a.arm_id===armId)));
   if(assignmentError){stage.innerHTML='<p class="records-error">Could not load assigned subjects: '+escapeHtml(assignmentError.message)+'</p>';return;}
   stage.innerHTML='<button type="button" class="btn btn-outline" id="records-back-arms">← Arms</button><h3>'+escapeHtml(recordClass.name)+' · Arm '+arm.arm+'</h3><div class="records-subject-picker"><label>Select subject<select id="records-subject-select"><option value="">Choose a subject to record</option>'+(data||[]).map(s=>'<option value="'+s.id+'">'+escapeHtml(s.name)+'</option>').join("")+'</select></label><label>Term<select id="records-term"><option>First Term</option><option>Second Term</option><option>Third Term</option></select></label><label>Academic session<input id="records-session" value="2026/2027" maxlength="20"></label><button type="button" class="btn btn-primary" id="records-open-sheet">Open score sheet →</button></div>';
   document.getElementById("records-back-arms").onclick=()=>renderRecordArms(recordClass.id,recordClass);
   stage.querySelector(".records-subject-picker").insertAdjacentHTML("beforeend",'<button type="button" class="btn btn-outline" id="records-open-result-template">📄 Automatic arm result template</button>');
   document.getElementById("records-open-sheet").onclick=()=>{const select=document.getElementById("records-subject-select");if(!select.value){notify("Please select a subject first.");return;}recordSubject=data.find(s=>s.id===select.value);renderScoreSheet();};
   document.getElementById("records-open-result-template").onclick=()=>renderArmResultTemplate(data);
  }
  async function renderArmResultTemplate(armSubjects){
   const stage=document.getElementById("records-stage"),term=document.getElementById("records-term").value,session=document.getElementById("records-session").value.trim()||"2026/2027";
    const canEnterCurrentSubject=canManage||staffSubjectAssignments.some(a=>a.class_id===recordClass.id&&a.subject_id===recordSubject.id&&(!a.arm_id||a.arm_id===recordArm.id));
   document.getElementById("records-breadcrumb").textContent=recordClass.name+" / Arm "+recordArm.arm+" / Automatic result template";
   stage.innerHTML='<p class="empty-state">Preparing the school report cards…</p>';
   const subjectIds=(armSubjects||[]).map(s=>s.id);
   const [studentResult,scoreResult,gradeResult,schoolResult]=await Promise.all([
    db.from("student_records").select("id,full_name,admission_number,arm_id,passport_url,profiles(full_name)").eq("school_id",id).eq("class_id",recordClass.id).eq("arm_id",recordArm.id).eq("is_active",true).order("admission_number"),
    subjectIds.length?db.from("student_subject_scores").select("student_record_id,subject_id,first_ca,second_ca,project,exam_score,score,total_score,max_score").eq("school_id",id).eq("class_id",recordClass.id).eq("arm_id",recordArm.id).eq("term",term).eq("session_name",session).in("subject_id",subjectIds):Promise.resolve({data:[],error:null}),
    db.from("school_grading_scales").select("grade,minimum_percentage,maximum_percentage").eq("school_id",id).order("minimum_percentage",{ascending:false}),
    db.from("schools").select("name,address,city,state,country,phone,email").eq("id",id).maybeSingle()
   ]);
   if(studentResult.error||scoreResult.error||schoolResult.error){stage.innerHTML='<button type="button" class="btn btn-outline" id="result-back-arm">← Arm subjects</button><p class="records-error">Could not compile report cards: '+escapeHtml(studentResult.error?.message||scoreResult.error?.message||schoolResult.error?.message)+'</p>';document.getElementById("result-back-arm").onclick=()=>renderRecordSubject(recordArm.id,recordArm);return;}
   const pupils=studentResult.data||[],scores=scoreResult.data||[],school=schoolResult.data||{};
   const bands=gradeResult.data?.length?gradeResult.data:[{grade:"A",minimum_percentage:75,maximum_percentage:100},{grade:"B",minimum_percentage:65,maximum_percentage:74.99},{grade:"C",minimum_percentage:55,maximum_percentage:64.99},{grade:"D",minimum_percentage:45,maximum_percentage:54.99},{grade:"E",minimum_percentage:40,maximum_percentage:44.99},{grade:"F",minimum_percentage:0,maximum_percentage:39.99}];
   const scoreMap=new Map(scores.map(x=>[x.student_record_id+"|"+x.subject_id,x]));
   const total=x=>x?Number(x.first_ca||0)+Number(x.second_ca||0)+Number(x.project||0)+Number(x.exam_score||0):0;
   const grade=n=>bands.find(g=>n>=Number(g.minimum_percentage)&&n<=Number(g.maximum_percentage))?.grade||"—";
   const summaries=pupils.map(p=>{const marks=armSubjects.map(sub=>{const v=scoreMap.get(p.id+"|"+sub.id);return {subject:sub,record:v,total:total(v)};}),entered=marks.filter(m=>m.record),aggregate=entered.reduce((n,m)=>n+m.total,0),max=entered.reduce((n,m)=>n+Number(m.record.max_score||100),0);return {student:p,marks,aggregate,max,average:entered.length?aggregate/entered.length:0,entered:entered.length};});
   const ranked=[...summaries].sort((a,b)=>b.aggregate-a.aggregate),positions=new Map();let previous=null,rank=0;
   ranked.forEach((x,i)=>{if(previous===null||x.aggregate<previous)rank=i+1;positions.set(x.student.id,rank);previous=x.aggregate;});
   const signedPassports=new Map();
   await Promise.all(pupils.map(async p=>{if(!p.passport_url)return;try{const r=await db.storage.from("school-passports").createSignedUrl(p.passport_url,3600);if(!r.error&&r.data?.signedUrl)signedPassports.set(p.id,r.data.signedUrl);}catch(_){}}));
   const schoolName=school.name||"SCHOOL NAME",schoolAddress=[school.address,school.city,school.state,school.country].filter(Boolean).join(", "),schoolContact=[school.phone,school.email].filter(Boolean).join("  |  ");
   const gradeKey=bands.slice().sort((a,b)=>Number(b.minimum_percentage)-Number(a.minimum_percentage)).map(g=>escapeHtml(g.grade)+" – "+Number(g.minimum_percentage)+"% to "+Number(g.maximum_percentage)+"%").join(" · ");const ratingLabels=["E","VG","G","F","P"],ratingNames=["Excellent","Very Good","Good","Fair","Poor"];
   const ratingRows=["Handwriting","Drawing and colouring","Handwork / craft","Sports and games","Use of tools and materials","Coordination and movement"];
   const affectiveRows=["Punctuality","Attendance","Neatness","Honesty","Politeness","Cooperation","Leadership","Self-control"];
   const cards=summaries.map(x=>{
    const name=x.student.full_name||x.student.profiles?.full_name||"Student",passport=signedPassports.get(x.student.id);
    const ratings=rows=>rows.map(label=>'<tr><td>'+label+'</td>'+ratingLabels.map(r=>'<td class="rating-cell"></td>').join("")+'</tr>').join("");
    const academicRows=x.marks.map(m=>{const v=m.record;return '<tr><td class="subject-name">'+escapeHtml(m.subject.name)+'</td><td>'+(v?.first_ca??"—")+'</td><td>'+(v?.second_ca??"—")+'</td><td>'+(v?.project??"—")+'</td><td>'+(v?.exam_score??"—")+'</td><td class="subject-total">'+(v?m.total.toFixed(2).replace(/\.00$/,""):"—")+'</td><td>'+(v?grade(m.total):"—")+'</td></tr>';}).join("");
    return '<article class="individual-result-card report-card-bw"><header class="report-school-heading"><div class="report-school-monogram">EDU</div><div class="report-school-identity"><h1>'+escapeHtml(schoolName)+'</h1><p>'+escapeHtml(schoolAddress||"School address")+'</p><small>'+escapeHtml(schoolContact)+'</small><small class="report-school-website">www.deglobal.edusphere.ng.com</small><h2>STUDENT ACADEMIC REPORT</h2></div><div class="report-passport">'+(passport?'<img src="'+escapeHtml(passport)+'" alt="Student passport">':'<span>STUDENT<br>PASSPORT</span>')+'</div></header><div class="report-session-strip"><b>'+escapeHtml(term.toUpperCase())+' REPORT</b><span>ACADEMIC SESSION: '+escapeHtml(session)+'</span></div><section class="report-student-details"><div><small>STUDENT NAME</small><b>'+escapeHtml(name)+'</b></div><div><small>ADMISSION NUMBER</small><b>'+escapeHtml(x.student.admission_number||"—")+'</b></div><div><small>CLASS / ARM</small><b>'+escapeHtml(recordClass.name)+' / '+escapeHtml(recordArm.arm)+'</b></div><div><small>POSITION</small><b>'+positions.get(x.student.id)+' OF '+pupils.length+'</b></div></section><h3 class="report-section-title">A. ACADEMIC PERFORMANCE</h3><div class="score-sheet-wrap"><table class="individual-result-table report-academic-table"><thead><tr><th>SUBJECT</th><th>1ST CA<br>/10</th><th>2ND CA<br>/10</th><th>PROJECT<br>/10</th><th>EXAM<br>/70</th><th>TOTAL<br>/100</th><th>GRADE</th></tr></thead><tbody>'+academicRows+'</tbody></table></div><p class="report-grade-key"><b>Academic grading key:</b> '+gradeKey+'</p><div class="report-academic-summary"><div><small>AGGREGATE</small><b>'+x.aggregate.toFixed(2).replace(/\.00$/,"")+' / '+x.max+'</b></div><div><small>AVERAGE</small><b>'+x.average.toFixed(2)+'%</b></div><div><small>SUBJECTS SCORED</small><b>'+x.entered+' / '+armSubjects.length+'</b></div><div><small>CLASS POSITION</small><b>'+positions.get(x.student.id)+' / '+pupils.length+'</b></div></div><h3 class="report-section-title">B. ATTENDANCE RECORD</h3><table class="report-assessment-table report-attendance-table"><thead><tr><th>School days opened</th><th>Days present</th><th>Days absent</th><th>Attendance (%)</th></tr></thead><tbody><tr><td class="write-in-cell"></td><td class="write-in-cell"></td><td class="write-in-cell"></td><td class="write-in-cell"></td></tr></tbody></table><h3 class="report-section-title">C. PSYCHOMOTOR SKILLS</h3><table class="report-assessment-table"><thead><tr><th>Skill / Activity</th>'+ratingLabels.map((r,i)=>'<th>'+r+'<br><small>'+ratingNames[i]+'</small></th>').join("")+'</tr></thead><tbody>'+ratings(ratingRows)+'</tbody></table><h3 class="report-section-title">D. AFFECTIVE DOMAIN / CHARACTER DEVELOPMENT</h3><table class="report-assessment-table"><thead><tr><th>Behaviour / Trait</th>'+ratingLabels.map((r,i)=>'<th>'+r+'<br><small>'+ratingNames[i]+'</small></th>').join("")+'</tr></thead><tbody>'+ratings(affectiveRows)+'</tbody></table><p class="report-rating-key"><b>Rating key:</b> E – Excellent · VG – Very Good · G – Good · F – Fair · P – Poor. Tick one rating per row.</p><section class="report-comments"><div><b>Form Teacher’s Remark</b><span></span></div><div><b>Principal’s Remark</b><span></span></div></section><section class="report-signatures"><div>Form Teacher’s Signature <span></span></div><div>Principal’s Signature <span></span></div><div>School Stamp <span></span></div></section><footer class="report-next-term"><span>Next term begins: __________________________</span></footer></article>';
   }).join("");
   stage.innerHTML='<div class="result-template-toolbar"><button type="button" class="btn btn-outline" id="result-back-arm">← Arm subjects</button><div><span class="eyebrow">PREMIUM BLACK &amp; WHITE REPORT</span><h3>'+escapeHtml(recordClass.name)+' · Arm '+escapeHtml(recordArm.arm)+'</h3><p>'+escapeHtml(term)+' · '+escapeHtml(session)+' · '+armSubjects.length+' assigned subjects</p></div><button type="button" class="btn btn-primary" id="print-arm-results">Print report cards</button></div>'+(pupils.length?cards:'<p class="empty-state">No active students are registered in this arm yet.</p>');
   document.getElementById("result-back-arm").onclick=()=>renderRecordSubject(recordArm.id,recordArm);
   document.getElementById("print-arm-results").onclick=()=>window.print();
  }
  async function renderScoreSheet(){
   const stage=document.getElementById("records-stage"),term=document.getElementById("records-term").value,session=document.getElementById("records-session").value.trim()||"2026/2027";
   const canEnterCurrentSubject=canManage||staffSubjectAssignments.some(a=>a.class_id===recordClass.id&&a.subject_id===recordSubject.id&&(!a.arm_id||a.arm_id===recordArm.id));
   document.getElementById("records-breadcrumb").textContent=recordClass.name+" / Arm "+recordArm.arm+" / "+recordSubject.name+" / Score sheet";
   stage.innerHTML='<p class="empty-state">Loading student list and scores…</p>';
   const {data:students,error}=await db.from("student_records").select("id,full_name,admission_number,arm_id,profiles(full_name)").eq("school_id",id).eq("class_id",recordClass.id).eq("is_active",true).order("admission_number");
   if(error){stage.innerHTML='<p class="records-error">Could not load students: '+escapeHtml(error.message)+'</p>';return;}
   const assigned=(students||[]).filter(s=>s.arm_id===recordArm.id),unassigned=(students||[]).filter(s=>!s.arm_id);
   if(!assigned.length&&!unassigned.length){stage.innerHTML='<button type="button" class="btn btn-outline" id="records-back-subject">← Subjects</button><p class="empty-state">No active students are registered in '+escapeHtml(recordClass.name)+'.</p>';if(!canEnterCurrentSubject){stage.querySelectorAll(".score-entry-input").forEach(x=>{x.disabled=true;x.readOnly=true;});const save=document.getElementById("save-record-scores");if(save){save.disabled=true;save.textContent="View only — subject assigned to another teacher";}}
    document.getElementById("records-back-subject").onclick=()=>renderRecordSubject(recordArm.id,recordArm);return;}
   const {data:scores,error:scoreError}=await db.from("student_subject_scores").select("student_record_id,first_ca,second_ca,project,exam_score,total_score").eq("school_id",id).eq("subject_id",recordSubject.id).eq("term",term).eq("session_name",session);
    if(scoreError){stage.innerHTML='<p class="records-error">'+escapeHtml(scoreError.message)+'</p>';return;}
    const scoreMap=new Map((scores||[]).map(s=>[s.student_record_id,s]));
    const gr=await db.from("school_grading_scales").select("grade,minimum_percentage,maximum_percentage").eq("school_id",id).order("minimum_percentage",{ascending:false});
    const bands=gr.data?.length?gr.data:[{grade:"A",minimum_percentage:75,maximum_percentage:100},{grade:"B",minimum_percentage:65,maximum_percentage:74.99},{grade:"C",minimum_percentage:55,maximum_percentage:64.99},{grade:"D",minimum_percentage:45,maximum_percentage:54.99},{grade:"E",minimum_percentage:40,maximum_percentage:44.99},{grade:"F",minimum_percentage:0,maximum_percentage:39.99}];
    const fields=["first_ca","second_ca","project","exam_score"],labels={first_ca:"First CA",second_ca:"Second CA",project:"Project",exam_score:"Exams"},limits={first_ca:10,second_ca:10,project:10,exam_score:70};
    const current=new Map(assigned.map(s=>{const v=scoreMap.get(s.id)||{};return [s.id,{first_ca:Number(v.first_ca||0),second_ca:Number(v.second_ca||0),project:Number(v.project||0),exam_score:Number(v.exam_score||0)}];}));
    const total=v=>fields.reduce((n,k)=>n+Number(v?.[k]||0),0),grade=n=>bands.find(g=>n>=Number(g.minimum_percentage)&&n<=Number(g.maximum_percentage))?.grade||"—";
    const rows=assigned.map((s,i)=>{const v=current.get(s.id),name=s.full_name||s.profiles?.full_name||"Student";return '<tr class="score-student-row" data-student="'+s.id+'"><td>'+(i+1)+'</td><td>'+escapeHtml(name)+'</td><td>'+escapeHtml(s.admission_number)+'</td>'+fields.map(k=>'<td><input class="score-entry-input" type="number" inputmode="decimal" min="0" max="'+limits[k]+'" step="0.01" data-student="'+s.id+'" data-field="'+k+'" data-row="'+i+'" value="'+(scoreMap.get(s.id)?.[k]??"")+'" aria-label="'+labels[k]+' for '+escapeHtml(name)+'"></td>').join("")+'<td class="score-total">'+total(v)+'</td><td class="score-grade">'+grade(total(v))+'</td><td class="score-average">—</td><td class="score-position">—</td></tr>';}).join("");
    stage.innerHTML='<button type="button" class="btn btn-outline" id="records-back-subject">← Subjects</button><div class="score-sheet-heading"><div><h3>'+escapeHtml(recordClass.name)+' · Arm '+recordArm.arm+'</h3><p>'+escapeHtml(recordSubject.name)+' · '+escapeHtml(term)+' · '+escapeHtml(session)+'</p></div><span class="status-tag">Score sheet · 100 marks</span></div>'+(unassigned.length?'<div class="records-unassigned"><b>Students not yet assigned to an arm</b><p>Assign them to Arm '+recordArm.arm+' here if appropriate.</p>'+unassigned.map(s=>'<div class="records-student-row"><span>'+escapeHtml(s.full_name||s.profiles?.full_name||"Student")+' · '+escapeHtml(s.admission_number)+'</span><button type="button" class="btn btn-outline assign-record-arm" data-id="'+s.id+'">Assign to Arm '+recordArm.arm+'</button></div>').join("")+'</div>':'')+
    '<div class="score-entry-toolbar"><label>Smart keyboard direction<select id="score-entry-direction"><option value="horizontal">Horizontal — across columns</option><option value="vertical">Vertical — down rows</option></select></label><button type="button" class="btn btn-outline" id="score-entry-next">Next cell ↵</button><span>Enter / Tab advances. Shift + Tab goes back.</span><b>Class average: <strong id="score-class-average">—</strong></b></div><div class="score-sheet-wrap"><table class="score-sheet"><thead><tr><th>#</th><th>Student</th><th>Admission No.</th><th>First CA /10</th><th>Second CA /10</th><th>Project /10</th><th>Exams /70</th><th>Total /100</th><th>Grade</th><th>Average</th><th>Position in class</th></tr></thead><tbody>'+(rows||'<tr><td colspan="11">No students are assigned to this arm yet.</td></tr>')+'</tbody></table></div><button type="button" class="btn btn-primary" id="save-record-scores" '+(!assigned.length?'disabled':'')+'>Save score sheet</button><p class="records-feedback" id="records-feedback" role="status"></p>';
    document.getElementById("records-back-subject").onclick=()=>renderRecordSubject(recordArm.id,recordArm);
    if(!canEnterCurrentSubject){stage.querySelectorAll(".score-entry-input").forEach(x=>{x.disabled=true;x.readOnly=true;});const save=document.getElementById("save-record-scores");if(save){save.disabled=true;save.textContent="View only — subject assigned to another teacher";}}
    if(!canManage)stage.querySelectorAll(".assign-record-arm").forEach(x=>x.remove());
    stage.querySelectorAll(".assign-record-arm").forEach(b=>b.onclick=async()=>{const {error}=await db.from("student_records").update({arm_id:recordArm.id}).eq("id",b.dataset.id).eq("school_id",id);if(error)notify(error.message);else renderScoreSheet();});
    const direction=document.getElementById("score-entry-direction");direction.value=sessionStorage.getItem("edusphere-score-entry-direction")||"horizontal";direction.onchange=()=>sessionStorage.setItem("edusphere-score-entry-direction",direction.value);
    const ordered=()=>{const a=[...stage.querySelectorAll(".score-entry-input")];return direction.value==="vertical"?a.sort((x,y)=>fields.indexOf(x.dataset.field)-fields.indexOf(y.dataset.field)||Number(x.dataset.row)-Number(y.dataset.row)):a.sort((x,y)=>Number(x.dataset.row)-Number(y.dataset.row)||fields.indexOf(x.dataset.field)-fields.indexOf(y.dataset.field));};
    const move=(el,step)=>{const a=ordered(),i=a.indexOf(el);if(a.length){const n=a[(i+step+a.length)%a.length];n.focus();n.select?.();}};
    let examIdleTimer=null;
    const scheduleExamAdvance=input=>{clearTimeout(examIdleTimer);if(input.value.trim()==="")return;examIdleTimer=setTimeout(()=>{if(document.activeElement===input&&input.value.trim()!=="")move(input,1);},2000);};
    const refreshTotals=()=>{
      const totals=students.map(s=>({id:s.id,value:current.has(s.id)?total(current.get(s.id)):total(scoreMap.get(s.id)||{})}));
      const average=totals.length?totals.reduce((n,x)=>n+x.value,0)/totals.length:0,sorted=[...totals].sort((a,b)=>b.value-a.value),positions=new Map();let prev=null,rank=0;
      sorted.forEach((x,i)=>{if(prev===null||x.value<prev)rank=i+1;positions.set(x.id,rank);prev=x.value;});
      assigned.forEach(s=>{const tr=stage.querySelector('.score-student-row[data-student="'+s.id+'"]');if(!tr)return;const n=total(current.get(s.id));tr.querySelector(".score-total").textContent=n.toFixed(2).replace(/\.00$/,"");tr.querySelector(".score-grade").textContent=grade(n);tr.querySelector(".score-average").textContent=average.toFixed(2).replace(/\.00$/,"");tr.querySelector(".score-position").textContent=positions.get(s.id)||"—";});
      document.getElementById("score-class-average").textContent=average.toFixed(2).replace(/\.00$/,"")+"/100";
    };
    stage.querySelectorAll(".score-entry-input").forEach(input=>{
      input.oninput=()=>{const max=limits[input.dataset.field],v=input.value===""?null:Number(input.value);if(v!==null&&(!Number.isFinite(v)||v<0||v>max)){input.value="";current.get(input.dataset.student)[input.dataset.field]=0;notify(labels[input.dataset.field]+" must be 0–"+max+". Invalid value cleared.");clearTimeout(examIdleTimer);}else current.get(input.dataset.student)[input.dataset.field]=v??0;refreshTotals();if(input.dataset.field==="exam_score"){scheduleExamAdvance(input);}else if(v!==null&&v>1){move(input,1);}};
      input.onkeydown=e=>{if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();clearTimeout(examIdleTimer);move(input,e.shiftKey?-1:1);return;}if(input.dataset.field==="exam_score")scheduleExamAdvance(input);};
    });
    document.getElementById("score-entry-next").onclick=()=>{const el=stage.querySelector(".score-entry-input:focus")||ordered()[0];if(el)move(el,1);};
    refreshTotals();
    document.getElementById("save-record-scores").onclick=async()=>{
      const btn=document.getElementById("save-record-scores"),feedback=document.getElementById("records-feedback");btn.disabled=true;btn.textContent="Saving score sheet…";
      const payload=assigned.map(s=>{const v=current.get(s.id);return {school_id:id,student_record_id:s.id,class_id:recordClass.id,arm_id:recordArm.id,subject_id:recordSubject.id,term,session_name:session,first_ca:v.first_ca,second_ca:v.second_ca,project:v.project,exam_score:v.exam_score,ca_score:v.first_ca+v.second_ca+v.project,score:total(v),total_score:total(v),max_score:100,recorded_by:null};});
      const {data:{user:u}}=await db.auth.getUser();payload.forEach(x=>x.recorded_by=u?.id||null);
      const {error}=await db.from("student_subject_scores").upsert(payload,{onConflict:"student_record_id,subject_id,term,session_name"});
      if(error){feedback.textContent="Scores were not saved: "+error.message;btn.disabled=false;btn.textContent="Save score sheet";return;}
      feedback.textContent="Scores saved. Total, grade, average and class position have been recalculated.";notify("Score sheet saved successfully.");await renderScoreSheet();
    };
  }
 }

 document.getElementById("open-lessons").onclick=()=>document.getElementById("school-lessons").scrollIntoView({behavior:"smooth",block:"start"});
 const classSelect=document.getElementById("lesson-class"),subjectSelect=document.getElementById("lesson-subject");
 async function refresh(){
  const [cr,sr,lr]=await Promise.all([
   db.from("classes").select("id,name,level,is_active").eq("school_id",id).eq("is_active",true).order("name"),
   db.from("subjects").select("id,name,code").eq("school_id",id).order("name"),
   db.from("lessons").select("id,title,body,resource_url,published,created_at,classes(name),subjects(name)").eq("school_id",id).order("created_at",{ascending:false})
  ]);
  if(cr.error||sr.error||lr.error){notify((cr.error||sr.error||lr.error).message);return;}
  classSelect.innerHTML='<option value="">All classes / not assigned</option>'+cr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
  subjectSelect.innerHTML='<option value="">Choose a subject (optional)</option>'+sr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
  document.getElementById("class-list").innerHTML=cr.data.length?cr.data.map(x=>'<div class="data-row"><span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.level)+' level</small></span></div>').join(""):'<p class="empty-state">No classes yet. Add your first class above.</p>';
  document.getElementById("subject-list").innerHTML=sr.data.length?sr.data.map(x=>'<div class="data-row"><span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.code||"No code")+'</small></span></div>').join(""):'<p class="empty-state">No subjects yet. Add your first subject above.</p>';
  document.getElementById("lesson-list").innerHTML=lr.data.length?lr.data.map(x=>'<article class="lesson-row"><div><b>'+escapeHtml(x.title)+'</b><p>'+escapeHtml(x.classes?.name||"All classes")+' · '+escapeHtml(x.subjects?.name||"General")+'</p><small>'+escapeHtml((x.body||"").slice(0,170))+'</small>'+(x.resource_url?'<small class="lesson-file-note">📎 Attached lesson material</small>':'')+'</div><span class="status-tag">'+(x.published?"Published":"Draft")+'</span></article>').join(""):'<p class="empty-state">No lessons yet. Create your first lesson or class note.</p>';
 }
 const classForm=document.getElementById("class-form"),subjectForm=document.getElementById("subject-form"),lessonForm=document.getElementById("lesson-form");
 const curriculumPanel=document.createElement("section");curriculumPanel.className="curriculum-admin-panel";curriculumPanel.id="curriculum-admin-panel";
 curriculumPanel.innerHTML='<div class="tool-heading"><div><span class="eyebrow">BENUE STATE SCHOOLS · NERDC CURRICULUM</span><h2>Approved subject catalogue</h2><p>Choose the subjects your school offers. The secondary lists follow the official NERDC approved offerings used by schools in Benue State and can be assigned to JSS or SSS classes.</p><p><a href="https://nerdc.org.ng/Doc/NERDC-approved-subjects-notice.pdf" target="_blank" rel="noopener">View official NERDC approved subject notice ↗</a></p></div></div><div class="curriculum-controls"><label>Curriculum level<select id="curriculum-level"><option value="jss_1_3">Junior Secondary (JSS 1–3)</option><option value="sss_1_3">Senior Secondary (SSS 1–3)</option><option value="primary_1_3">Primary 1–3</option><option value="primary_4_6">Primary 4–6</option></select></label><button type="button" class="btn btn-outline" id="load-curriculum-subjects">Load approved subjects</button></div><div id="curriculum-subject-list" class="curriculum-subject-list"><p class="empty-state">Choose a level and load the approved subject list.</p></div><button type="button" class="btn btn-primary" id="add-curriculum-subjects">Add selected subjects to my school</button><p id="curriculum-feedback" class="records-feedback" role="status"></p><div class="class-subject-assignment"><h3>Assign subjects to classes</h3><p>For SSS classes, select an arm first: A — Science, B — Arts, C — Commercial. Each arm has its own separate subjects. JSS and primary assignments remain class-wide.</p><label>Select registered class<select id="subject-assignment-class"><option value="">Loading classes…</option></select></label><label id="subject-assignment-arm-wrap" hidden>Select SSS arm / department<select id="subject-assignment-arm"><option value="">Choose an arm</option></select></label><div id="class-subject-list" class="curriculum-subject-list"><p class="empty-state">Select a class to manage its subjects.</p></div><button type="button" class="btn btn-primary" id="save-class-subjects">Save class subject assignments</button><p id="class-subject-feedback" class="records-feedback" role="status"></p></div>';
 const lessonColumn=document.querySelector(".lesson-column");if(lessonColumn)lessonColumn.parentNode.insertBefore(curriculumPanel,lessonColumn);
 const academicTabs=document.createElement("nav");academicTabs.className="academic-admin-tabs";academicTabs.setAttribute("aria-label","School administration sections");
 academicTabs.innerHTML='<button type="button" class="academic-tab active" data-tab="classes">🏫 Registered Classes</button><button type="button" class="academic-tab" data-tab="subjects">📚 Registered Subjects</button><button type="button" class="academic-tab" data-tab="lessons">📝 Lessons & Notes</button><button type="button" class="academic-tab" data-tab="administration">⚙️ Administration</button>';
 const academicPanels=document.createElement("div");academicPanels.className="academic-admin-panels";
 const classTab=document.createElement("section");classTab.className="academic-tab-panel active";classTab.dataset.panel="classes";
 const subjectTab=document.createElement("section");subjectTab.className="academic-tab-panel";subjectTab.dataset.panel="subjects";
 const lessonsTab=document.createElement("section");lessonsTab.className="academic-tab-panel";lessonsTab.dataset.panel="lessons";
 const adminTab=document.createElement("section");adminTab.className="academic-tab-panel";adminTab.dataset.panel="administration";
 const classList=document.getElementById("class-list"),subjectList=document.getElementById("subject-list"),lessonList=document.getElementById("lesson-list");
 const classListBox=document.createElement("div");classListBox.className="tool-list";classListBox.innerHTML="<h3>All registered classes</h3>";classListBox.append(classList);
 const subjectListBox=document.createElement("div");subjectListBox.className="tool-list";subjectListBox.innerHTML="<h3>All registered subjects</h3>";subjectListBox.append(subjectList);
 classTab.append(classForm,classListBox);
 subjectTab.append(subjectForm,curriculumPanel,subjectListBox);
 lessonsTab.append(lessonForm,lessonList);
 const adminTabControls=document.getElementById("admin-controls"),adminTabExams=document.getElementById("exam-centre");
 if(adminTabControls)adminTab.append(adminTabControls);if(adminTabExams)adminTab.append(adminTabExams);
 academicPanels.append(classTab,subjectTab,lessonsTab,adminTab);
 const schoolTools=document.getElementById("school-lessons");
 const oldToolHeading=schoolTools.querySelector(".tool-heading");
 if(oldToolHeading)oldToolHeading.insertAdjacentElement("afterend",academicTabs);
 academicTabs.insertAdjacentElement("afterend",academicPanels);
 const oldSetup=schoolTools.querySelector(":scope > .tool-columns");if(oldSetup)oldSetup.hidden=true;
 const oldLessonColumn=schoolTools.querySelector(":scope > .lesson-column");if(oldLessonColumn)oldLessonColumn.hidden=true;
 academicTabs.querySelectorAll(".academic-tab").forEach(tab=>tab.addEventListener("click",()=>{
  academicTabs.querySelectorAll(".academic-tab").forEach(x=>x.classList.toggle("active",x===tab));
  academicPanels.querySelectorAll(".academic-tab-panel").forEach(x=>x.classList.toggle("active",x.dataset.panel===tab.dataset.tab));
 }));

 if(!canManage){curriculumPanel.hidden=true;classForm.hidden=true;subjectForm.hidden=true;if(portalRole==="student")lessonForm.hidden=true;notify("Class and subject setup is managed by school administrators. Teachers can prepare lessons.");}
 classForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(classForm));const {data:created,error}=await db.from("classes").insert({school_id:id,name:d.name,level:d.level}).select("id").single();if(error)notify(error.message);else{const arms=await db.from("class_arms").insert(["A","B","C"].map(arm=>({school_id:id,class_id:created.id,arm})));if(arms.error){notify("Class created, but its arms could not be created: "+arms.error.message);}else notify("Class and Arms A, B and C created successfully.");classForm.reset();await refresh();}});
 subjectForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(subjectForm));const {error}=await db.from("subjects").insert({school_id:id,name:d.name,code:d.code||null});if(error)notify(error.message);else{subjectForm.reset();notify("Subject saved successfully.");await refresh();}});
 if(canManage){
  const levelSelect=document.getElementById("curriculum-level"),catalogList=document.getElementById("curriculum-subject-list"),classPicker=document.getElementById("subject-assignment-class"),classSubjectList=document.getElementById("class-subject-list");
  async function loadCatalog(){catalogList.innerHTML='<p class="empty-state">Loading approved subjects…</p>';const {data,error}=await db.from("curriculum_subject_catalog").select("id,name,subject_group,is_optional").eq("education_level",levelSelect.value).order("subject_group").order("name");if(error){catalogList.innerHTML='<p class="records-error">Could not load curriculum subjects: '+escapeHtml(error.message)+'</p>';return;}catalogList.innerHTML=(data||[]).length?'<div class="curriculum-check-grid">'+data.map(s=>'<label class="curriculum-check"><input type="checkbox" value="'+s.id+'" data-name="'+escapeHtml(s.name)+'" data-group="'+escapeHtml(s.subject_group)+'"><span><b>'+escapeHtml(s.name)+'</b><small>'+escapeHtml(s.subject_group)+(s.is_optional?' · Optional':'')+'</small></span></label>').join("")+'</div>':'<p class="empty-state">No subjects listed for this level.</p>';}
  let sssCatalogGroups=[];
  let assignmentArms=[];
  const isSssClass=()=>/^sss\s*\d/i.test(classPicker.selectedOptions[0]?.textContent||"");
  const armDepartment=arm=>({A:"Science",B:"Arts",C:"Commercial"})[arm]||"";
  function subjectFitsArm(subject,arm){
    const group=(sssCatalogGroups.find(x=>x.name.toLowerCase()===subject.name.toLowerCase())?.subject_group||"").toLowerCase();
    if(group==="core")return true;
    if(arm==="A")return group==="science";
    if(arm==="B")return ["humanities","religion","languages","arts"].includes(group);
    if(arm==="C")return group==="business";
    return false;
  }
  async function loadSssGroups(){
    const {data,error}=await db.from("curriculum_subject_catalog").select("name,subject_group").eq("education_level","sss_1_3");
    if(error){classSubjectList.innerHTML='<p class="records-error">Could not load SSS department subjects: '+escapeHtml(error.message)+'</p>';return false;}
    sssCatalogGroups=data||[];return true;
  }
  async function loadAssignmentClasses(){
    const expectedLevel=levelSelect.value.startsWith("jss_")||levelSelect.value.startsWith("sss_")?"secondary":"primary";
    const {data,error}=await db.from("classes").select("id,name,level").eq("school_id",id).eq("level",expectedLevel).order("name");
    if(error){classPicker.innerHTML='<option value="">Could not load classes</option>';return;}
    classPicker.innerHTML='<option value="">Choose a '+expectedLevel+' class</option>'+(data||[]).map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
    classSubjectList.innerHTML='<p class="empty-state">Select a class to manage its subjects.</p>';
    const armPicker=document.getElementById("subject-assignment-arm");if(armPicker)armPicker.innerHTML='<option value="">Choose an arm</option>';
  }
  async function loadClassSubjectOptions(){
    const classId=classPicker.value;
    const armWrap=document.getElementById("subject-assignment-arm-wrap");
    const armPicker=document.getElementById("subject-assignment-arm");
    const feedback=document.getElementById("class-subject-feedback");
    feedback.textContent="";
    if(!classId){if(armWrap)armWrap.hidden=true;classSubjectList.innerHTML='<p class="empty-state">Select a class to manage its subjects.</p>';return;}
    if(isSssClass()){
      if(armWrap)armWrap.hidden=false;
      if(!armPicker.dataset.loaded){
        const {data,error}=await db.from("class_arms").select("id,arm").eq("school_id",id).eq("class_id",classId).order("arm");
        if(error){classSubjectList.innerHTML='<p class="records-error">Could not load SSS arms: '+escapeHtml(error.message)+'</p>';return;}
        assignmentArms=data||[];armPicker.innerHTML='<option value="">Choose an arm / department</option>'+assignmentArms.map(x=>'<option value="'+x.id+'">Arm '+x.arm+' — '+armDepartment(x.arm)+'</option>').join("");armPicker.dataset.loaded="yes";
      }
      classSubjectList.innerHTML='<p class="empty-state">Choose Arm A (Science), Arm B (Arts), or Arm C (Commercial) before selecting subjects.</p>';
      await loadSssGroups();
      return;
    }
    if(armWrap)armWrap.hidden=true;
    await renderClassSubjectOptions(classId,null);
  }
  async function renderClassSubjectOptions(classId,armId){
    classSubjectList.innerHTML='<p class="empty-state">Loading school subjects…</p>';
    const [{data:subjects,error:sErr},{data:assigned,error:aErr}]=await Promise.all([
      db.from("subjects").select("id,name,code").eq("school_id",id).order("name"),
      armId?db.from("class_arm_subjects").select("subject_id").eq("school_id",id).eq("class_id",classId).eq("arm_id",armId):db.from("class_subjects").select("subject_id").eq("school_id",id).eq("class_id",classId)
    ]);
    if(sErr||aErr){classSubjectList.innerHTML='<p class="records-error">Could not load subject assignments: '+escapeHtml((sErr||aErr).message)+'</p>';return;}
    let available=subjects||[];
    if(armId){const arm=assignmentArms.find(x=>x.id===armId)?.arm;available=available.filter(s=>subjectFitsArm(s,arm));}
    const selected=new Set((assigned||[]).map(x=>x.subject_id));
    classSubjectList.innerHTML=available.length?'<div class="curriculum-check-grid">'+available.map(s=>'<label class="curriculum-check"><input type="checkbox" value="'+s.id+'" '+(selected.has(s.id)?'checked':'')+'><span><b>'+escapeHtml(s.name)+'</b><small>'+escapeHtml(s.code||"School subject")+'</small></span></label>').join("")+'</div>':'<p class="empty-state">No matching subjects have been added to your school yet. Add the relevant subjects from the approved catalogue above first.</p>';
  }
  document.getElementById("load-curriculum-subjects").onclick=loadCatalog;
  levelSelect.onchange=async()=>{await loadCatalog();await loadAssignmentClasses();};
  classPicker.onchange=()=>{armAssignmentPicker.dataset.loaded="";assignmentArms=[];loadClassSubjectOptions();};
  const armAssignmentPicker=document.getElementById("subject-assignment-arm");
  armAssignmentPicker.onchange=()=>{const classId=classPicker.value,armId=armAssignmentPicker.value;if(classId&&armId)renderClassSubjectOptions(classId,armId);else classSubjectList.innerHTML='<p class="empty-state">Choose an arm / department to view its subjects.</p>';};
  loadCatalog();loadAssignmentClasses();
  document.getElementById("add-curriculum-subjects").onclick=async()=>{const feedback=document.getElementById("curriculum-feedback"),selected=[...catalogList.querySelectorAll('input[type="checkbox"]:checked')];if(!selected.length){feedback.textContent="Select at least one subject first.";return;}const {data:existing,error}=await db.from("subjects").select("name").eq("school_id",id);if(error){feedback.textContent="Could not check existing subjects: "+error.message;return;}const names=new Set((existing||[]).map(x=>x.name.toLowerCase()));const additions=selected.filter(x=>!names.has(x.dataset.name.toLowerCase())).map(x=>({school_id:id,name:x.dataset.name,code:null}));if(!additions.length){feedback.textContent="All selected subjects are already in your school subject list.";return;}const {error:insertError}=await db.from("subjects").insert(additions);if(insertError){feedback.textContent="Could not add subjects: "+insertError.message;return;}feedback.textContent=additions.length+" subject(s) added to your school. You can now assign them to the appropriate classes and SSS departments.";await loadClassSubjectOptions();};
  document.getElementById("save-class-subjects").onclick=async()=>{
    const classId=classPicker.value,armId=armAssignmentPicker.value,feedback=document.getElementById("class-subject-feedback");
    if(!classId){feedback.textContent="Select a class first.";return;}
    const sss=isSssClass();if(sss&&!armId){feedback.textContent="Choose Arm A, B or C before saving SSS subjects.";return;}
    const selected=[...classSubjectList.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
    if(sss){
      const {error:deleteError}=await db.from("class_arm_subjects").delete().eq("school_id",id).eq("class_id",classId).eq("arm_id",armId);
      if(deleteError){feedback.textContent="Could not update this arm's subjects: "+deleteError.message;return;}
      if(selected.length){const {error:insertError}=await db.from("class_arm_subjects").insert(selected.map(subject_id=>({school_id:id,class_id:classId,arm_id:armId,subject_id})));if(insertError){feedback.textContent="Could not save this arm's subjects: "+insertError.message;return;}}
      const arm=assignmentArms.find(x=>x.id===armId)?.arm;feedback.textContent="Arm "+arm+" ("+armDepartment(arm)+"): "+selected.length+" subject(s) assigned. Other SSS arms remain unchanged.";
    }else{
      const {error:deleteError}=await db.from("class_subjects").delete().eq("school_id",id).eq("class_id",classId);
      if(deleteError){feedback.textContent="Could not update class subjects: "+deleteError.message;return;}
      if(selected.length){const {error:insertError}=await db.from("class_subjects").insert(selected.map(subject_id=>({school_id:id,class_id:classId,subject_id})));if(insertError){feedback.textContent="Could not save assignments: "+insertError.message;return;}}
      feedback.textContent=selected.length+" subject(s) assigned to this class and its three arms.";
    }
  };
 }
 const aiLessonButton=document.getElementById("lesson-ai-generate");
  aiLessonButton.addEventListener("click",async()=>{
   const title=lessonForm.elements.title.value.trim(),className=classSelect.selectedOptions[0]?.textContent||"unspecified class",subject=subjectSelect.selectedOptions[0]?.textContent||"General",instructions=lessonForm.elements.ai_instructions.value.trim();
   if(!title&&!instructions){notify("Enter a lesson topic or AI instructions first.");return;}
   aiLessonButton.disabled=true;aiLessonButton.textContent="✦ Preparing lesson…";
   try{const prompt="Create a complete, classroom-ready lesson for EduSphere. Topic/title: "+(title||instructions)+". Class: "+className+". Subject: "+subject+". Additional teacher instructions: "+instructions+". Include lesson objectives, prior knowledge, teaching materials, introduction, detailed age-appropriate lesson content, teacher and learner activities, examples, assessment questions with answers, and homework. Use clear headings. Do not invent syllabus alignment.";const result=await db.functions.invoke("ai-learning-assistant",{body:{messages:[{role:"user",content:prompt}]}});if(result.error)throw new Error(result.error.message||"AI lesson generation failed.");const answer=result.data?.answer;if(!answer)throw new Error("AI returned no lesson. Try again.");const first=answer.split("\\n")[0].replace(/^#+\s*/,"").replace(/^Lesson title:\s*/i,"").trim();if(!lessonForm.elements.title.value.trim()&&first)lessonForm.elements.title.value=first.slice(0,140);lessonForm.elements.body.value=answer;notify("AI lesson drafted. Review and edit it before saving.");}catch(err){notify(err.message||"Could not generate the lesson.");}finally{aiLessonButton.disabled=false;aiLessonButton.textContent="✦ Create directly with AI";}
  });
  lessonForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(lessonForm));const {data:{user}}=await db.auth.getUser();if(!user){notify("Please sign in again.");return;}let resourceUrl=d.resource_url||null;const file=lessonForm.elements.lesson_file.files[0];if(file){if(file.size>20*1024*1024){notify("The file is larger than 20 MB.");return;}const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const path=id+"/"+user.id+"/"+Date.now()+"-"+safeName;const uploaded=await db.storage.from("lesson-materials").upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});if(uploaded.error){notify("Upload failed: "+uploaded.error.message);return;}resourceUrl=path;}const {error}=await db.from("lessons").insert({school_id:id,title:d.title,body:d.body||null,class_id:d.class_id||null,subject_id:d.subject_id||null,teacher_id:user.id,resource_url:resourceUrl,published:lessonForm.elements.published.checked});if(error)notify(error.message);else{lessonForm.reset();notify("Lesson saved successfully.");await refresh();}});
 await refresh();
 const adminControls=document.getElementById("admin-controls");adminControls.hidden=!canManage;
 async function refreshAdminControls(){
  if(!canManage)return;
  const [classes,staff,students]=await Promise.all([
   db.from("classes").select("id,name,is_active").eq("school_id",id).order("name"),
   db.from("school_memberships").select("user_id,role,is_active,profiles(full_name)").eq("school_id",id).in("role",["teacher","class_teacher","form_master","sub_admin"]),
   db.from("student_records").select("id,user_id,full_name,admission_number,is_active,profiles(full_name),classes(name)").eq("school_id",id).order("admission_number")
  ]);
  if(classes.error||staff.error||students.error){notify((classes.error||staff.error||students.error).message);return;}
  document.getElementById("admin-class-list").innerHTML=(classes.data||[]).map(x=>'<div class="admin-control-row"><span><b>'+escapeHtml(x.name)+'</b><small>'+ (x.is_active?"Active":"Inactive")+'</small></span><button class="mini-toggle" data-kind="toggle_class" data-id="'+x.id+'" data-active="'+(!x.is_active)+'">'+(x.is_active?"Deactivate":"Activate")+'</button></div>').join("")||'<p class="empty-state">No classes created.</p>';
  document.getElementById("admin-staff-list").innerHTML=(staff.data||[]).map(x=>'<div class="admin-control-row"><span><b>'+escapeHtml(x.profiles?.full_name||"Staff account")+'</b><small>'+escapeHtml(x.role.replaceAll("_"," "))+' · '+(x.is_active?"Active":"Inactive")+'</small></span><button class="mini-toggle" data-kind="toggle_school_user" data-id="'+x.user_id+'" data-active="'+(!x.is_active)+'">'+(x.is_active?"Deactivate":"Activate")+'</button></div>').join("")||'<p class="empty-state">No staff accounts registered.</p>';
  document.getElementById("admin-student-list").innerHTML=(students.data||[]).map(x=>'<div class="admin-control-row"><span><b>'+escapeHtml(x.full_name||x.profiles?.full_name||"Student")+'</b><small>'+escapeHtml(x.admission_number)+' · '+escapeHtml(x.classes?.name||"Unassigned")+' · '+(x.is_active?"Active":"Inactive")+'</small></span><button class="mini-toggle" data-kind="toggle_student" data-id="'+x.id+'" data-active="'+(!x.is_active)+'">'+(x.is_active?"Deactivate":"Activate")+'</button></div>').join("")||'<p class="empty-state">No student accounts registered.</p>';
  adminControls.querySelectorAll(".mini-toggle").forEach(btn=>btn.onclick=async()=>{const r=await db.functions.invoke("platform-console",{body:{action:btn.dataset.kind,school_id:id,record_id:btn.dataset.id,is_active:btn.dataset.active==="true"}});if(r.error)notify(r.error.message);else{notify(r.data.message);await refreshAdminControls();}});
 }
 await refreshAdminControls();
 if(canManage){
  const accountPanel=document.createElement("article");accountPanel.className="admin-control-panel edu-account-creation";accountPanel.innerHTML="<h3>➕ Register new staff and student accounts</h3><p>Accounts are activated immediately. Give each person their login email and password privately.</p><form id='edu-create-staff' class='edu-create-form'><h4>Register a new staff member</h4><label>Full name<input name='full_name' required autocomplete='name'></label><label>Email / username<input name='email' type='email' required autocomplete='off'></label><label>Temporary password<input name='password' type='password' minlength='8' required autocomplete='new-password'></label><label>Phone (optional)<input name='phone' type='tel'></label><fieldset class='edu-role-checks'><legend>Staff responsibilities <small>Select one or more</small></legend><label><input type='checkbox' name='roles' value='teacher'> Subject Teacher</label><label><input type='checkbox' name='roles' value='class_teacher'> Class Teacher</label><label><input type='checkbox' name='roles' value='form_master'> Form Teacher / Form Mistress</label><label><input type='checkbox' name='roles' value='sub_admin'> Sub-admin</label></fieldset><label class='edu-staff-class-wrap' hidden>Supervised class<select name='class_id'><option value=''>Choose class</option></select></label><label class='edu-staff-arm-wrap' hidden>Form teacher's arm<select name='arm_id'><option value=''>Choose one arm</option></select><small>A form teacher can supervise only one arm, not the entire class.</small></label><button class='btn btn-primary'>Create staff account</button><p id='edu-staff-feedback' class='records-feedback'></p></form><form id='edu-create-student' class='edu-create-form'><h4>Student login</h4><label>Admitted student<select name='student_record_id' required><option value=''>Choose an admitted student</option></select></label><label>Student email<input name='email' type='email' required autocomplete='off'></label><label>Login password<input name='password' type='password' minlength='8' required autocomplete='new-password'></label><label>Phone (optional)<input name='phone' type='tel'></label><button class='btn btn-primary'>Create student login</button><p id='edu-student-feedback' class='records-feedback'></p></form>";
  document.getElementById("admin-controls").querySelector(".admin-control-grid").appendChild(accountPanel);
  const [staffClasses,unlinkedStudents,staffArmsForAdmin]=await Promise.all([db.from("classes").select("id,name").eq("school_id",id).eq("is_active",true).order("name"),db.from("student_records").select("id,full_name,admission_number,classes(name)").eq("school_id",id).eq("is_active",true).is("user_id",null).order("admission_number"),db.from("class_arms").select("id,class_id,arm").eq("school_id",id).order("arm")]);
  const staffForm=document.getElementById("edu-create-staff"),studentForm=document.getElementById("edu-create-student"),staffClass=staffForm.elements.class_id,staffArm=staffForm.elements.arm_id,staffRoleInputs=[...staffForm.querySelectorAll("input[name='roles']")];
  staffClass.innerHTML="<option value=''>Choose class</option>"+(staffClasses.data||[]).map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("");
  studentForm.elements.student_record_id.innerHTML="<option value=''>Choose an admitted student</option>"+(unlinkedStudents.data||[]).map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.full_name||"Student")+" · "+escapeHtml(x.admission_number)+" · "+escapeHtml(x.classes?.name||"Unassigned")+"</option>").join("");
  const syncStaffClass=()=>{const roles=staffRoleInputs.filter(x=>x.checked).map(x=>x.value),needsClass=roles.some(x=>["class_teacher","form_master","sub_admin"].includes(x)),needsArm=roles.includes("form_master"),previous=staffArm.value;staffClass.required=needsClass;staffForm.querySelector(".edu-staff-class-wrap").hidden=!needsClass;staffForm.querySelector(".edu-staff-arm-wrap").hidden=!needsArm;staffArm.required=needsArm;staffArm.innerHTML="<option value=''>Choose one arm</option>"+(staffArmsForAdmin.data||[]).filter(x=>x.class_id===staffClass.value).map(x=>"<option value='"+x.id+"'>Arm "+escapeHtml(x.arm)+"</option>").join("");if(needsArm&&[...staffArm.options].some(x=>x.value===previous))staffArm.value=previous;if(!needsArm)staffArm.value="";};staffRoleInputs.forEach(x=>x.onchange=syncStaffClass);staffClass.onchange=syncStaffClass;syncStaffClass();
  staffForm.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(staffForm)),roles=staffRoleInputs.filter(x=>x.checked).map(x=>x.value);const feedback=document.getElementById("edu-staff-feedback"),button=staffForm.querySelector("button[type='submit'],button:not([type])");if(!roles.length){feedback.textContent="Select at least one staff responsibility.";return;}if(roles.includes("form_master")&&!data.arm_id){feedback.textContent="Choose one arm for the form teacher.";return;}button.disabled=true;button.textContent="Creating account…";const result=await db.functions.invoke("platform-console",{body:{action:"create_school_user",school_id:id,roles,full_name:data.full_name,email:data.email,password:data.password,phone:data.phone,class_id:data.class_id||null,arm_id:data.arm_id||null}});button.disabled=false;button.textContent="Create staff account";feedback.textContent=result.error?(result.error.message||"Could not create account."):(result.data?.message||"Staff account created.")+" Initial password remains visible below; share it privately.";if(!result.error){const savedPassword=data.password;staffForm.reset();staffForm.elements.password.value=savedPassword;staffForm.elements.password.type="text";syncStaffClass();await refreshAdminControls();}};
  studentForm.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(studentForm));const feedback=document.getElementById("edu-student-feedback"),button=studentForm.querySelector("button");button.disabled=true;button.textContent="Creating login…";const result=await db.functions.invoke("platform-console",{body:{action:"create_school_user",school_id:id,role:"student",student_record_id:data.student_record_id,email:data.email,password:data.password,phone:data.phone}});button.disabled=false;button.textContent="Create student login";feedback.textContent=result.error?(result.error.message||"Could not create student login."):(result.data?.message||"Student login created.")+" Initial password remains visible below; share it privately.";if(!result.error){const savedPassword=data.password;studentForm.reset();studentForm.elements.password.value=savedPassword;studentForm.elements.password.type="text";const left=await db.from("student_records").select("id,full_name,admission_number,classes(name)").eq("school_id",id).eq("is_active",true).is("user_id",null).order("admission_number");studentForm.elements.student_record_id.innerHTML="<option value=''>Choose an admitted student</option>"+(left.data||[]).map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.full_name||"Student")+" · "+escapeHtml(x.admission_number)+" · "+escapeHtml(x.classes?.name||"Unassigned")+"</option>").join("");await refreshAdminControls();}};
 }
 if(canManage){
  const panel=document.createElement("section");panel.className="edu-assignment-panel";panel.id="staff-assignments";
  panel.innerHTML="<div class='tool-heading'><div><span class='eyebrow'>STAFF RESPONSIBILITIES</span><h2>Assign staff responsibilities</h2><p>Subject teachers can enter marks only for subjects assigned to them. Form teachers can review records for their assigned class.</p></div></div><div class='edu-assignment-grid'><form id='assign-form-teacher' class='tool-form'><h3>📋 Form teacher</h3><label>Class<select name='class_id' required></select></label><label>Assigned arm<select name='arm_id' required><option value=''>Choose one arm</option></select></label><small>Each form teacher supervises one arm only.</small><label>Staff member<select name='teacher_user_id' required></select></label><button class='btn btn-primary'>Assign form teacher</button><p id='assign-form-feedback' class='exam-hint'></p></form><form id='assign-subject-teacher' class='tool-form'><h3>📘 Subject teacher</h3><label>Class<select name='class_id' required></select></label><label>Arm<select name='arm_id'><option value=''>All arms / class-wide</option></select></label><label>Subject<select name='subject_id' required></select></label><label>Staff member<select name='teacher_user_id' required></select></label><button class='btn btn-primary'>Assign subject teacher</button><p id='assign-subject-feedback' class='exam-hint'></p></form></div>";
  document.querySelector(".workspace").insertBefore(panel,document.getElementById("exam-centre"));
  const [ac,as,at,aa]=await Promise.all([db.from("classes").select("id,name").eq("school_id",id).order("name"),db.from("school_memberships").select("user_id,profiles(full_name)").eq("school_id",id).eq("is_active",true).in("role",["teacher","class_teacher","form_master"]),db.from("subjects").select("id,name").eq("school_id",id).order("name"),db.from("class_arms").select("id,class_id,arm").eq("school_id",id)]);
  const c="<option value=''>Choose class</option>"+(ac.data||[]).map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("");
  const t="<option value=''>Choose staff member</option>"+(as.data||[]).map(x=>"<option value='"+x.user_id+"'>"+escapeHtml(x.profiles?.full_name||"Staff")+"</option>").join("");
  const sub="<option value=''>Choose subject</option>"+(at.data||[]).map(x=>"<option value='"+x.id+"'>"+escapeHtml(x.name)+"</option>").join("");
  const ff=document.getElementById("assign-form-teacher"),sf=document.getElementById("assign-subject-teacher");ff.elements.class_id.innerHTML=c;ff.elements.teacher_user_id.innerHTML=t;sf.elements.class_id.innerHTML=c;sf.elements.teacher_user_id.innerHTML=t;sf.elements.subject_id.innerHTML=sub;
  sf.elements.class_id.onchange=()=>{sf.elements.arm_id.innerHTML="<option value=''>All arms / class-wide</option>"+(aa.data||[]).filter(x=>x.class_id===sf.elements.class_id.value).map(x=>"<option value='"+x.id+"'>Arm "+x.arm+"</option>").join("");};
  ff.elements.class_id.onchange=()=>{ff.elements.arm_id.innerHTML="<option value=''>Choose one arm</option>"+(aa.data||[]).filter(x=>x.class_id===ff.elements.class_id.value).map(x=>"<option value='"+x.id+"'>Arm "+x.arm+"</option>").join("");};
  ff.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(ff)),u=(await db.auth.getUser()).data.user,feedback=document.getElementById("assign-form-feedback");const clearTeacher=await db.from("class_form_teachers").delete().eq("school_id",id).eq("class_id",d.class_id).eq("teacher_user_id",d.teacher_user_id).not("arm_id","is",null);if(clearTeacher.error){feedback.textContent=clearTeacher.error.message;return;}const clearArm=await db.from("class_form_teachers").delete().eq("school_id",id).eq("arm_id",d.arm_id);if(clearArm.error){feedback.textContent=clearArm.error.message;return;}const r=await db.from("class_form_teachers").insert({school_id:id,class_id:d.class_id,arm_id:d.arm_id,teacher_user_id:d.teacher_user_id,assigned_by:u.id});feedback.textContent=r.error?r.error.message:"Form teacher assigned to the selected arm successfully.";};
  sf.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(sf)),u=(await db.auth.getUser()).data.user;const r=await db.from("teacher_subject_assignments").insert({school_id:id,class_id:d.class_id,arm_id:d.arm_id||null,subject_id:d.subject_id,teacher_user_id:d.teacher_user_id,assigned_by:u.id});document.getElementById("assign-subject-feedback").textContent=r.error?r.error.message:"Subject teacher assigned successfully.";};
 }

 

}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
let eduDemoStep=0;
const eduDemoSlides=[
 {tag:"WELCOME",title:"Your school at a glance",desc:"A sample dashboard brings the important school information together in one place.",stats:[["428","Learners"],["32","Teachers"],["18","Classes"],["94%","Attendance"]],items:[["🏫","School overview","See enrolment, staff and daily activity"],["📅","Today's timetable","Lessons and school activities at a glance"]]},
 {tag:"SCHOOL ADMINISTRATION",title:"Organise classes and subjects",desc:"School administrators can create classes, assign class teachers and arrange subjects for each level.",stats:[["JSS 1","Class"],["12","Subjects"],["Mrs James","Class teacher"],["2026/27","Session"]],items:[["📚","Classes & arms","Create Nursery, Primary, JSS and SSS classes"],["🧮","Subjects","Assign subjects and teachers to each class"]]},
 {tag:"TEACHING WORKSPACE",title:"Prepare and share lessons",desc:"Teachers prepare lesson notes, add learning resources and share assignments with their classes.",stats:[["Basic Science","Subject"],["Week 3","Lesson"],["4","Resources"],["Published","Status"]],items:[["📝","Lesson notes","Write lesson objectives, content and activities"],["📎","Learning resources","Attach reading materials and assignments"]]},
 {tag:"EXAMINATIONS",title:"Set exams and run CBT",desc:"Teachers create question banks and examinations. Students can take computer-based tests in their learning space.",stats:[["20","Questions"],["30 mins","Duration"],["Multiple choice","Format"],["Auto-mark","Objective"]],items:[["✍️","Question bank","Prepare objective and theory questions"],["💻","Student CBT","A sample exam screen with timer and answer choices"]]},
 {tag:"RESULTS & REPORTS",title:"Mark, review and publish results",desc:"Objective answers can be marked automatically. Teachers can grade theory answers and publish results when ready.",stats:[["78%","Sample score"],["A","Sample grade"],["1st term","Term"],["Draft","Publish status"]],items:[["📊","Performance analysis","Review class and subject performance"],["📄","Report cards","Prepare learner reports for parents"]]},
 {tag:"PARENTS & LEARNERS",title:"Keep families connected",desc:"Learners access notes, assignments, examinations and published results. Parents can follow school updates and progress.",stats:[["4","New updates"],["3","Assignments"],["2","Results"],["Connected","Family view"]],items:[["🎒","Student portal","A learner's view of learning activities"],["👨‍👩‍👧","Parent updates","Follow attendance, announcements and progress"]]}
];
function showDemoStep(){
 const slide=eduDemoSlides[eduDemoStep],last=eduDemoStep===eduDemoSlides.length-1;
 modal.hidden=false;
 content.innerHTML=`<div class="demo-tour"><div class="demo-tour-top"><span>EDUSPHERE PRODUCT TOUR</span><span>${eduDemoStep+1} / ${eduDemoSlides.length}</span></div><div class="demo-progress">${eduDemoSlides.map((_,i)=>`<i class="${i<=eduDemoStep?"active":""}"></i>`).join("")}</div><span class="demo-tour-tag">${slide.tag}</span><h2 id="modal-title">${slide.title}</h2><p class="sub">${slide.desc}</p><div class="demo-screen"><div class="demo-screen-head"><b>🔷 EduSphere</b><span>DEMO PREVIEW · SAMPLE DATA</span></div><div class="demo-stat-grid">${slide.stats.map(x=>`<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join("")}</div><div class="demo-screen-items">${slide.items.map(x=>`<div><strong>${x[0]} ${x[1]}</strong><small>${x[2]}</small></div>`).join("")}</div></div><p class="demo-disclaimer">This is a guided demonstration using fictional sample information. It does not sign you in, create records, submit exams or change any school data.</p><div class="demo-tour-actions">${eduDemoStep?'<button class="btn btn-outline" data-action="demo-back">← Back</button>':'<button class="btn btn-outline" data-action="close">Exit tour</button>'}<button class="btn btn-primary" data-action="${last?"demo-finish":"demo-next"}">${last?"Finish tour":"Next →"}</button></div></div>`;
}
function showDemo(){eduDemoStep=0;showDemoStep();}

let aiTutorMessages=[];
async function showAITutor(){
 modal.hidden=false;
 const {data:{session}}=await db.auth.getSession();
 if(!session){
  content.innerHTML='<h2 id="modal-title">Your AI learning assistant</h2><p class="sub">Sign in with your school account to use the AI tutor. Your chat is separate from school records and exams.</p><button class="btn btn-primary" data-action="login">Sign in to ask AI →</button>';
  return;
 }
 aiTutorMessages=[];
 content.innerHTML='<div class="ai-tutor"><div class="ai-tutor-heading"><span class="ai-tutor-mark">✦</span><div><h2 id="modal-title">AI Learning Assistant</h2><p class="sub">Ask anything. Learn step by step.</p></div></div><div class="ai-tutor-chips"><button type="button" data-prompt="Explain photosynthesis in simple terms.">🌱 Science</button><button type="button" data-prompt="Help me solve this mathematics problem step by step.">➗ Mathematics</button><button type="button" data-prompt="Explain the causes of the Nigerian civil war for a secondary school student.">📘 History</button></div><div class="ai-chat-log" id="ai-chat-log"><div class="ai-message ai-answer"><b>EduSphere AI Tutor</b><p>Hello! I can help with school subjects, homework explanations, writing, languages, science and general questions. What would you like to learn today?</p></div></div><form id="ai-chat-form" class="ai-chat-form"><textarea name="question" rows="2" maxlength="4000" required placeholder="Type your question here…"></textarea><button class="btn btn-primary" type="submit">Send ↑</button></form><p class="ai-tutor-footnote">AI can make mistakes. Check important answers with your teacher or trusted learning materials.</p></div>';
 const log=document.getElementById("ai-chat-log"),form=document.getElementById("ai-chat-form"),field=form.elements.question;
 content.querySelectorAll("[data-prompt]").forEach(b=>b.onclick=()=>{field.value=b.dataset.prompt;field.focus()});
 const addMessage=(role,text)=>{const item=document.createElement("div");item.className="ai-message "+(role==="user"?"ai-question":"ai-answer");const label=document.createElement("b");label.textContent=role==="user"?"You":"EduSphere AI Tutor";const p=document.createElement("p");p.textContent=text;item.append(label,p);log.append(item);log.scrollTop=log.scrollHeight;};
 form.onsubmit=async e=>{
  e.preventDefault();const question=field.value.trim();if(!question)return;
  const submit=form.querySelector("button");field.value="";field.disabled=true;submit.disabled=true;submit.textContent="Thinking…";
  aiTutorMessages.push({role:"user",content:question});addMessage("user",question);
  const pending=document.createElement("div");pending.className="ai-message ai-answer ai-thinking";pending.textContent="EduSphere AI is preparing an answer…";log.append(pending);log.scrollTop=log.scrollHeight;
  try{
   const {data:{session:active}}=await db.auth.getSession();if(!active)throw new Error("Your session has expired. Please sign in again.");
   const result=await db.functions.invoke("ai-learning-assistant",{body:{messages:aiTutorMessages.slice(-12)}});
   if(result.error)throw new Error(result.error.message||"The AI tutor could not respond.");
   const answer=result.data?.answer;if(!answer)throw new Error("The AI tutor returned an empty answer. Please try again.");
   pending.remove();aiTutorMessages.push({role:"assistant",content:answer});addMessage("assistant",answer);
  }catch(err){pending.remove();addMessage("assistant",err.message||"Sorry, I could not answer just now. Please try again.");}
  finally{field.disabled=false;submit.disabled=false;submit.textContent="Send ↑";field.focus();}
 };
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;e.preventDefault();if(b.dataset.action==="register"||b.dataset.action==="login"||b.dataset.action==="developer")showForm(b.dataset.action);if(b.dataset.action==="demo")showDemo();if(b.dataset.action==="ai-learning")showAITutor();if(b.dataset.action==="demo-next"){eduDemoStep=Math.min(eduDemoStep+1,eduDemoSlides.length-1);showDemoStep()}if(b.dataset.action==="demo-back"){eduDemoStep=Math.max(eduDemoStep-1,0);showDemoStep()}if(b.dataset.action==="demo-finish")closeModal();if(b.dataset.action==="close")closeModal()});
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.querySelector(".menu-toggle")?.addEventListener("click",()=>{const nav=document.querySelector(".topbar nav");nav.style.display=nav.style.display==="flex"?"":"flex";nav.style.cssText=nav.style.display==="flex"?"display:flex;position:absolute;top:68px;left:0;right:0;padding:20px;background:white;flex-direction:column;box-shadow:0 12px 20px #142d4e18":""});
async function handleInvitationPasswordSetup(){
 const hash=new URLSearchParams(location.hash.replace(/^#/,""));
 const isInvite=hash.get("type")==="invite"||new URLSearchParams(location.search).get("invite")==="1";
 if(!isInvite)return false;
 modal.hidden=false;
 const {data:{session},error}=await db.auth.getSession();
 if(error||!session){
  content.innerHTML='<h2>Invitation link unavailable</h2><p class="sub">This invitation may have expired or already been used. Ask the person who invited you to send a new invitation.</p><button class="btn btn-primary" type="button" id="invite-back">Return to EduSphere</button>';
  document.getElementById("invite-back").onclick=()=>{history.replaceState({},document.title,location.pathname);modal.hidden=true;};
  return true;
 }
 content.innerHTML='<h2>Create your EduSphere password</h2><p class="sub">Your invitation has been accepted. Create a password to secure your account, then confirm it below.</p><form id="invite-password-form"><label class="field"><span>New password</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label><label class="field"><span>Confirm password</span><input name="confirm" type="password" minlength="8" autocomplete="new-password" required placeholder="Enter the same password again"></label><button class="btn btn-primary" type="submit">Save password and continue →</button></form><p class="exam-hint">Use at least 8 characters. Keep your password private.</p>';
 const form=document.getElementById("invite-password-form");
 form.onsubmit=async e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button");
  if(d.password!==d.confirm){notify("The passwords do not match.");return;}
  if(d.password.length<8){notify("Your password must be at least 8 characters.");return;}
  btn.disabled=true;btn.textContent="Saving password…";
  try{
   const {error:updateError}=await db.auth.updateUser({password:d.password});
   if(updateError)throw updateError;
   history.replaceState({},document.title,location.pathname);
   notify("Password created successfully. Welcome to EduSphere.");
   await loadWorkspace();
  }catch(err){notify(err.message||"Could not save your password.");btn.disabled=false;btn.textContent="Save password and continue →";}
 };
 return true;
}
(async()=>{if(await handleInvitationPasswordSetup())return;const {data:{session}}=await db.auth.getSession();if(session){try{await provisionSchool();await loadWorkspace()}catch(e){notify(e.message)}}})();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));


// EduSphere install experience (Android/desktop install prompt; iPhone instructions).
let deferredInstallPrompt=null;
const installButton=document.getElementById("install-app");
function isInstalled(){return window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true}
function refreshInstallButton(){if(!installButton)return;installButton.hidden=isInstalled();installButton.textContent=deferredInstallPrompt?"＋ Install app":"＋ Add to home screen"}
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstallPrompt=event;refreshInstallButton()});
window.addEventListener("appinstalled",()=>{deferredInstallPrompt=null;refreshInstallButton();notify("EduSphere has been installed on your device.")});
installButton?.addEventListener("click",async()=>{
 if(isInstalled()){notify("EduSphere is already installed.");return}
 if(deferredInstallPrompt){deferredInstallPrompt.prompt();const choice=await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;refreshInstallButton();if(choice?.outcome==="accepted")notify("EduSphere installation started.");return}
 notify("To install: open your browser menu (⋮), then choose Install app or Add to Home screen.");
});
refreshInstallButton();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",async()=>{try{const registration=await navigator.serviceWorker.register("./service-worker.js");registration.update()}catch(error){console.warn("EduSphere offline support could not start",error)}});

async function renderExamCentre(schoolId,role){
 const root=document.getElementById("exam-centre-content");if(!root)return;
 if(!["school_owner","school_admin","teacher","class_teacher","form_master"].includes(role)){await renderStudentCBT(schoolId);return;}
 root.innerHTML=`${["school_owner","school_admin"].includes(role)?'<div class="exam-workspace-toolbar"><button type="button" class="btn btn-outline" id="exam-registered-students">👩‍🎓 Registered students</button></div>':""}<div class="exam-tabs"><span>01 Question bank</span><span>02 Set examination</span><span>03 Compile results</span></div>
 <div class="exam-grid"><form class="exam-card" id="question-entry"><h3>＋ Enter questions</h3>
 <label>Question bank name<input name="bank" required placeholder="JSS 1 Mathematics – First Term"></label>
 <label>Subject<select name="subject" id="exam-subject" required></select></label>
 <label>Question type<select name="type"><option value="single_choice">Multiple choice – one answer</option><option value="multiple_choice">Multiple choice – several answers</option><option value="short_answer">Short answer</option><option value="essay">Essay / theory</option></select></label>
 <label>Question text<textarea name="question" rows="3" required placeholder="Type the full question"></textarea></label>
 <label>Options – one per line<textarea name="options" rows="3" placeholder="A. First option&#10;B. Second option&#10;C. Third option"></textarea></label>
 <label>Correct answer / marking guide<textarea name="answer" rows="2" placeholder="Answer or theory marking guide"></textarea></label>
 <label>Marks<input name="marks" type="number" min="0.5" step="0.5" value="1" required></label>
 <button class="btn btn-primary" type="submit">Save question securely</button></form>
 <form class="exam-card" id="exam-create"><h3>＋ Create examination</h3>
 <label>Examination title<input name="title" required placeholder="First Term Mathematics Examination"></label>
 <label>Class<select name="class_id" id="exam-class" required></select></label>
 <label>Subject<select name="subject_id" id="exam-subject-create" required></select></label>
 <label>Question bank<select name="bank_id" id="exam-bank" required></select></label>
 <label>Date and start time<input name="starts_at" type="datetime-local" required></label>
 <label>Duration (minutes)<input name="duration" type="number" min="1" max="300" value="60" required></label>
 <label>Instructions<textarea name="instructions" rows="2" placeholder="Candidate instructions"></textarea></label>
 <button class="btn btn-primary" type="submit">Create examination</button></form></div>

 const registeredStudentsButton=document.getElementById("exam-registered-students");if(registeredStudentsButton)registeredStudentsButton.onclick=renderRegisteredStudents;
 async function renderRegisteredStudents(){
  root.innerHTML="<button type='button' class='btn btn-outline' id='exam-students-back'>← Back to examination tools</button><div class='exam-student-register-heading'><span class='eyebrow'>SCHOOL REGISTER</span><h3>Registered students</h3><p>Students are arranged by class from Basic 7 through SSS 3, with Arms A, B and C in order.</p></div><div id='exam-registered-student-list'><p class='empty-state'>Loading registered students…</p></div>";
  root.querySelector("#exam-students-back").onclick=()=>renderExamCentre(schoolId,role);
  const [classesResult,armsResult,studentsResult]=await Promise.all([
   db.from("classes").select("id,name,is_active").eq("school_id",schoolId).eq("is_active",true),
   db.from("class_arms").select("id,class_id,arm").eq("school_id",schoolId),
   db.from("student_records").select("id,full_name,admission_number,gender,admission_type,class_id,arm_id").eq("school_id",schoolId).eq("is_active",true).order("full_name")
  ]);
  const error=classesResult.error||armsResult.error||studentsResult.error,box=root.querySelector("#exam-registered-student-list");
  if(error){box.innerHTML="<p class='records-error'>Could not load registered students: "+escapeHtml(error.message)+"</p>";return;}
  const classRank=name=>{
   const n=String(name||"").toLowerCase().replace(/[-_]/g," ").replace(/\s+/g," ").trim();
   const m=n.match(/^(basic|jss|sss)\s*(\d+)$/);if(!m)return 999;
   const group={basic:0,jss:1,sss:2}[m[1]],level=Number(m[2]);
   if((group===0&&level>=7&&level<=9)||(group>0&&level>=1&&level<=3))return group*3+(group===0?level-7:level-1);
   return 999;
  };
  const classes=(classesResult.data||[]).filter(c=>classRank(c.name)!==999).sort((a,b)=>classRank(a.name)-classRank(b.name)||a.name.localeCompare(b.name));
  const arms=armsResult.data||[],students=studentsResult.data||[];
  if(!classes.length){box.innerHTML="<p class='empty-state'>No active classes from Basic 7 to SSS 3 were found. Check that these classes have been registered and activated under Academic Setup.</p>";return;}
  box.innerHTML=classes.map(klass=>{
   const classArms=arms.filter(a=>a.class_id===klass.id),pupils=students.filter(x=>x.class_id===klass.id);
   return "<section class='exam-student-class'><div class='exam-student-class-head'><h4>"+escapeHtml(klass.name)+"</h4><span>"+pupils.length+" students</span></div><div class='exam-student-arm-grid'>"+["A","B","C"].map(letter=>{
    const arm=classArms.find(a=>String(a.arm).toUpperCase()===letter);
    const list=arm?pupils.filter(p=>p.arm_id===arm.id).sort((a,b)=>(a.full_name||"").localeCompare(b.full_name||"")):[];
    return "<article class='exam-student-arm'><div class='exam-student-arm-head'><b>Arm "+letter+"</b><span>"+list.length+" students</span></div>"+(!arm?"<p class='empty-state'>Arm "+letter+" has not been created.</p>":list.length?"<ol class='exam-student-list'>"+list.map(p=>"<li><span><b>"+escapeHtml(p.full_name||"Name not entered")+"</b><small>"+escapeHtml(p.admission_number||"No admission number")+(p.admission_type==="temporary"?" · Temporary admission":"")+"</small></span></li>").join("")+"</ol>":"<p class='empty-state'>No active students registered in this arm.</p>")+"</article>";
   }).join("")+"</div></section>";
  }).join("");
 }
 <div class="exam-card exam-results" id="school-account-card"><h3>＋ Register students and staff</h3><p>Invite a student, class teacher or form master/mistress by email. Students are linked to their class and admission number.</p><form id="school-account-form" class="school-account-form"><label>Full name<input name="full_name" required></label><label>Email address<input name="email" type="email" required></label><label>Phone number<input name="phone"></label><label>Account type<select name="role" id="school-account-role"><option value="student">Student</option><option value="teacher">Teacher</option><option value="class_teacher">Class Teacher</option><option value="form_master">Form Master / Mistress</option></select></label><div id="student-account-fields"><label>Class<select name="class_id" id="account-class"></select></label><label>Admission number<input name="admission_number" placeholder="e.g. EDU/2026/001"></label></div><button class="btn btn-primary" type="submit">Send account invitation</button><p id="school-account-message" class="exam-hint"></p></form></div>
 <div class="exam-card exam-results"><div class="exam-results-head"><div><h3>Examination register & result compilation</h3><p>Track submissions, enter marks and review class performance.</p></div><button class="btn btn-outline" id="refresh-exams" type="button">↻ Refresh</button></div><div id="exam-register"><p class="empty-state">Loading examinations…</p></div></div><div class="exam-card exam-results"><h3>School grading scale</h3><p>Set the percentage bands and remarks used on student result sheets.</p><form id="grade-scale-form" class="grade-scale-form"><input name="grade" placeholder="Grade (e.g. A)" required><input name="minimum" type="number" min="0" max="100" step="0.5" placeholder="Minimum %" required><input name="maximum" type="number" min="0" max="100" step="0.5" placeholder="Maximum %" required><input name="remark" placeholder="Remark (e.g. Excellent)" required><button class="btn btn-primary" type="submit">Add grade band</button></form><div id="grade-scale-list"></div></div>`;
 const [sr,cr]=await Promise.all([db.from("subjects").select("id,name").eq("school_id",schoolId).order("name"),db.from("classes").select("id,name").eq("school_id",schoolId).order("name")]);
 if(sr.error||cr.error){notify((sr.error||cr.error).message);return;}
 const subOpts='<option value="">Choose subject</option>'+sr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
 document.getElementById("exam-subject").innerHTML=subOpts;document.getElementById("exam-subject-create").innerHTML=subOpts;
 document.getElementById("exam-class").innerHTML='<option value="">Choose class</option>'+cr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
 async function banks(){const r=await db.from("question_banks").select("id,title").eq("school_id",schoolId).order("created_at",{ascending:false});if(r.error){notify(r.error.message);return [];}document.getElementById("exam-bank").innerHTML='<option value="">Choose question bank</option>'+r.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.title)+'</option>').join("");return r.data;}
 await banks();
 const accountCard=document.getElementById("school-account-card");
 accountCard.hidden=true;
 if(!["school_owner","school_admin"].includes(role))accountCard.hidden=true;
 else{
  document.getElementById("account-class").innerHTML='<option value="">Choose class</option>'+cr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
  const roleSelect=document.getElementById("school-account-role"),studentFields=document.getElementById("student-account-fields");
  roleSelect.onchange=()=>{studentFields.hidden=roleSelect.value!=="student";};
  const accountFullName=document.querySelector('#school-account-form [name="full_name"]');if(accountFullName){accountFullName.style.textTransform="uppercase";accountFullName.addEventListener("input",()=>{const pos=accountFullName.selectionStart;accountFullName.value=accountFullName.value.toUpperCase();accountFullName.setSelectionRange(pos,pos);});}
  document.getElementById("school-account-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button"),msg=document.getElementById("school-account-message");btn.disabled=true;btn.textContent="Sending invitation…";msg.textContent="";
   const result=await db.functions.invoke("manage-school-user",{body:{school_id:schoolId,full_name:d.full_name,email:d.email,phone:d.phone||null,role:d.role,class_id:d.role==="student"?d.class_id:null,admission_number:d.role==="student"?d.admission_number:null}});
   btn.disabled=false;btn.textContent="Send account invitation";
   if(result.error){msg.textContent=result.error.message;notify(result.error.message);}else{msg.textContent=result.data.message||"Invitation sent.";notify("Account invitation sent to "+d.email+".");form.reset();studentFields.hidden=false;}
  };
 }
 document.getElementById("question-entry").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button");if(d.type!=="essay"&&!d.answer.trim()){notify("Enter the correct answer for an objective question.");return;}btn.disabled=true;try{
  let b=await db.from("question_banks").select("id").eq("school_id",schoolId).eq("title",d.bank.trim()).maybeSingle();if(b.error)throw b.error;
  if(!b.data){b=await db.from("question_banks").insert({school_id:schoolId,title:d.bank.trim(),subject_id:d.subject,created_by:(await db.auth.getUser()).data.user?.id}).select("id").single();if(b.error)throw b.error;}
  const q=await db.from("questions").insert({school_id:schoolId,bank_id:b.data.id,question_text:d.question.trim(),question_type:d.type,options:d.options.split("\n").map(x=>x.trim()).filter(Boolean),marks:Number(d.marks)}).select("id").single();if(q.error)throw q.error;
  if(d.answer.trim()){const k=await db.from("question_answer_keys").insert({question_id:q.data.id,school_id:schoolId,answer_key:{answer:d.answer.trim()}});if(k.error)throw k.error;}
  form.reset();form.elements.marks.value="1";await banks();notify("Question saved. Answer key is stored separately.");
 }catch(err){notify(err.message||"Question could not be saved.");}finally{btn.disabled=false;}};
 document.getElementById("exam-create").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button");btn.disabled=true;try{
  const start=new Date(d.starts_at);if(Number.isNaN(start.getTime()))throw new Error("Choose a valid date and time.");
  const user=(await db.auth.getUser()).data.user;
  const x=await db.from("exams").insert({school_id:schoolId,class_id:d.class_id,subject_id:d.subject_id,title:d.title.trim(),instructions:d.instructions||null,starts_at:start.toISOString(),duration_minutes:Number(d.duration),status:"scheduled",created_by:user?.id}).select("id").single();if(x.error)throw x.error;
  const qs=await db.from("questions").select("id").eq("school_id",schoolId).eq("bank_id",d.bank_id).order("created_at");if(qs.error)throw qs.error;if(!qs.data.length)throw new Error("Add questions to this bank first.");
  const links=await db.from("exam_questions").insert(qs.data.map((q,i)=>({exam_id:x.data.id,question_id:q.id,position:i+1})));if(links.error)throw links.error;
  form.reset();form.elements.duration.value="60";await refreshRegister();notify("Exam created with "+qs.data.length+" questions.");
 }catch(err){notify(err.message||"Exam could not be created.");}finally{btn.disabled=false;}};
 async function refreshRegister(){
  const box=document.getElementById("exam-register");box.innerHTML='<p class="empty-state">Refreshing…</p>';
  const r=await db.from("exams").select("id,title,status,starts_at,duration_minutes,classes(name),subjects(name)").eq("school_id",schoolId).order("starts_at",{ascending:false});if(r.error){box.innerHTML='<p class="empty-state">'+escapeHtml(r.error.message)+'</p>';return;}if(!r.data.length){box.innerHTML='<p class="empty-state">No exams yet. Add questions and create your first exam.</p>';return;}
  const all=await Promise.all(r.data.map(x=>db.from("exam_attempts").select("id,student_id,submitted_at,total_score,max_score,objective_score,answers,profiles(full_name)").eq("exam_id",x.id).order("submitted_at",{ascending:false})));
  const essaySets=await Promise.all(r.data.map(x=>db.from("exam_questions").select("question_id,position,questions(id,question_text,marks,question_type)").eq("exam_id",x.id).order("position")));
  const markSets=await Promise.all(all.map(v=>Promise.all((v.data||[]).map(y=>db.from("exam_attempt_marks").select("question_id,marks_awarded,feedback").eq("attempt_id",y.id)))));
  const grading=await db.from("school_grading_scales").select("grade,minimum_percentage,maximum_percentage,remark").eq("school_id",schoolId).order("minimum_percentage",{ascending:false});
  box.innerHTML=r.data.map((x,i)=>{const a=all[i].data||[],done=a.filter(y=>y.submitted_at),sc=done.filter(y=>y.total_score!==null),avg=sc.length?(sc.reduce((v,y)=>v+Number(y.total_score),0)/sc.length).toFixed(1):"—",next=x.status==="draft"?"scheduled":x.status==="scheduled"?"live":x.status==="live"?"published":null;
   const attempts=done.map((y,j)=>{const marks=markSets[i][j].data||[],essays=(essaySets[i].data||[]).filter(z=>z.questions?.question_type==="essay");const pct=y.max_score?Number(y.total_score||0)/Number(y.max_score)*100:0,band=(grading.data||[]).find(g=>pct>=Number(g.minimum_percentage)&&pct<=Number(g.maximum_percentage));return '<div class="attempt-review"><div class="attempt-review-head"><b>'+escapeHtml(y.profiles?.full_name||"Student")+'</b><span>'+(y.total_score??0)+' / '+(y.max_score||0)+' marks</span></div><div class="attempt-review-sub">Objective: '+(y.objective_score??0)+' · '+pct.toFixed(1)+'%'+(band?' · Grade '+escapeHtml(band.grade)+' ('+escapeHtml(band.remark)+')':'')+'</div>'+(essays.length?essays.map(q=>{const mark=marks.find(m=>m.question_id===q.question_id),answer=y.answers?.[q.question_id]||"";return '<form class="theory-mark-form" data-attempt="'+y.id+'" data-question="'+q.question_id+'"><div class="theory-question"><b>'+escapeHtml(q.questions?.question_text||"Theory question")+'</b><small>Student answer: '+escapeHtml(answer||"No answer")+'</small></div><label>Mark (maximum '+q.questions.marks+')<input type="number" name="marks" min="0" max="'+q.questions.marks+'" step="0.5" value="'+(mark?.marks_awarded??"")+'" required></label><label>Feedback<input name="feedback" value="'+escapeHtml(mark?.feedback||"")+'" placeholder="Optional feedback"></label><button class="btn btn-outline" type="submit">Save theory mark</button></form>';}).join(""):'')+'</div>';}).join("");
   return '<article class="exam-register-row"><div class="exam-register-title"><div><b>'+escapeHtml(x.title)+'</b><small>'+escapeHtml(x.classes?.name||"Class")+' · '+escapeHtml(x.subjects?.name||"Subject")+' · '+new Date(x.starts_at).toLocaleString()+' · '+x.duration_minutes+' mins</small></div><span class="status-tag">'+escapeHtml(x.status)+'</span></div><div class="exam-stats"><span><b>'+a.length+'</b> attempts</span><span><b>'+done.length+'</b> submitted</span><span><b>'+sc.length+'</b> scored</span><span><b>'+avg+'</b> average</span></div>'+(next?'<button class="text-button exam-status" data-id="'+x.id+'" data-status="'+next+'">'+(next==="published"?"Publish results":"Move to "+next)+' →</button>':'')+'<button type="button" class="text-button export-results" data-exam="'+x.id+'">Download result sheet (CSV) ↓</button><div class="attempt-list">'+(attempts||'<p class="empty-state">No submitted attempts recorded yet.</p>')+'</div></article>';
  }).join("");
  box.querySelectorAll(".export-results").forEach(b=>b.onclick=()=>{const idx=r.data.findIndex(x=>x.id===b.dataset.exam),rows=(all[idx].data||[]).filter(y=>y.submitted_at),csv=[["Student","Exam","Objective score","Total score","Maximum score","Percentage","Submitted at"],...rows.map(y=>[y.profiles?.full_name||"",r.data[idx].title,y.objective_score??"",y.total_score??"",y.max_score??"",y.max_score?((Number(y.total_score||0)/Number(y.max_score))*100).toFixed(1):"",y.submitted_at])].map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="EduSphere-"+r.data[idx].title.replace(/[^a-z0-9]+/gi,"-")+"-results.csv";a.click();URL.revokeObjectURL(url);});
  box.querySelectorAll(".exam-status").forEach(b=>b.onclick=async()=>{const u=await db.from("exams").update({status:b.dataset.status}).eq("id",b.dataset.id);if(u.error)notify(u.error.message);else{notify("Exam status updated.");await refreshRegister();}});
  box.querySelectorAll(".theory-mark-form").forEach(form=>form.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form)),btn=form.querySelector("button");btn.disabled=true;const result=await db.rpc("grade_exam_question",{p_attempt_id:form.dataset.attempt,p_question_id:form.dataset.question,p_marks:Number(d.marks),p_feedback:d.feedback||null});btn.disabled=false;if(result.error)notify(result.error.message);else{notify("Theory mark saved and total recalculated.");await refreshRegister();}});
 }
 document.getElementById("refresh-exams").onclick=refreshRegister;
 const scaleForm=document.getElementById("grade-scale-form");scaleForm.hidden=!["school_owner","school_admin"].includes(role);
 async function loadGradeScales(){const r=await db.from("school_grading_scales").select("id,grade,minimum_percentage,maximum_percentage,remark").eq("school_id",schoolId).order("minimum_percentage",{ascending:false});const box=document.getElementById("grade-scale-list");if(r.error){box.innerHTML='<p class="empty-state">'+escapeHtml(r.error.message)+'</p>';return;}box.innerHTML=r.data.length?r.data.map(g=>'<div class="grade-scale-row"><b>'+escapeHtml(g.grade)+'</b><span>'+g.minimum_percentage+'% – '+g.maximum_percentage+'%</span><small>'+escapeHtml(g.remark)+'</small><button type="button" class="text-button grade-delete" data-id="'+g.id+'">Remove</button></div>').join(""):'<p class="empty-state">No custom grade bands yet. Percentages will be shown without a letter grade.</p>';box.querySelectorAll(".grade-delete").forEach(b=>b.onclick=async()=>{const d=await db.from("school_grading_scales").delete().eq("id",b.dataset.id);if(d.error)notify(d.error.message);else loadGradeScales();});}
 scaleForm.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(scaleForm));if(Number(d.minimum)>Number(d.maximum)){notify("Minimum percentage cannot exceed maximum.");return;}const r=await db.from("school_grading_scales").insert({school_id:schoolId,grade:d.grade.trim(),minimum_percentage:Number(d.minimum),maximum_percentage:Number(d.maximum),remark:d.remark.trim()});if(r.error)notify(r.error.message);else{scaleForm.reset();notify("Grade band added.");loadGradeScales();}};
 await Promise.all([refreshRegister(),loadGradeScales()]);
}

function optionAnswerValue(option){const match=String(option).match(/^([A-Za-z0-9]+)[.)]\s*/);return match?match[1]:String(option).trim();}
async function renderStudentCBT(schoolId){
 const root=document.getElementById("exam-centre-content");if(!root)return;
 const {data:{user}}=await db.auth.getUser();
 root.innerHTML='<div class="exam-card"><h3>🎓 Student CBT & examination desk</h3><p>Loading your examination timetable…</p></div>';
 const sr=await db.from("student_records").select("id,class_id,admission_number").eq("school_id",schoolId).eq("user_id",user.id).maybeSingle();
 if(sr.error||!sr.data){root.innerHTML='<div class="exam-empty"><b>Your student profile is not linked yet.</b><p>Ask your school administrator to connect your student account to your admission record and class before you can take examinations.</p></div>';return;}
 const examsQ=db.from("exams").select("id,title,instructions,status,starts_at,duration_minutes,subjects(name),classes(name)").eq("school_id",schoolId).order("starts_at",{ascending:true});
 const er=sr.data.class_id?await examsQ.eq("class_id",sr.data.class_id):await examsQ.is("class_id",null);
 const attempts=await db.from("exam_attempts").select("id,exam_id,submitted_at,objective_score,total_score,max_score,exams(title,starts_at)").eq("school_id",schoolId).eq("student_id",user.id).order("started_at",{ascending:false});
 if(er.error||attempts.error){root.innerHTML='<p class="empty-state">'+escapeHtml((er.error||attempts.error).message)+'</p>';return;}
 root.innerHTML='<div class="exam-student-top"><div><span class="eyebrow">STUDENT EXAMINATION DESK</span><h3>My examinations</h3><p>Admission number: '+escapeHtml(sr.data.admission_number)+'</p></div><span class="exam-chip">CBT portal</span></div><div id="student-exam-active"></div><div class="student-exam-list">'+(er.data.length?er.data.map(x=>{const done=(attempts.data||[]).find(y=>y.exam_id===x.id&&y.submitted_at);return '<article class="student-exam-card"><div><b>'+escapeHtml(x.title)+'</b><small>'+escapeHtml(x.subjects?.name||"Subject")+' · '+escapeHtml(x.classes?.name||"Class")+' · '+(x.starts_at?new Date(x.starts_at).toLocaleString():"Time to be announced")+' · '+x.duration_minutes+' minutes</small></div><span class="status-tag">'+escapeHtml(done?"submitted":x.status)+'</span>'+(done?'<p class="student-score">Your score: '+(done.total_score??0)+' / '+(done.max_score??0)+'</p>':x.status==="live"?'<button class="btn btn-primary take-exam" data-id="'+x.id+'">Start examination →</button>':'<p class="exam-hint">'+(x.status==="scheduled"?"This exam is not open yet.":"This examination is not available.")+'</p>')+'</article>';}).join(""):'<p class="empty-state">No examinations have been scheduled for your class yet.</p>')+'</div>';
 root.querySelectorAll(".take-exam").forEach(b=>b.onclick=()=>beginCBT(b.dataset.id));
 async function beginCBT(examId){
  const panel=document.getElementById("student-exam-active");panel.innerHTML='<div class="exam-card">Opening secure examination…</div>';
  const r=await db.rpc("start_student_exam",{p_exam_id:examId});if(r.error){panel.innerHTML='<div class="exam-empty">'+escapeHtml(r.error.message)+'</div>';return;}
  const exam=r.data,questions=exam.questions||[];let remaining=Math.max(0,Math.floor((new Date(exam.ends_at).getTime()-Date.now())/1000));let submitted=false;
  const renderQuestion=(q,i)=>{const saved=exam.answers?.[q.id];let control="";
   if(q.question_type==="single_choice")control=(q.options||[]).map((o,j)=>'<label class="cbt-option"><input type="radio" name="q_'+q.id+'" value="'+escapeHtml(optionAnswerValue(o))+'" '+(saved===optionAnswerValue(o)?'checked':'')+'><span>'+escapeHtml(o)+'</span></label>').join("");
   else if(q.question_type==="multiple_choice")control=(q.options||[]).map(o=>'<label class="cbt-option"><input type="checkbox" name="q_'+q.id+'" value="'+escapeHtml(optionAnswerValue(o))+'" '+((Array.isArray(saved)?saved:[]).includes(optionAnswerValue(o))?'checked':'')+'><span>'+escapeHtml(o)+'</span></label>').join("");
   else if(q.question_type==="essay")control='<textarea name="q_'+q.id+'" rows="5" placeholder="Write your answer here">'+escapeHtml(saved||"")+'</textarea>';
   else control='<input name="q_'+q.id+'" value="'+escapeHtml(saved||"")+'" placeholder="Type your answer">';
   return '<article class="cbt-question"><div class="cbt-q-meta"><b>Question '+(i+1)+'</b><span>'+q.marks+' marks</span></div><p>'+escapeHtml(q.question_text)+'</p><div class="cbt-controls">'+control+'</div></article>';
  };
  panel.innerHTML='<div class="cbt-shell"><div class="cbt-head"><div><span class="eyebrow">LIVE EXAMINATION</span><h3>'+escapeHtml(exam.title)+'</h3><p>'+escapeHtml(exam.instructions||"Read every question carefully before submitting.")+'</p></div><div class="cbt-timer" id="cbt-timer">--:--</div></div><div class="cbt-progress"><span>'+questions.length+' questions</span><span>Do not close this page before submission</span></div><form id="cbt-answer-form">'+questions.map(renderQuestion).join("")+'<button class="btn btn-primary cbt-submit" type="submit">Submit examination</button></form></div>';
  const form=document.getElementById("cbt-answer-form"),timer=document.getElementById("cbt-timer");
  const submit=async()=>{if(submitted)return;submitted=true;clearInterval(clock);const answers={};questions.forEach(q=>{const controls=[...form.querySelectorAll('[name="q_'+q.id+'"]')];if(q.question_type==="multiple_choice")answers[q.id]=controls.filter(c=>c.checked).map(c=>c.value).sort().join(", ");else if(q.question_type==="single_choice")answers[q.id]=controls.find(c=>c.checked)?.value||"";else answers[q.id]=controls[0]?.value||"";});form.querySelectorAll("input,textarea,button").forEach(c=>c.disabled=true);
   const result=await db.rpc("submit_student_exam",{p_attempt_id:exam.attempt_id,p_answers:answers});if(result.error){submitted=false;notify(result.error.message);form.querySelectorAll("input,textarea,button").forEach(c=>c.disabled=false);return;}
   panel.innerHTML='<div class="exam-empty"><b>Examination submitted successfully.</b><p>Your answers have been recorded. Objective questions are marked automatically. Theory answers will be reviewed by your teacher. Your score will appear after the school publishes results.</p></div>';notify("Your examination has been submitted.");await renderStudentCBT(schoolId);
  };
  form.onsubmit=e=>{e.preventDefault();if(confirm("Submit your examination now? You cannot change answers after submission."))submit();};
  const clock=setInterval(()=>{remaining--;timer.textContent=Math.floor(Math.max(0,remaining)/60).toString().padStart(2,"0")+":"+Math.max(0,remaining%60).toString().padStart(2,"0");if(remaining<=0){notify("Time is up. Your answers are being submitted.");submit();}},1000);
  timer.textContent=Math.floor(remaining/60).toString().padStart(2,"0")+":"+Math.max(0,remaining%60).toString().padStart(2,"0");
 }
}
