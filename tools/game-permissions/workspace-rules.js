(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const client=window.workspaceClient, editor=$('rules-editor'), view=$('rules-view'), dialog=$('rules-dialog');
 if(!client||!view||!dialog)return;
 const toolbar=$('rules-toolbar'), save=$('rules-save'), preview=$('rules-preview'), status=$('rules-status');
 let ready=false, busy=false, revision=null, selection=null;
 const report=(message,error=false)=>{if(status){status.textContent=message;status.style.color=error?'#c00000':'';}};
 function render(target,runs){
  target.replaceChildren();
  if(!Array.isArray(runs))throw Error('ルールの形式が不正です。');
  for(const run of runs){
   if(!run||typeof run.text!=='string')throw Error('ルールの形式が不正です。');
   const span=document.createElement('span');span.textContent=run.text;
   if(run.red===true)span.style.color='#c00000';
   if(run.bold===true)span.style.fontWeight='bold';
   if(run.underline===true)span.style.textDecoration='underline';
   target.append(span);
  }
 }
 function collect(){
  const runs=[];
  function add(text,style){if(!text)return;const last=runs.at(-1);if(last&&last.red===style.red&&last.bold===style.bold&&last.underline===style.underline)last.text+=text;else runs.push({text,...style});}
  const base={red:false,bold:false,underline:false};
  function walk(node,style){
   if(node.nodeType===Node.TEXT_NODE){add(node.nodeValue,style);return;}
   if(node.nodeType!==Node.ELEMENT_NODE)return;
   if(node.tagName==='BR'){add('\n',style);return;}
   const css=getComputedStyle(node);
   const next={red:css.color==='rgb(192, 0, 0)',bold:css.fontWeight==='bold'||Number(css.fontWeight)>=600,underline:style.underline||css.textDecorationLine.includes('underline')};
   const block=node!==editor&&['DIV','P','LI'].includes(node.tagName);
   if(block&&runs.length&&!runs.at(-1).text.endsWith('\n'))add('\n',style);
   for(const child of node.childNodes)walk(child,next);
   if(block&&node.nextSibling&&!runs.at(-1)?.text.endsWith('\n'))add('\n',style);
  }
  for(const node of editor.childNodes)walk(node,base);
  return runs;
 }
 async function load(){const {data,error}=await client.from('workspace_game_rules').select('content,updated_at').eq('id',1).single();if(error)throw error;revision=data.updated_at;return data.content;}
 if(!editor){$('rules-open').addEventListener('click',async()=>{view.textContent='読み込み中…';dialog.showModal();try{render(view,await load());}catch{view.textContent='ルールを取得できませんでした。運営にお問い合わせください。';}});return;}
 function controls(){editor.contentEditable=String(ready&&!busy);save.disabled=preview.disabled=!ready||busy;for(const b of toolbar.querySelectorAll('button'))b.disabled=!ready||busy;}
 controls();
 document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&editor.contains(s.anchorNode)&&editor.contains(s.focusNode))selection=s.getRangeAt(0).cloneRange();});
 toolbar.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});
 toolbar.addEventListener('click',e=>{const b=e.target.closest('button[data-format]');if(!b||!ready||busy)return;editor.focus();if(selection&&editor.contains(selection.commonAncestorContainer)){const s=getSelection();s.removeAllRanges();s.addRange(selection);}document.execCommand(b.dataset.format,false,b.dataset.value||null);});
 editor.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});
 editor.addEventListener('drop',e=>e.preventDefault());
 preview.addEventListener('click',()=>{render(view,collect());dialog.showModal();});
 save.addEventListener('click',async()=>{
  if(!ready||busy)return;const content=collect();
  if(!content.map(r=>r.text).join('').trim()){report('ルールを入力してください。',true);return;}
  if(JSON.stringify(content).length>30000){report('ルールが長すぎます。',true);return;}
  busy=true;controls();report('保存中…');
  try{const {data,error}=await client.from('workspace_game_rules').update({content}).eq('id',1).eq('updated_at',revision).select('updated_at').maybeSingle();if(error)throw error;if(!data)throw Error('他の運営が更新しました。再読み込みして確認してください。');revision=data.updated_at;report('保存しました。');}catch(e){report('保存失敗：'+e.message,true);}finally{busy=false;controls();}
 });
 load().then(content=>{render(editor,content);ready=true;controls();}).catch(()=>report('ルールを取得できませんでした。Supabaseの設定を確認してください。',true));
})();
