(() => {
 'use strict';
 const client=window.workspaceClient;
 const page=document.body.dataset.page;
 const $=id=>document.getElementById(id);
 const operators=['engineer','admin','staff'];
 const fields=['entryType','title','maker','category','store-url','official-url','coverage-notes','stream-end-date','required-text','recommended-text','superchat','monetize','source-url'];
 const pendingStatuses=['未確認','確認中','申請中'];
 let records=[],isOperator=false,uid='',favoriteKeys=new Set(),applicantNames=new Map();
 const applicantName=record=>{
  const d=record.details||{};
  return applicantNames.get(d.applicantId)||((d.applicantName && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(d.applicantName)) ? d.applicantName : '')||'申請者未設定';
 };
 async function loadApplicantNames(){
  if(!isOperator)return;
  const {data,error}=await client.rpc('workspace_list_discord_members');
  if(error){console.warn('申請者名を取得できませんでした:',error.message);return;}
  applicantNames=new Map((Array.isArray(data)?data:[])
   .filter(member=>member.auth_user_id&&member.display_name)
   .map(member=>[member.auth_user_id,member.display_name]));
 }
 const text=(node,tag,value)=>{const e=document.createElement(tag);e.textContent=value??'';node.append(e);return e};
 const notice=(message,error=false)=>{let e=$('workspace-sync-status');if(!e){e=document.createElement('p');e.id='workspace-sync-status';document.querySelector('main').prepend(e)}e.textContent=message;e.style.color=error?'#b45309':''};
 const title=r=>r.details.entryType==='maker'?`【${r.details.maker||'メーカー未設定'}】${'全タイトル'}`:r.details.title||'タイトル未設定';
 const value=(prefix,field)=>$(prefix==='review'&&['required-text','recommended-text','superchat','status','monetize','source-url'].includes(field)?field:prefix+'-'+(field==='entryType'?'entry-type':field))?.value?.trim()||'';
 const expiryText=d=>{const date=d['stream-end-date'];if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return '';const [y,m,day]=date.split('-').map(Number);const valid=new Date(Date.UTC(y,m-1,day));if(valid.getUTCFullYear()!==y||valid.getUTCMonth()!==m-1||valid.getUTCDate()!==day)return '';return `${y}.${String(m).padStart(2,'0')}.${String(day).padStart(2,'0')}まで可能`;};
 const syncPeriod=prefix=>{const check=$(prefix+'-stream-period-enabled'),date=$(prefix+'-stream-end-date');if(check&&date){date.disabled=!check.checked;if(!check.checked)date.value='';}};
 const periodValue=prefix=>$(prefix+'-stream-period-enabled')?.checked?value(prefix,'stream-end-date'):'';
 const personalRows=d=>Array.isArray(d['individual-talents'])?d['individual-talents']:[];
 let talentMembers=null;
 const personalControls=new Map();
 function permissionControls(host,initial={}){
  host.replaceChildren();host.className='stream-period-field personal-permission-field';
  const toggle=(name,on)=>{const l=text(host,'label','');l.className='stream-period-check';const c=text(l,'input','');c.type='checkbox';c.checked=on;text(l,'span',name);return c;};
  const individual=toggle('個人許諾',Boolean(initial['individual-permission']));
  const members=text(host,'div','');
  const expiry=toggle('配信期限有',Boolean(initial['stream-end-date']||initial['individual-expiry']));
  const common=text(host,'input','');common.type='date';common.value=initial['stream-end-date']||'';common.setAttribute('aria-label','配信期限日付');
  const rows=text(host,'div','');const selected=new Map(personalRows(initial).map(m=>[String(m.id),{...m}]));
  const choices=new Map((talentMembers||[]).map(m=>[String(m.discord_id),{id:String(m.discord_id),name:m.display_name}]));
  for(const m of selected.values())if(!choices.has(String(m.id)))choices.set(String(m.id),m);
  if(talentMembers===null)text(members,'p','タレント一覧の取得に失敗しました。個人許諾の変更はできません。');
  else if(!choices.size)text(members,'p','登録済みタレントがいません。');
  function refresh(){members.hidden=!individual.checked;common.hidden=individual.checked||!expiry.checked;common.disabled=common.hidden;common.required=!common.hidden;rows.hidden=!individual.checked||!expiry.checked;rows.replaceChildren();if(!rows.hidden)for(const m of selected.values()){const l=text(rows,'label',m.name+'　配信期限日付');const date=text(l,'input','');date.type='date';date.value=m.date||'';date.required=true;date.addEventListener('input',()=>m.date=date.value);}}
  for(const m of choices.values()){const l=text(members,'label','');l.className='stream-period-check';const c=text(l,'input','');c.type='checkbox';c.checked=selected.has(m.id);c.disabled=talentMembers===null;text(l,'span',m.name);c.addEventListener('change',()=>{if(c.checked)selected.set(m.id,{...m,date:''});else selected.delete(m.id);refresh();});}
  individual.disabled=talentMembers===null;individual.addEventListener('change',refresh);expiry.addEventListener('change',refresh);refresh();
  return d=>{if(individual.checked&&!selected.size)throw Error('許諾済みタレントを選択してください。');d['individual-permission']=individual.checked;d['individual-expiry']=individual.checked&&expiry.checked;d['individual-talents']=individual.checked?[...selected.values()].map(m=>({id:m.id,name:m.name,date:expiry.checked?m.date||'':''})):[];d['stream-end-date']=!individual.checked&&expiry.checked?common.value:'';};
 }
 function setupPersonal(prefix,d={}){const host=$(prefix+'-personal-permission');if(host)personalControls.set(prefix,permissionControls(host,d));}
 function showPersonal(parent,d){if(!d['individual-permission'])return;text(parent,'p','個人許諾：'+personalRows(d).map(m=>m.name).join('、'));if(d['individual-expiry'])for(const m of personalRows(d))text(parent,'p',m.name+'　配信期限：'+(m.date||'未設定'));}
 const detailFields=[['登録対象','entryType'],['ゲームタイトル','title'],['メーカー','maker'],['カテゴリ','category'],['ゲームストアURL','store-url'],['ゲーム公式サイト','official-url'],['必須記載事項','required-text'],['推奨記載事項','recommended-text'],['特記事項','coverage-notes'],['配信期限','stream-end-date'],['スパチャ・スパステ','superchat'],['収益化','monetize'],['公式ガイドラインURL','source-url']];
 const urlLink=(container,label,v)=>{try{const u=new URL(v);if(!['http:','https:'].includes(u.protocol))return;const a=text(container,'a',label+'を開く');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer'}catch{}};
 const button=(parent,label,fn)=>{const b=text(parent,'button',label);b.type='button';b.addEventListener('click',fn);return b};
 async function load(){
  const {data,error}=await client.from('workspace_game_records').select('id,application_id,status,details,created_at,updated_at').order('created_at',{ascending:false}).limit(1000);
  if(error)throw error;records=data||[];
  const {data:f,error:fe}=await client.from('workspace_game_favorites').select('game_key').eq('auth_user_id',uid);
  if(!fe)favoriteKeys=new Set((f||[]).map(x=>x.game_key));
  render();if(page!=='approved'&&page!=='pending')notice('Supabaseと同期しました。');
 }
 async function persist(record,details,status){
  if(!isOperator)return;
  await window.workspaceRegistry.saveChoices(details);
  const payload={details,status};
  const query=record?client.from('workspace_game_records').update(payload).eq('id',record.id):client.from('workspace_game_records').insert(payload);
  const {error}=await query;if(error)throw error;await load();
 }
 const notificationMembers=async()=>{
  const {data,error}=await client.rpc('workspace_list_discord_members');
  if(error)throw error;
  return (Array.isArray(data)?data:[]).filter(m=>m.discord_id&&m.display_name);
 };
 async function notificationControls(form){
  const panel=text(form,'fieldset','');panel.className='permission-discord-notify';
  text(panel,'legend','Discord通知（任意）');
  const label=text(panel,'label','');label.className='permission-notify-toggle';
  const enabled=text(label,'input','');enabled.type='checkbox';
  text(label,'span','保存後にDiscordへ通知する');
  const options=text(panel,'div','');options.hidden=true;
  const memberBox=text(options,'div','');memberBox.className='permission-notify-members';
  text(options,'p','メンションするメンバー（複数選択可・未選択ならメンションなし）');
  const noteLabel=text(options,'label','追加メッセージ（任意）');
  const note=text(noteLabel,'textarea','');note.maxLength=500;note.rows=2;
  enabled.addEventListener('change',()=>{options.hidden=!enabled.checked});
  try{
   const members=await notificationMembers();
   for(const m of members){
    const row=text(memberBox,'label','');row.className='permission-notify-member';
    const check=text(row,'input','');check.type='checkbox';check.value=String(m.discord_id);
    text(row,'span',m.display_name);
   }
   if(!members.length)text(memberBox,'p','メンションできる登録メンバーがいません。');
  }catch(e){text(memberBox,'p','メンバー取得に失敗しました。通知はメンションなしで送れます。');}
  return ()=>enabled.checked?{memberIds:[...memberBox.querySelectorAll('input:checked')].map(x=>x.value),message:note.value.trim()}:null;
 }
 async function sendPermissionNotification(recordId,selection){
  if(!selection)return;
  const {data,error}=await client.functions.invoke('notify-game-permission',{body:{recordId,memberIds:selection.memberIds,message:selection.message}});
  if(error||!data?.notified)throw Error(data?.error||error?.message||'Discord通知に失敗しました。');
 }
 async function remove(record){
  if(!isOperator)return;
  if(!confirm(`「${title(record)}」を完全に削除しますか？\n関連する申請・お気に入り・個人メモ・通知待ちデータも削除されます。\nこの操作は元に戻せません。`))return;
  try{
   const {data,error}=await client.rpc('workspace_delete_game_permanently',{p_record_id:record.id});
   if(error)throw error;
   if(data!==true)throw Error('削除が完了しませんでした。');
   await load();notice('ゲームと関連データをデータベースから完全に削除しました。');
  }catch(e){notice('削除失敗：'+e.message,true)}
 }
 function populate(record){
  const d=record.details;
  for(const field of fields){const id=['required-text','recommended-text','superchat','monetize','source-url'].includes(field)?field:'review-'+(field==='entryType'?'entry-type':field);if($(id))$(id).value=d[field]||''}
  for(const [id,val] of [['review-id',record.id],['status',record.status],['review-applicant',applicantName(record)],['review-created-at',d.createdAt||record.created_at],['review-stream-date',d['stream-date']||''],['review-request-note',d['request-note']||'']])if($(id))$(id).value=val;
  window.workspaceRegistry.refresh();
  if($('review-stream-period-enabled'))$('review-stream-period-enabled').checked=Boolean(d['stream-end-date']);syncPeriod('review');
  setupPersonal('review',d);toggleScope('review');$('review-form')?.scrollIntoView({behavior:'smooth'});
 }
 function toggleScope(prefix){
  const maker=value(prefix,'entryType')==='maker';
  document.querySelector(`.individual-title-field[data-prefix="${prefix}"]`)?.toggleAttribute('hidden',maker);
  for(const field of ['category','store-url']){
   const input=$(prefix+'-'+field);
   if(input?.dataset.conditionalWrapper)$(input.dataset.conditionalWrapper).hidden=maker;
  }
 }
 function setupConditionalFields(prefix){
  for(const field of ['category','store-url']){
   const input=$(prefix+'-'+field);
   if(!input)continue;
   const label=input.previousElementSibling;
   if(!label||label.tagName!=='LABEL')continue;
   const wrapper=document.createElement('div');
   wrapper.id=prefix+'-'+field+'-wrapper';
   input.before(wrapper);wrapper.append(label,input);
   input.dataset.conditionalWrapper=wrapper.id;
  }
 }
 const noticeFields=[['必須記載','required-text'],['推奨記載','recommended-text'],['特記事項','coverage-notes']];
 const hasNotice=value=>typeof value==='string'&&value.trim().length>0;
 function statusSummary(record){
  const d=record.details||{};
  const superchat=d.superchat||'未確認';
  const monetize=d.monetize||'未確認';
  const summary=`許諾状況：${record.status}　｜　スパチャ・スパステ：${superchat}　｜　収益化：${monetize}`;
  return page==='approved'?summary+noticeFields.filter(([,key])=>hasNotice(d[key])).map(([label])=>'　｜　'+label+'有').join(''):summary;
 }
 function card(parent,record){
  const card=text(parent,'article','');card.className='permission-entry';
  const heading=text(card,'h3','');heading.className='game-title-heading';
  const d=record.details;
  const individual=page==='approved'&&d['individual-permission'];
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'});
  const rows=personalRows(d);
  const validDate=date=>Boolean(expiryText({'stream-end-date':date}));
  const expired=m=>validDate(m.date)&&m.date<today;
  if(individual){
   const activeExpiry=rows.some(m=>validDate(m.date)&&!expired(m));
   const prefix=text(heading,'span',activeExpiry?'【個人許諾必須・期限有】':'【個人許諾必須】');
   prefix.className='individual-permission-title';
  }
  const titleNode=text(heading,'span',title(record));
  if(individual){
   titleNode.style.color='#000';
   const names=text(heading,'strong','許諾済：'+rows.map(m=>'【'+m.name+(expired(m)?'（期限切れ）':'')+'】').join(''));
   names.style.color='#000';
  }else if(page==='approved'&&expiryText(d)){
   const badge=text(heading,'span',expiryText(d));badge.className='stream-period-badge';
  }
  text(card,'p',statusSummary(record));
  if(page==='pending'){
   text(card,'p','申請者：'+(applicantName(record)));
   text(card,'p','備考：'+(record.details['request-note']||'なし'));
   const actions=text(card,'div','');actions.className='permission-actions';
   button(actions,'編集',()=>populate(record));button(actions,'削除',()=>remove(record));return;
  }
  const actions=text(card,'div','');actions.className='permission-actions';
  const detail=text(card,'section','');detail.className='approved-detail';detail.hidden=true;
  button(actions,'詳細',()=>{detail.hidden=!detail.hidden;if(detail.hidden)return;detail.replaceChildren();
   for(const [label,key] of detailFields){const v=record.details[key];if(!v)continue;
    const noticeField=noticeFields.find(([,field])=>field===key);
    if(noticeField){if(!hasNotice(v))continue;const row=text(detail,'p','');const heading=text(row,'span',noticeField[0]+'：');heading.style.color='#bd2330';heading.style.fontWeight='bold';text(row,'span',v);continue;}
    if(key==='stream-end-date')text(detail,'p',label+'：'+expiryText(record.details));else if(key==='entryType')text(detail,'p',label+'：'+(v==='maker'?'メーカー全タイトル':'個別ゲーム'));else if(label.includes('URL'))urlLink(detail,label,v);else text(detail,'p',label+'：'+v)}
   showPersonal(detail,record.details);if(isOperator)button(detail,'編集',()=>editApproved(record,detail));
  });
  const fav=button(actions,favoriteKeys.has(record.id)?'お気に入り解除':'お気に入り登録',async()=>{
   const on=favoriteKeys.has(record.id);
   const q=on?client.from('workspace_game_favorites').delete().eq('auth_user_id',uid).eq('game_key',record.id):client.from('workspace_game_favorites').upsert({auth_user_id:uid,game_key:record.id});
   const {error}=await q;if(error)notice('お気に入り保存失敗：'+error.message,true);else await load();
  });
  if(isOperator)button(actions,'削除',()=>remove(record));
 }
 async function editApproved(record,container){
  // Repeated clicks must not append duplicate edit forms.
  if(container.querySelector('form.permission-form'))return;
  const form=text(container,'form','');form.className='permission-form';
  const labels={entryType:'登録対象',title:'ゲームタイトル',maker:'メーカー',category:'カテゴリ','store-url':'ゲームストアURL','official-url':'ゲーム公式サイト','coverage-notes':'特記事項','stream-end-date':'配信期限','required-text':'必須記載事項','recommended-text':'推奨記載事項',superchat:'スパチャ・スパステ',monetize:'収益化','source-url':'公式ガイドラインURL'};
  const orderedFields=['entryType','title','maker','category','store-url','official-url','required-text','recommended-text','coverage-notes','stream-end-date','superchat','monetize','source-url'];
  const choices={
   superchat:['未確認','OK','NG'],
   monetize:['未確認','可能','条件付き','不可']
  };
  const makeSelect=(field,options)=>{
   const label=text(form,'label',labels[field]);
   const select=text(label,'select','');
   select.dataset.field=field;
   for(const option of options){const node=text(select,'option',typeof option==='string'?option:option.label);node.value=typeof option==='string'?option:option.value;}
   const current=record.details[field]||'';
   if(current&&!options.some(option=>(typeof option==='string'?option:option.value)===current)){const node=text(select,'option',current);node.value=current;}
   select.value=current||options[0];
   return select;
  };
  let savePersonal;
  for(const field of orderedFields){
   if(field==='stream-end-date'){savePersonal=permissionControls(text(form,'div',''),record.details);continue;}
   if(field==='entryType'){makeSelect(field,[{value:'game',label:'個別ゲーム'},{value:'maker',label:'メーカー全タイトル'}]);continue;}
   if(choices[field]){makeSelect(field,choices[field]);continue;}
   const label=text(form,'label',labels[field]);
   const input=text(label,['coverage-notes','required-text','recommended-text'].includes(field)?'textarea':'input','');
   input.dataset.field=field;input.value=record.details[field]||'';
   if(['store-url','official-url','source-url'].includes(field))input.type='url';
   if(field==='stream-end-date'){
    input.type='date';
    const periodLabel=document.createElement('label');periodLabel.className='stream-period-check';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=Boolean(record.details['stream-end-date']);
    periodLabel.append(checkbox,document.createTextNode(' 配信期限あり'));
    const periodField=document.createElement('div');periodField.className='stream-period-field';
    label.parentNode.insertBefore(periodField,label);
    periodField.append(label,periodLabel);
    label.classList.add('stream-period-date-label');
    const dateInput=input;
    dateInput.disabled=!checkbox.checked;
    checkbox.addEventListener('change',()=>{dateInput.disabled=!checkbox.checked;if(!checkbox.checked)dateInput.value='';});
    periodField.insertBefore(periodLabel,label);
   }
   if(['maker','category'].includes(field)){input.type='hidden';window.workspaceRegistry.createSelect(input,field);}
  }
  const updateEditorFields=()=>{
   const maker=form.querySelector('[data-field="entryType"]')?.value==='maker';
   for(const field of ['title','category','store-url']){
    const input=form.querySelector(`[data-field="${field}"]`);
    if(input?.closest('label'))input.closest('label').hidden=maker;
   }
  };
  form.querySelector('[data-field="entryType"]')?.addEventListener('change',updateEditorFields);
  updateEditorFields();
  const statusLabel=text(form,'label','許諾状況');
  const status=text(statusLabel,'select','');
  for(const s of [...pendingStatuses,'条件付き','許諾済み','事務所許可','不可']){
   const opt=text(status,'option',s);opt.value=s;
  }
  status.value=record.status;
  const getNotification=await notificationControls(form);
  const submit=text(form,'button','保存');submit.type='submit';
  form.addEventListener('submit',async e=>{e.preventDefault();const d={...record.details};for(const input of form.querySelectorAll('[data-field]'))d[input.dataset.field]=input.value.trim();if(d.entryType==='maker'){d.title='';d.category='';d['store-url']='';}else{d.scopeType='';d.scopeName='';}if(!d.maker&&d.entryType==='maker')return notice('メーカー名が必要です。',true);
   try{savePersonal(d);const selected=getNotification();await persist(record,d,status.value);notice('保存しました。');try{await sendPermissionNotification(record.id,selected);if(selected)notice('保存してDiscordへ通知しました。')}catch(e){notice('保存しましたが通知に失敗しました：'+e.message,true)}}catch(err){notice('保存失敗：'+err.message,true)}});
 }
 function render(){
  if(page==='pending'){
   const list=$('pending-list');list.replaceChildren();const items=records.filter(r=>pendingStatuses.includes(r.status));
   for(const r of items)card(list,r);if(!items.length)text(list,'p','許諾中の案件はありません。');
   if($('pending-count'))$('pending-count').textContent=items.length+'件';if($('pending-tab-count'))$('pending-tab-count').textContent=items.length;
  }else{
   const list=$('game-list'),maker=$('maker-game-list');list.replaceChildren();maker.replaceChildren();
   const q=($('search')?.value||'').toLowerCase(),only=$('favorites-only')?.checked;
   const collator=new Intl.Collator('ja',{numeric:true,sensitivity:'base'});
   const orderKey=value=>{const v=String(value||'').normalize('NFKC').trim();return /^[0-9]/.test(v)?0:/^[a-z]/i.test(v)?1:2;};
   const compare=(a,b)=>orderKey(a)-orderKey(b)||collator.compare(a,b);
   const category=r=>String(r.details.category||'').trim();
   const approved=records.filter(r=>!pendingStatuses.includes(r.status));
   const games=approved.filter(r=>r.details.entryType!=='maker');
   const cats=[...new Set(games.map(category))].sort((a,b)=>a===b?0:!a?1:!b?-1:compare(a,b));
   const select=$('category-filter');let cat=select?.value||'';
   if(select){select.replaceChildren();text(select,'option','すべてのカテゴリ').value='';for(const c of cats){text(select,'option',c||'未分類').value='category:'+c;}select.value=cat;if(select.selectedIndex<0){select.value='';cat='';}}
   const matches=r=>(!q||`${title(r)} ${r.details.maker||''}`.toLowerCase().includes(q))&&(!only||favoriteKeys.has(r.id));
   const sorted=items=>items.sort((a,b)=>compare(title(a),title(b))||String(a.id).localeCompare(String(b.id)));
   for(const r of sorted(approved.filter(r=>r.details.entryType==='maker'&&matches(r)&&!cat)))card(maker,r);
   if(!maker.children.length)text(maker,'p','該当するメーカーはありません。');
   for(const c of cats){
    if(cat&&cat!=='category:'+c)continue;
    const items=sorted(games.filter(r=>category(r)===c&&matches(r)));
    if(!items.length)continue;
    const section=text(list,'section','');section.className='game-category-section';
    const heading=text(section,'h3',c||'未分類');heading.style.margin='12px 0';
    const entries=text(section,'div','');entries.className='permission-list';entries.style.margin='0 0 12px';
    for(const r of items)card(entries,r);
   }
   if(!list.children.length)text(list,'p','該当するゲームはありません。');
  }
 }
 async function init(){
  const access=await window.workspaceAccess();if(!access.role)return;
  isOperator=operators.includes(access.role);uid=access.user.id;
  if(page==='pending'&&!isOperator)return;
  for(const prefix of ['review','direct'])setupConditionalFields(prefix);
  for(const prefix of ['review','direct'])for(const suffix of ['entry-type','maker'])$(prefix+'-'+suffix)?.addEventListener('change',()=>toggleScope(prefix));
  for(const prefix of ['review','direct']){toggleScope(prefix);$(prefix+'-stream-period-enabled')?.addEventListener('change',()=>syncPeriod(prefix));syncPeriod(prefix);}
  if(page==='pending'){
   const tabs=[ $('tab-pending'),$('tab-add') ],panels=[ $('pending-panel'),$('direct-add-section') ];
   tabs.forEach((tab,i)=>tab?.addEventListener('click',()=>{tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(i===j));panels[j].hidden=i!==j})}));
   try{talentMembers=(await notificationMembers()).filter(m=>(Array.isArray(m.roles)?m.roles:[m.role]).includes('talent')&&m.enabled!==false);}catch(e){console.warn(e);}
   for(const prefix of ['review','direct']){setupPersonal(prefix);const form=$(prefix==='review'?'review-form':'direct-add-form');form?.addEventListener('reset',()=>queueMicrotask(()=>setupPersonal(prefix)));}
   const reviewNotify=await notificationControls($('review-form'));
   $('review-form')?.addEventListener('submit',async e=>{e.preventDefault();const record=records.find(r=>r.id===$('review-id').value);if(!record)return notice('編集する案件を選択してください。',true);
    const d={...record.details};for(const field of fields)d[field]=field==='stream-end-date'?periodValue('review'):value('review',field);if(d.entryType==='maker'){d.title='';d.category='';d['store-url']='';d.scopeType='';d.scopeName='';}if(d.entryType==='maker'&&!d.maker)return notice('メーカー名が必要です。',true);
    try{personalControls.get('review')(d);const selected=reviewNotify();await persist(record,d,$('status').value);$('review-form').reset();$('review-id').value='';toggleScope('review');syncPeriod('review');window.scrollTo({top:0,behavior:'smooth'});notice('保存しました。');try{await sendPermissionNotification(record.id,selected);if(selected)notice('保存してDiscordへ通知しました。')}catch(e){notice('保存しましたがDiscord通知に失敗しました：'+e.message,true)}}catch(err){notice('保存失敗：'+err.message,true)}
   });
   $('direct-add-form')?.addEventListener('submit',async e=>{e.preventDefault();const d={};for(const field of fields)d[field]=field==='stream-end-date'?periodValue('direct'):value('direct',field);
    if(d.entryType==='maker'){d.title='';d.category='';d['store-url']='';d.scopeType='';d.scopeName='';}if(d.entryType==='maker'?!d.maker:!d.title&&!d.maker)return notice('ゲーム名またはメーカー名を入力してください。',true);
    d.registrationType='direct';d.createdAt=new Date().toISOString();d.applicantId=uid;d.applicantName='運営による直接登録';
    try{personalControls.get('direct')(d);await persist(null,d,value('direct','status')||'未確認');$('direct-add-form').reset();toggleScope('direct');syncPeriod('direct');window.scrollTo({top:0,behavior:'smooth'});notice('保存しました。')}catch(err){notice('登録失敗：'+err.message,true)}
   });
  }else{if(isOperator)try{talentMembers=(await notificationMembers()).filter(m=>(Array.isArray(m.roles)?m.roles:[m.role]).includes('talent')&&m.enabled!==false);}catch(e){console.warn(e);}for(const id of ['search','category-filter','favorites-only'])$(id)?.addEventListener('input',render)}
  try{await window.workspaceRegistry.load();for(const prefix of ['review','direct'])for(const kind of ['maker','category'])window.workspaceRegistry.chooser(prefix,kind);await loadApplicantNames();await load()}catch(err){notice('データ取得失敗：'+err.message,true)}
 }
 init();
})();
