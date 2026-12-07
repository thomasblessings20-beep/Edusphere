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
async function showSchoolDashboard(id){
 const m=currentMemberships.find(x=>x.school_id===id);if(!m)return;
 const school=m.schools||{},main=document.querySelector("main"),canManage=["school_owner","school_admin"].includes(m.role);
 main.innerHTML='<section class="workspace"><div class="workspace-head"><div><span class="eyebrow">SCHOOL CONTROL CENTRE</span><h1>'+escapeHtml(school.name)+'</h1><p>Role: '+escapeHtml(m.role.replaceAll("_"," "))+' · Approval: '+escapeHtml(school.status)+'</p></div><button class="btn btn-outline" id="back-schools">My schools</button></div><div class="school-tools"><div class="tool-heading"><div><span class="eyebrow">ACADEMIC SETUP</span><h2>Build your classrooms</h2><p>Create the classes, subjects and learning materials your school uses.</p></div><span class="status-tag">'+escapeHtml(school.status)+'</span></div><div class="tool-columns"><form class="tool-form" id="class-form"><h3>＋ Add a class</h3><label>Class name<input name="name" required maxlength="60" placeholder="e.g. Primary 4"></label><label>Education level<select name="level" required><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="nursery">Nursery</option></select></label><button class="btn btn-primary" type="submit">Save class</button></form><form class="tool-form" id="subject-form"><h3>＋ Add a subject</h3><label>Subject name<input name="name" required maxlength="80" placeholder="e.g. Mathematics"></label><label>Subject code (optional)<input name="code" maxlength="20" placeholder="e.g. MTH"></label><button class="btn btn-primary" type="submit">Save subject</button></form></div><div class="tool-columns lesson-column"><form class="tool-form" id="lesson-form"><h3>＋ Create a lesson or note</h3><label>Lesson title<input name="title" required maxlength="140" placeholder="e.g. Fractions and decimals"></label><label>Class<select name="class_id" id="lesson-class"><option value="">All classes / not assigned</option></select></label><label>Subject<select name="subject_id" id="lesson-subject"><option value="">Choose a subject (optional)</option></select></label><label>Lesson notes<textarea name="body" rows="5" placeholder="Write the lesson explanation, learning objectives and examples…"></textarea></label><label>Resource link (optional)<input name="resource_url" type="url" placeholder="https://…"></label><label class="check-label"><input name="published" type="checkbox"> Publish this lesson to the school</label><button class="btn btn-primary" type="submit">Save lesson</button></form><div class="tool-list"><h3>School classes</h3><div id="class-list" class="data-list"><p>Loading classes…</p></div><h3>Subjects</h3><div id="subject-list" class="data-list"><p>Loading subjects…</p></div></div></div><div class="tool-list lesson-list"><h3>Lessons & notes</h3><div id="lesson-list" class="data-list"><p>Loading lessons…</p></div></div></div><div class="workspace-note">School status: <b>'+escapeHtml(school.status)+'</b>. New schools remain pending until the EduSphere platform team approves them.</div></section>';
 document.getElementById("back-schools").onclick=loadWorkspace;
 const classSelect=document.getElementById("lesson-class"),subjectSelect=document.getElementById("lesson-subject");
 async function refresh(){
  const [cr,sr,lr]=await Promise.all([
   db.from("classes").select("id,name,level").eq("school_id",id).order("name"),
   db.from("subjects").select("id,name,code").eq("school_id",id).order("name"),
   db.from("lessons").select("id,title,body,published,created_at,classes(name),subjects(name)").eq("school_id",id).order("created_at",{ascending:false})
  ]);
  if(cr.error||sr.error||lr.error){notify((cr.error||sr.error||lr.error).message);return;}
  classSelect.innerHTML='<option value="">All classes / not assigned</option>'+cr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
  subjectSelect.innerHTML='<option value="">Choose a subject (optional)</option>'+sr.data.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("");
  document.getElementById("class-list").innerHTML=cr.data.length?cr.data.map(x=>'<div class="data-row"><span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.level)+' level</small></span></div>').join(""):'<p class="empty-state">No classes yet. Add your first class above.</p>';
  document.getElementById("subject-list").innerHTML=sr.data.length?sr.data.map(x=>'<div class="data-row"><span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.code||"No code")+'</small></span></div>').join(""):'<p class="empty-state">No subjects yet. Add your first subject above.</p>';
  document.getElementById("lesson-list").innerHTML=lr.data.length?lr.data.map(x=>'<article class="lesson-row"><div><b>'+escapeHtml(x.title)+'</b><p>'+escapeHtml(x.classes?.name||"All classes")+' · '+escapeHtml(x.subjects?.name||"General")+'</p><small>'+escapeHtml((x.body||"").slice(0,170))+'</small></div><span class="status-tag">'+(x.published?"Published":"Draft")+'</span></article>').join(""):'<p class="empty-state">No lessons yet. Create your first lesson or class note.</p>';
 }
 const classForm=document.getElementById("class-form"),subjectForm=document.getElementById("subject-form"),lessonForm=document.getElementById("lesson-form");
 if(!canManage){classForm.hidden=true;subjectForm.hidden=true;lessonForm.hidden=true;notify("Your role can view school learning resources. An administrator manages setup.");}
 classForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(classForm));const {error}=await db.from("classes").insert({school_id:id,name:d.name,level:d.level});if(error)notify(error.message);else{classForm.reset();notify("Class saved successfully.");await refresh();}});
 subjectForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(subjectForm));const {error}=await db.from("subjects").insert({school_id:id,name:d.name,code:d.code||null});if(error)notify(error.message);else{subjectForm.reset();notify("Subject saved successfully.");await refresh();}});
 lessonForm.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(lessonForm));const {data:{user}}=await db.auth.getUser();const {error}=await db.from("lessons").insert({school_id:id,title:d.title,body:d.body||null,class_id:d.class_id||null,subject_id:d.subject_id||null,teacher_id:user?.id||null,resource_url:d.resource_url||null,published:lessonForm.elements.published.checked});if(error)notify(error.message);else{lessonForm.reset();notify("Lesson saved successfully.");await refresh();}});
 await refresh();
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;e.preventDefault();if(b.dataset.action==="register"||b.dataset.action==="login")showForm(b.dataset.action);if(b.dataset.action==="close")closeModal()});
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.querySelector(".menu-toggle")?.addEventListener("click",()=>{const nav=document.querySelector(".topbar nav");nav.style.display=nav.style.display==="flex"?"":"flex";nav.style.cssText=nav.style.display==="flex"?"display:flex;position:absolute;top:68px;left:0;right:0;padding:20px;background:white;flex-direction:column;box-shadow:0 12px 20px #142d4e18":""});
(async()=>{const {data:{session}}=await db.auth.getSession();if(session){try{await provisionSchool();await loadWorkspace()}catch(e){notify(e.message)}}})();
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
