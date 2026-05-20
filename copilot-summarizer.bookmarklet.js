javascript:(function(){
// Copilot Chat Summarizer — bookmarklet version
// Click this bookmark while on copilot.microsoft.com to add the Summarize button

if(document.getElementById('cp-sum-btn'))return;

var css=document.createElement('style');css.textContent=
'.cp-sum-btn{position:fixed;bottom:28px;right:28px;z-index:99999;background:#4f46e5;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-size:14px;font-family:system-ui;cursor:pointer;box-shadow:0 2px 12px rgba(79,70,229,0.4);opacity:0.85}'+
'.cp-sum-btn:hover{opacity:1}'+
'.cp-sum-modal{position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center}'+
'.cp-sum-modal-box{background:#1e1e2e;color:#cdd6f4;border-radius:16px;padding:24px;max-width:700px;width:90%;max-height:80vh;overflow-y:auto;font-family:system-ui;font-size:13px;box-shadow:0 8px 40px rgba(0,0,0,0.5)}'+
'.cp-sum-modal-box h3{margin:0 0 12px;color:#cba6f7;font-size:16px}'+
'.cp-sum-modal-box pre{background:#181825;border-radius:8px;padding:14px;white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:1.55;max-height:50vh;overflow-y:auto}'+
'.cp-sum-modal-box button{background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:8px 16px;margin:8px 6px 0 0;cursor:pointer;font-size:13px}'+
'.cp-sum-modal-box button.cp-close{background:#45475a}'+
'.cp-sum-badge{position:fixed;bottom:58px;right:28px;z-index:99999;background:#1e1e2e;color:#a6adc8;font-size:11px;padding:4px 10px;border-radius:6px;font-family:system-ui}';
document.head.appendChild(css);

var STORE='cp_summaries';

function getMsgs(){
var sels=['[class*="message"]','[class*="turn"]','[class*="bubble"]','[data-content="ai-message"]','[role="log"] > div','div[class*="response"]','div[class*="chat-message"]','[class*="ac-container"] > div','[class*="bt_slot"]','cib-message','cib-message-group'];
for(var i=0;i<sels.length;i++){var ns=document.querySelectorAll(sels[i]);if(ns.length>=2){return Array.from(ns).map(function(n){return{text:(n.textContent||'').trim(),html:n.innerHTML||''}})}}var m=document.querySelector('main,[role="main"],#b_sycFocusContainer');var r=m||document.body;var ts=[];r.querySelectorAll('p,pre,li,h1,h2,h3,h4,div[class*="content"]').forEach(function(e){var t=(e.textContent||'').trim();if(t&&t.length>30)ts.push(t)});return ts.length?ts.map(function(t){return{text:t,html:''}}):[]}

function extract(){
var ms=getMsgs();if(!ms.length)return null;
return ms.map(function(m,i){return'### '+(i%2?'COPILOT':'USER')+'\n'+m.text}).join('\n\n')}

function sum(chat){
var sw=['the','a','an','is','are','was','were','be','been','being','have','has','had','do','does','did','will','would','could','should','may','might','can','shall','to','of','in','for','on','with','at','by','from','as','into','through','during','before','after','above','below','between','under','again','further','then','once','here','there','when','where','why','how','all','both','each','few','more','most','other','some','such','no','not','only','own','same','so','than','too','very','just','that','this','it','its','and','but','or','if','because','about','up','out','now','also'];
var ss=chat.split(/(?<=[.!?])\s+/);var n=ss.length;if(n<=3)return chat;
var sc=ss.map(function(s){var ws=s.toLowerCase().split(/\W+/).filter(function(w){return w.length>2&&sw.indexOf(w)===-1});var tc=(s.match(/```|function|class|import|export|const|let|var|def |fn |async|await|return/g)||[]).length;var uq=new Set(ws).size;return{s:s,score:ws.length*0.5+uq*1.2+tc*3}});
sc.sort(function(a,b){return b.score-a.score});var kp=Math.min(15,Math.max(3,Math.floor(n*0.6)));var tp=sc.slice(0,kp);
tp.sort(function(a,b){return chat.indexOf(a.s)-chat.indexOf(b.s)});return tp.map(function(x){return x.s}).join('\n\n')}

function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}

function modal(title,content){
var old=document.querySelectorAll('.cp-sum-modal');for(var i=0;i<old.length;i++)old[i].remove();
var d=document.createElement('div');d.className='cp-sum-modal';
d.innerHTML='<div class="cp-sum-modal-box"><h3>'+esc(title)+'</h3><pre>'+esc(content)+'</pre><button class="cp-copy-btn">Copy</button><button class="cp-prompt-btn">Copy as prompt</button><button class="cp-close">Close</button></div>';
document.body.appendChild(d);
d.querySelector('.cp-close').onclick=function(){d.remove()};
d.querySelector('.cp-copy-btn').onclick=function(){navigator.clipboard.writeText(content);d.querySelector('.cp-copy-btn').textContent='Copied!';setTimeout(function(){d.querySelector('.cp-copy-btn').textContent='Copy'},1500)};
d.querySelector('.cp-prompt-btn').onclick=function(){var p='Continuing from previous session. Here is the context:\n\n<summary>\n'+content+'\n</summary>\n\nPlease acknowledge you have this context and wait for my next instruction.';navigator.clipboard.writeText(p);d.querySelector('.cp-prompt-btn').textContent='Copied!';setTimeout(function(){d.querySelector('.cp-prompt-btn').textContent='Copy as prompt'},1500)};
d.onclick=function(e){if(e.target===d)d.remove()}}

function doSum(){
var c=extract();if(!c||c.length<80){modal('Not enough content','Need at least a few messages in the chat. Keep chatting first.');return}
var s=sum(c);var store=JSON.parse(localStorage.getItem('gm_'+STORE)||'[]');store.push({date:new Date().toISOString(),summary:s});if(store.length>20)store.shift();localStorage.setItem('gm_'+STORE,JSON.stringify(store));modal('Chat Summary',s);badge()}

function hist(){
var store=JSON.parse(localStorage.getItem('gm_'+STORE)||'[]');if(!store.length){modal('History empty','No saved summaries yet.');return}
var lst=store.map(function(it,i){return(i+1)+'. ['+it.date.slice(0,16).replace('T',' ')+']\n'+it.summary.slice(0,300)+(it.summary.length>300?'...':'')}).join('\n\n---\n\n');
var d=document.createElement('div');d.className='cp-sum-modal';
var btns='';store.forEach(function(_,i){btns+='<button class="cp-hist-btn" data-idx="'+i+'">Load #'+(i+1)+'</button>'});
d.innerHTML='<div class="cp-sum-modal-box"><h3>Saved Summaries ('+store.length+')</h3><pre>'+esc(lst)+'</pre>'+btns+'<button class="cp-hist-del">Delete all</button><button class="cp-close">Close</button></div>';
document.body.appendChild(d);
d.querySelector('.cp-close').onclick=function(){d.remove()};
d.querySelector('.cp-hist-del').onclick=function(){if(confirm('Delete all?')){localStorage.removeItem('gm_'+STORE);d.remove();badge()}};
d.querySelectorAll('.cp-hist-btn').forEach(function(b){
b.onclick=function(){var it=store[parseInt(b.dataset.idx)];modal('Summary #'+(parseInt(b.dataset.idx)+1),it.summary)}});
d.onclick=function(e){if(e.target===d)d.remove()}}

function badge(){
var b=document.getElementById('cp-sum-badge');if(!b){b=document.createElement('div');b.id='cp-sum-badge';b.className='cp-sum-badge';document.body.appendChild(b)}
var store=JSON.parse(localStorage.getItem('gm_'+STORE)||'[]');b.textContent=store.length?store.length+' summaries':'';b.style.display=store.length?'':'none'}

var btn=document.createElement('button');btn.id='cp-sum-btn';btn.className='cp-sum-btn';btn.textContent='Summarize';
btn.onclick=doSum;btn.oncontextmenu=function(e){e.preventDefault();hist()};
document.body.appendChild(btn);badge();
})();
