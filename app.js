const SUPABASE_URL="https://ipvriimoeuphpuwtlpex.supabase.co";
const SUPABASE_KEY="sb_publishable_o6iCb-Qgo25FoiFMm8qEtg_88ldzIlj";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const modal=document.getElementById("modal"),content=document.getElementById("modal-content"),toast=document.getElementById("toast");
document.getElementById("year").textContent=new Date().getFullYear();
let currentMemberships=[];
function notify(message){toast.textContent=message;toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),3600)}
function closeModal(){modal.hidden=true}
function showForm(mode){
 modal.hidden=false;
 const register=mode==="register";
 content.innerHTML=register?`<h2 id="modal-title">Register your school</h2><p class="sub">Create your secure school owner account. Your school will be submitted for platform approval.</p><form id="school-form">
 <label class="field"><span>School name</span><input name="school" required maxlength="120" placeholder="e.g. Bright Future Academy"></label>
 <label class="field"><span>Your full name</span><input name="fullName" required maxlength="100" placeholder="School proprietor / administrator"></label>
 <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required placeholder="you@school.com"></label>
 <label class="field"><span>Phone number</span><input name="phone" autocomplete="tel" required placeholder="+234..."></label>
 <label class="field"><span>Education level</span><select name="level"><option value="primary_secondary">Primary and secondary</option><option value="primary">Primary only</option><option value="secondary">Secondary only</option></select></label>
 <label class="field"><span>Create password</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label>
 <button class="btn btn-primary" type="submit">Create school account →</button></form>
 <p class="switch-text">Already registered? <button class="text-button" data-action="login">Sign in</button></p>`:
 `<h2 id="modal-title">Welcome back</h2><p class="sub">Sign in to your EduSphere workspace.</p><form id="login-form">
 <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required placeholder="Your registered email"></label>
 <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required placeholder="Your password"></label>
 <button class="btn btn-primary" type="submit">Sign in securely →</button></form>
 <p class="switch-text">New school? <button class="text-button" data-action="register">Register your school</button></p>`;
 content.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>showForm(b.dataset.action)));
 const form=content.querySelector("form");
 form.addEventListener("submit",async e=>{
  e.preventDefault();const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent=register?"Creating secure account…":"Signing in…";
  try{
   const data=Object.fromEntries(new FormData(form));
   if(register){
    const {data:auth,error}=await db.auth.signUp({email:data.email,password:data.password,options:{data:{full_name:data.fullName,school_name:data.school,phone:data.phone,education_level:data.level}}});
    if(error)throw error;
    if(auth.session){await provisionSchool();await loadWorkspace();}
    else{content.innerHTML='<h2>Check your email</h2><p class="sub">EduSphere has created your account request. Open the confirmation link sent to your email, then return here and sign in to finish setting up your school.</p><button class="btn btn-primary" data-action="login">Continue to sign in</button>';content.querySelector('[data-action="login"]').onclick=()=>showForm("login");}
   }else{
    const {data:auth,error}=await db.auth.signInWithPassword({email:data.email,password:data.password});if(error)throw error;
    await provisionSchool();await loadWorkspace();
   }
  }catch(err){notify(err.message||"Something went wrong. Please try again.");button.disabled=false;button.textContent=register?"Create school account →":"Sign in securely →";}
 });
}
async function provisionSchool(){
 const {data:{session}}=await db.auth.getSession();if(!session)return;
 const meta=session.user.user_metadata||{};if(!meta.school_name||!meta.full_name)return;
 const {error}=await db.functions.invoke("provision-school");if(error)throw new Error(error.message||"Could not finish school setup.");
}
async function loadWorkspace(){
 const {data:{user}}=await db.auth.getUser();if(!user)return;
 const {data:members,error}=await db.from("school_memberships").select("role,school_id,schools(id,name,status)").eq("user_id",user.id);
 if(error)throw error;currentMemberships=members||[];
 closeModal();
 if(!currentMemberships.length){content.innerHTML='<h2>Account awaiting access</h2><p class="sub">Your account is signed in, but it is not yet connected to a school. Ask your school administrator for an invitation.</p>';modal.hidden=false;return;}
 const name=user.user_metadata?.full_name||user.email;
 document.querySelector("main").innerHTML=`<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">YOUR EDUSPHERE WORKSPACE</span><h1>Welcome, ${escapeHtml(name)}</h1><p>Choose a school workspace to continue.</p></div><button class="btn btn-outline" id="signout">Sign out</button></div><div class="workspace-grid">${currentMemberships.map(m=>`<article class="workspace-card"><span class="workspace-icon">🏫</span><h3>${escapeHtml(m.schools?.name||"School")}</h3><p>${escapeHtml(m.role.replaceAll("_"," "))}</p><span class="status-tag">${escapeHtml(m.schools?.status||"active")}</span><button class="btn btn-primary open-school" data-school="${m.school_id}">Open school →</button></article>`).join("")}</div><div class="workspace-note"><b>Next:</b> School dashboards, student records, lessons, notes, assignments and examinations are being activated in stages.</div></section>`;
 document.getElementById("signout").onclick=async()=>{await db.auth.signOut();location.reload()};
 document.querySelectorAll(".open-school").forEach(b=>b.onclick=()=>showSchoolDashboard(b.dataset.school));
}
function showSchoolDashboard(id){
 const m=currentMemberships.find(x=>x.school_id===id);if(!m)return;
 const school=m.schools||{};document.querySelector("main").innerHTML=`<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">SCHOOL CONTROL CENTRE</span><h1>${escapeHtml(school.name)}</h1><p>Role: ${escapeHtml(m.role.replaceAll("_"," "))} · Approval: ${escapeHtml(school.status)}</p></div><button class="btn btn-outline" id="back-schools">My schools</button></div><div class="workspace-grid"><article class="workspace-card"><span class="workspace-icon">🎒</span><h3>Students & classes</h3><p>Manage enrolment, classes and student profiles.</p><span class="status-tag">Database ready</span></article><article class="workspace-card"><span class="workspace-icon">📚</span><h3>Lessons & notes</h3><p>Prepare lessons, share learning notes and resources.</p><span class="status-tag">Database ready</span></article><article class="workspace-card"><span class="workspace-icon">📝</span><h3>Assignments</h3><p>Set homework and review student submissions.</p><span class="status-tag">Database ready</span></article><article class="workspace-card"><span class="workspace-icon">⏱️</span><h3>CBT examinations</h3><p>Build question banks, schedule exams and review results.</p><span class="status-tag">Database ready</span></article><article class="workspace-card"><span class="workspace-icon">📊</span><h3>Attendance & reports</h3><p>Track attendance and academic progress.</p><span class="status-tag">Database ready</span></article><article class="workspace-card"><span class="workspace-icon">📢</span><h3>Announcements</h3><p>Share important updates with your school community.</p><span class="status-tag">Database ready</span></article></div><div class="workspace-note">Your school is currently <b>${escapeHtml(school.status)}</b>. Platform approval is required before it can be activated for full school operations.</div></section>`;
 document.getElementById("back-schools").onclick=loadWorkspace;
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;e.preventDefault();if(b.dataset.action==="register"||b.dataset.action==="login")showForm(b.dataset.action);if(b.dataset.action==="close")closeModal()});
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.querySelector(".menu-toggle")?.addEventListener("click",()=>{const nav=document.querySelector(".topbar nav");nav.style.display=nav.style.display==="flex"?"":"flex";nav.style.cssText=nav.style.display==="flex"?"display:flex;position:absolute;top:68px;left:0;right:0;padding:20px;background:white;flex-direction:column;box-shadow:0 12px 20px #142d4e18":""});
(async()=>{const {data:{session}}=await db.auth.getSession();if(session){try{await provisionSchool();await loadWorkspace()}catch(e){notify(e.message)}}})();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
