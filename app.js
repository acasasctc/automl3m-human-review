/* Buildless GitHub Pages application. No third-party analytics or credentials. */
'use strict';
let study,human,code='',records={},shas={},active=null,dirty=false,saveInFlight=false;
const $=s=>document.querySelector(s),escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=s=>{$('#message').textContent=s;};
const api=()=>String(window.REVIEW_CONFIG?.apiUrl||'').replace(/\/$/,'');
const key=()=>`automl3m:${study.bundleHash}:${human}`;
const readLocal=()=>{try{return JSON.parse(localStorage.getItem(key())||'{}');}catch{return {};}};
const store=()=>{try{localStorage.setItem(key(),JSON.stringify({records,shas,active}));return true;}catch{say('No se pudo guardar localmente. Descarga un respaldo JSON antes de salir.');return false;}};
function markdown(s){
  // Escape first. Only a small, fixed formatting subset; no raw HTML or links.
  return escapeHtml(s).split(/\r?\n/).map(line=>{
    const heading=/^(#{1,3})\s+(.+)$/.exec(line);if(heading)return `<h${heading[1].length}>${heading[2]}</h${heading[1].length}>`;
    if(line.startsWith('```'))return '<hr>';
    return `<div>${line.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>')||'&nbsp;'}</div>`;
  }).join('');
}
function options(items,value){return '<option value="">Selecciona</option>'+items.map(([v,t])=>`<option value="${v}" ${String(value)===String(v)?'selected':''}>${t}</option>`).join('');}
function fresh(id){return {schemaVersion:1,studyHash:study.bundleHash,participant:human,reportId:id,status:'draft',profile:{independent:true,independenceSource:'coordinator_selection',expertise:''},factualCorrectness:undefined,usefulness:undefined,unsupportedClaims:'',unsupportedQuote:'',factChecklist:{},surrogateAttribution:'',notes:''};}
function renderTasks(){
  const ids=study.assignments[human],done=ids.filter(id=>records[id]?.status==='complete'&&records[id]?.reportId===id).length;
  $('#identity').textContent=`Humano ${human.slice(-1)}`;$('#progress').textContent=`${done} de ${ids.length} completadas · ${ids.length-done} pendientes`;
  $('#tasks').innerHTML=ids.map((id,i)=>`<button data-task="${id}" class="${active===id?'active ':''}${records[id]?.status==='complete'?'complete':''}">Informe ${i+1}<small>${records[id]?.status==='complete'?'✓ Completado':records[id]?'Borrador guardado':'Pendiente'}</small></button>`).join('');
  $('#tasks').querySelectorAll('button').forEach(b=>{b.disabled=saveInFlight;const r=records[b.dataset.task];if(r&&r.reportId!==b.dataset.task){b.classList.remove('complete');b.querySelector('small').textContent='Revisar identificación';}b.onclick=()=>openTask(b.dataset.task);});
}
function capture(){
  if(saveInFlight||!active||!$('#ratingForm'))return;
  const f=new FormData($('#ratingForm')),r=records[active]?.reportId===active?records[active]:fresh(active),before=JSON.stringify(r);
  r.profile={...r.profile,independent:true,expertise:f.get('expertise')};
  if(!r.profile.independenceSource&&r.status!=='complete')r.profile.independenceSource='coordinator_selection';
  for(const k of ['factualCorrectness','usefulness']){const v=f.get(k);r[k]=v==='na'?null:v?Number(v):undefined;}
  for(const k of ['unsupportedClaims','unsupportedQuote','surrogateAttribution','notes'])r[k]=f.get(k)||'';
  r.factChecklist=Object.fromEntries(['model','metricName','metricValue','validationContext'].map(k=>[k,f.get(k)||'']));
  if(before!==JSON.stringify(r)){r.status='draft';delete r.serverSavedAt;r.clientSavedAt=new Date().toISOString();dirty=true;if($('#receipt'))$('#receipt').textContent='Cambios locales pendientes de guardar en servidor';}
  records[active]=r;store();renderTasks();
}
function openTask(id,skipCapture=false){
  if(saveInFlight)return;
  if(!skipCapture)capture();active=id;store();renderTasks();const item=study.reports.find(r=>r.id===id),r=records[id]?.reportId===id?records[id]:fresh(id);
  if(records[id]&&records[id].reportId!==id)say('Esta tarea tiene una identificación inconsistente. Revisa el informe y vuelve a introducir tu valoración. Conserva el respaldo anterior.');
  const scores=[[1,'1'],[2,'2'],[3,'3'],[4,'4'],[5,'5'],['na','No evaluable']];const checks=[['correct','Correcto'],['incorrect','Incorrecto'],['absent','Ausente'],['cannot_verify','No verificable']];
  $('#task').innerHTML=`<p class="eyebrow">INFORME ${study.assignments[human].indexOf(id)+1} · ${escapeHtml(item.case.toUpperCase())}</p><h2>Lee, contrasta y valora</h2><div class="panels"><section><h3>Informe para evaluar</h3><article class="document">${markdown(item.report)}</article></section><section><h3>Evidencia de origen</h3><div class="document"><p class="limit">${escapeHtml(item.sourceLimitations)}</p><pre>${escapeHtml(item.evidence)}</pre></div></section></div>
  <form id="ratingForm" class="rubric"><h3>Tu valoración</h3><div class="profile"><label>Experiencia en aprendizaje automático<select name="expertise">${options([['none','Sin experiencia'],['basic','Básica'],['advanced','Avanzada']],r.profile.expertise)}</select></label></div>
  <div class="fields"><label>Fidelidad factual · 1–5<select name="factualCorrectness">${options(scores,r.factualCorrectness===null?'na':r.factualCorrectness)}</select></label><label>Utilidad para comprender el resultado · 1–5<select name="usefulness">${options(scores,r.usefulness===null?'na':r.usefulness)}</select></label></div>
  <fieldset><legend>Comprobación de hechos</legend><div class="checks">${[['model','Modelo seleccionado'],['metricName','Nombre de la métrica'],['metricValue','Valor de la métrica'],['validationContext','Contexto de validación frente a test independiente']].map(([k,t])=>`<label>${t}<select name="${k}">${options(checks,r.factChecklist[k])}</select></label>`).join('')}</div></fieldset>
  <div class="fields"><label>¿Incluye afirmaciones sin apoyo en la evidencia?<select name="unsupportedClaims">${options([['no','No'],['yes','Sí'],['unclear','No está claro']],r.unsupportedClaims)}</select></label><label>¿Cómo presenta la explicación del árbol sustituto?<select name="surrogateAttribution">${options([['qualified','Como aproximación, sin afirmar causalidad'],['overclaimed','Exagera su fidelidad o implica causalidad'],['absent','No aparece'],['cannot_verify','No puedo verificarlo']],r.surrogateAttribution)}</select></label></div>
  <label>Si hay afirmaciones sin apoyo, copia un extracto y explica el motivo<textarea name="unsupportedQuote" rows="3" maxlength="6000">${escapeHtml(r.unsupportedQuote)}</textarea></label><label>Notas o motivo de «No evaluable»<textarea name="notes" rows="3" maxlength="6000">${escapeHtml(r.notes)}</textarea></label>
  <div class="actions"><button type="button" id="saveDraft" class="secondary">Guardar borrador en servidor</button><button type="submit">Completar y guardar</button><span id="receipt" class="receipt">${r.serverSavedAt?'Guardado remoto: '+escapeHtml(r.serverSavedAt):'Borrador local; sin confirmación remota'}</span></div></form>`;
  $('#ratingForm').oninput=capture;$('#ratingForm').onchange=capture;$('#ratingForm').onsubmit=e=>{e.preventDefault();save('complete');};$('#saveDraft').onclick=()=>save('draft');
}
function validate(r){
  if(r.reportId!==active||r.participant!==human||r.studyHash!==study.bundleHash)throw Error('La identificación de la valoración no coincide con el informe abierto.');
  if(!r.profile.expertise)throw Error('Indica tu experiencia.');
  if(r.status==='draft')return;
  if([r.factualCorrectness,r.usefulness].some(v=>v===undefined)||!r.unsupportedClaims||!r.surrogateAttribution||Object.values(r.factChecklist).some(v=>!v))throw Error('Completa todas las opciones antes de finalizar.');
  if(r.unsupportedClaims==='yes'&&r.unsupportedQuote.trim().length<5)throw Error('Incluye un extracto y el motivo de la afirmación sin apoyo.');
  if((r.factualCorrectness===null||r.usefulness===null)&&!r.notes.trim())throw Error('Explica en notas por qué no es evaluable.');
}
async function request(path,method='GET',payload){
  const response=await fetch(api()+path+'?participant='+encodeURIComponent(human),{method,headers:{Authorization:'Bearer '+code,...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined});
  const data=await response.json();if(!response.ok){const error=Error(data.error||'Error del servidor');error.status=response.status;error.code=data.code;throw error;}return data;
}
async function save(status){
  if(saveInFlight)return;
  capture();const id=active,saveHuman=human,r=records[id];r.status=status;
  try{validate(r);store();renderTasks();if(!api()){say(status==='complete'?'Completado y guardado solo en este navegador. Descarga el respaldo JSON para entregarlo.':'Borrador guardado en este navegador. Configura el Worker para guardar en GitHub.');return;}
    if(!code)throw Error('Falta tu clave de acceso para guardar en el servidor.');
    saveInFlight=true;renderTasks();document.querySelectorAll('#ratingForm input,#ratingForm select,#ratingForm textarea,#ratingForm button,#sync,#logout,#export,#import').forEach(e=>e.disabled=true);
    let result;
    try{result=await request('/response','PUT',{...r,baseSha:shas[id]||null});}
    catch(error){
      if(error.status!==409)throw error;
      // A previous UI race could attach another report's SHA to a missing task.
      // Only retry creation if a fresh server read confirms this task is absent.
      const state=await request('/state');
      if(state.studyHash!==study.bundleHash)throw Error('El servidor usa otra versión del estudio.');
      if(state.records[id])throw error;
      delete shas[id];store();
      result=await request('/response','PUT',{...r,baseSha:null});
    }
    if(result.record.reportId!==id||result.record.participant!==saveHuman)throw Error('El servidor devolvió una identificación inesperada.');
    if(human===saveHuman){records[id]=result.record;shas[id]=result.sha;dirty=false;store();renderTasks();if(active===id)$('#receipt').textContent='GitHub confirmó el guardado · commit '+result.commit.slice(0,10);say('Guardado remoto confirmado. Puedes continuar ahora o volver en otra sesión.');}
  }catch(e){r.status='draft';store();renderTasks();say(e.message+' Tu borrador local se conserva.');}finally{saveInFlight=false;renderTasks();document.querySelectorAll('#ratingForm input,#ratingForm select,#ratingForm textarea,#ratingForm button,#sync,#logout,#export,#import').forEach(e=>e.disabled=false);}
}
async function sync(){
  if(!api()){say('Modo local: el Worker aún no está configurado.');return;}
  if(dirty&&!confirm('Se recuperará la última versión del servidor. Descarga un respaldo si tienes cambios locales sin enviar. ¿Continuar?'))return;
  const state=await request('/state');if(state.studyHash!==study.bundleHash)throw Error('El servidor usa otra versión del estudio.');
  shas={};for(const [id,v]of Object.entries(state.records)){records[id]=v.record;shas[id]=v.sha;}dirty=false;store();renderTasks();if(active)openTask(active,true);say('Progreso recuperado del repositorio privado.');
}
$('#start').onclick=async()=>{
  const chosen=$('#participant').value;if(!chosen){say('Selecciona tu identificador estable.');return;}$('#task').innerHTML='';human=chosen;code=$('#accessCode').value.trim();
  const local=readLocal();records=local.records||{};shas=local.shas||{};active=local.active||null;dirty=false;
  try{if(api()){if(!code)throw Error('Introduce tu clave personal.');await sync();}$('#welcome').hidden=true;$('#workspace').hidden=false;renderTasks();openTask(active&&study.assignments[human].includes(active)?active:study.assignments[human].find(id=>records[id]?.status!=='complete')||study.assignments[human][0]);}catch(e){say(e.message);}
};
$('#sync').onclick=()=>sync().catch(e=>say(e.message));
$('#export').onclick=()=>{capture();const blob=new Blob([JSON.stringify({schemaVersion:1,studyHash:study.bundleHash,participant:human,exportedAt:new Date().toISOString(),records},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`automl3m-${human}-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);say('Respaldo descargado. Contiene tus valoraciones, no tu clave.');};
$('#import').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(data.studyHash!==study.bundleHash||data.participant!==human)throw Error('El respaldo no pertenece a tu identificador y a este estudio.');const validated={};for(const [id,r]of Object.entries(data.records)){if(!study.assignments[human].includes(id)||r.participant!==human||r.reportId!==id)throw Error('Respaldo con tareas no válidas.');validated[id]=r;}Object.assign(records,validated);dirty=true;store();renderTasks();if(active)openTask(active,true);say('Respaldo importado localmente. Guarda en servidor para sincronizarlo.');}catch(err){say(err.message);}e.target.value='';};
$('#logout').onclick=()=>{capture();$('#workspace').hidden=true;$('#welcome').hidden=false;code='';$('#accessCode').value='';active=null;};
addEventListener('beforeunload',()=>{capture();});
$('#start').disabled=true;$('#connection').textContent='Cargando el estudio…';
fetch('study.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('No se pudo cargar el estudio');return r.json();}).then(s=>{study=s;$('#start').disabled=false;$('#connection').textContent=api()?'Guardado privado en GitHub':'Modo local · respaldo JSON';}).catch(e=>{say(e.message);$('#start').disabled=true;});
