'use strict';
// Dailwind Topic Modeling Lab: LDA topics (collapsed Gibbs sampling in the research-desk worker), topic cards, document shares, CSV/JSON export.
(()=>{const D=globalThis.DailwindDesk,{$,el}=D;
const COLORS=['#b45309','#2563eb','#16a34a','#db2777','#7c3aed','#0891b2','#dc2626','#ca8a04','#4f46e5','#059669','#ea580c','#9333ea'];
const col=i=>COLORS[i%COLORS.length];
const PAGE=50;let last=null,names=[],byRel=false,page=0,filter=0;
const S=[
['Classroom feedback','Teachers gave students written feedback after every essay. Students said the comments on structure and argument helped them revise. Several learners asked for feedback during class instead of after grading. The teacher now meets each student for five minutes to discuss the next draft.'],
['Exam preparation','Students prepared for the final exam with past papers and group study. The teacher explained the marking scheme and showed sample answers. Learners who practised timed writing felt calmer in the exam hall. Revision classes before the exam were full every week.'],
['Online lessons','During online lessons many students kept their cameras off. Teachers used short quizzes and breakout rooms to keep learners active. Slow internet made video lessons difficult for students in villages. The school later recorded each lesson so students could watch it again.'],
['Reading habits','The library started a reading club for students. Learners chose novels and short stories and discussed them every Friday. Teachers noticed that students who read more wrote longer essays with richer vocabulary. The club now has a waiting list.'],
['Teacher training','New teachers attended a workshop on classroom management and lesson planning. Trainers modelled how to give clear instructions and check understanding. Teachers practised feedback with each other before using it in class. Most said the training changed how they plan lessons.'],
['Student motivation','Students were more motivated when lessons connected to their own lives. Teachers asked learners to choose essay topics and set their own goals. Small rewards and public praise helped younger students. Older students valued honest feedback more than grades.'],
['Heavy rain','Heavy rain flooded low streets across the city for three days. Rivers rose above the danger mark and water entered homes near the bank. Farmers lost crops in the flooded fields. Climate scientists linked the stronger monsoon to rising temperatures.'],
['Heatwave','A long heatwave pushed temperatures above forty-five degrees. Electricity demand rose as families ran fans and air conditioners. Doctors warned older people to stay indoors and drink water. Experts said climate change makes such heat more frequent.'],
['Glaciers','Glaciers in the northern mountains are melting faster than before. Lakes formed by melting ice can burst and flood valleys below. Scientists measure the ice every summer and report the loss in metres. Warmer temperatures and less snowfall speed up the melting.'],
['Tree planting','Volunteers planted thousands of trees along the river bank. Trees reduce flood risk, cool the city and store carbon. The forest department will water the young trees through the dry season. Schools joined the campaign and each class adopted a row of trees.'],
['Air pollution','Smog covered the city every winter morning. Crop burning, traffic and factories add smoke and dust to the air. Hospitals reported more patients with asthma and breathing problems. The government closed schools on the worst pollution days.'],
['Water shortage','Water levels in the dams fell after a dry winter with little rain. Farmers worried about watering their crops in spring. The city rationed tap water and asked families to save every drop. Experts called for better canals and less wasted water.'],
['Clinic visit','Patients waited for hours at the public clinic to see a doctor. Nurses checked blood pressure and weight before each consultation. Many patients came with fever, cough or diabetes. The hospital plans to add more doctors in the evening.'],
['Vaccination drive','Health workers went door to door to vaccinate children against measles. Parents received a card showing the date of the next dose. Doctors explained that vaccines protect the whole community. The campaign reached more than ninety percent of children.'],
['Diabetes care','Diabetes is rising among adults who eat more sugar and exercise less. Doctors advise patients to test blood sugar, walk daily and take medicine on time. Nurses teach families how to cook healthier meals. Regular check-ups prevent serious complications.'],
['Mental health','More young people now speak about stress, anxiety and sleep problems. Counsellors at the hospital offer free sessions for students. Doctors say exercise, sleep and talking to family help recovery. Patients should seek care early rather than wait.'],
['Hospital nurses','Nurses at the hospital worked long shifts with too few staff. They care for patients, give medicine and support doctors in emergencies. The health department promised to hire more nurses next year. Patients praised their patience and kindness.'],
['Healthy eating','Doctors recommend more vegetables, fruit and water in the daily diet. Fried food and sugary drinks raise the risk of heart disease and diabetes. Schools added fruit to the lunch menu. Patients who changed their diet reported more energy.'],
['Inflation','Prices of flour, sugar and fuel rose again this month. Inflation reduced what families can buy with the same income. The central bank raised the interest rate to slow rising prices. Shopkeepers said customers now buy smaller amounts.'],
['Small business','A small business owner opened a bakery with a bank loan. High interest and rising rent made the first year difficult. Sales grew after she began selling online. She now employs six workers from the neighbourhood.'],
['Currency','The rupee lost value against the dollar this quarter. Imported goods such as fuel and medicine became more expensive. Exporters gained because their products became cheaper abroad. The finance ministry promised steps to stabilise the market.'],
['Jobs report','The jobs report showed rising unemployment among young graduates. Companies hired fewer workers as costs and interest rates increased. Economists said skills training could help graduates find work. The government announced a new internship programme.'],
['Stock market','The stock market fell sharply after the budget announcement. Investors sold shares in banks and energy companies. Analysts expect the market to recover if inflation and interest rates fall. Small investors were advised not to panic.'],
['Household budget','Families now plan their monthly budget more carefully. Rent, electricity bills and school fees take most of the income. Many households cut spending on clothes and eating out. Some started saving a small amount in the bank every month.']];
const sample=S.map(([t,x])=>'### '+t+'\n'+x).join('\n\n');
const pct=v=>(v*100).toFixed(v>=0.1?0:1)+'%';
const nameOf=i=>(names[i]||'').trim()||('Topic '+(i+1));
function opts(){const n=id=>+$(id).value;return{mode:$('tm-mode').value,size:n('tm-size')||300,k:n('tm-k')||6,iters:n('tm-iters')||500,seed:n('tm-seed')||7,minDf:Math.max(1,n('tm-mindf')||1),maxDfPct:Math.min(100,Math.max(10,n('tm-maxdf')||80)),useStop:$('tm-usestop').checked,stop:$('tm-stop').value.split(/[,;\n]+/).map(s=>s.trim().toLowerCase()).filter(Boolean)};}
function syncMode(){const c=$('tm-mode').value==='chunks';$('tm-size').disabled=!c;$('tm-size').closest('.desk-field').style.opacity=c?'':'.55';}
function drawTopics(){const r=last;if(!r)return;const host=$('tm-topics');host.replaceChildren();const share=$('tm-share');share.replaceChildren();
r.topics.forEach((t,i)=>{const b=el('i');b.style.width=(t.share*100)+'%';b.style.background=col(i);b.title=nameOf(i)+': '+pct(t.share);share.append(b);
const card=el('article',null,'tm-card');const hd=el('header');const badge=el('b',String(t.id));badge.style.background=col(i);
const inp=el('input');inp.type='text';inp.value=names[i]||'';inp.placeholder=t.label;inp.setAttribute('aria-label','Name for topic '+t.id);inp.addEventListener('input',()=>{names[i]=inp.value;share.children[i].title=nameOf(i)+': '+pct(t.share);fillFilter();drawDocs();});
hd.append(badge,inp);const meta=el('p',null,'tm-meta');meta.append(el('span',pct(t.share)+' of the corpus'),el('span','coherence '+t.coherence.toFixed(2)));
const list=el('ol');const words=(byRel?t.rel:t.words).slice(0,12);const max=Math.max(...words.map(w=>w[1]));
words.forEach(([w,p])=>{const li=el('li');const s=el('span',w);s.style.setProperty('--w',(p/max*100)+'%');s.style.setProperty('--c',col(i));li.append(s,el('small',(p*100).toFixed(1)+'%'));list.append(li);});
card.append(hd,meta,list);host.append(card);});}
function fillFilter(){const f=$('tm-docfilter'),v=f.value;f.replaceChildren(el('option','Any topic'));f.firstChild.value='0';last.topics.forEach((t,i)=>{const o=el('option',t.id+'. '+nameOf(i));o.value=String(t.id);f.append(o);});f.value=v;}
function drawDocs(){const r=last;if(!r)return;const rows=r.docs.map((d,i)=>({d,i})).filter(x=>!filter||x.d.top===filter);
const p=D.pager('tm-pager',rows.length,PAGE,page,to=>{page=to;drawDocs();});const slice=rows.slice(p*PAGE,p*PAGE+PAGE);
D.table('tm-docs',['Document','Words used','Main topic',...r.topics.map((t,i)=>t.id+'. '+nameOf(i))],slice.map(({d})=>[d.name,d.tokens.toLocaleString(),d.top+'. '+nameOf(d.top-1),...d.theta.map(pct)]),{rowHeads:true,cell:(cell,c,ri,ci)=>{if(ci>=3){const v=slice[ri].d.theta[ci-3];cell.className='tm-cell'+(ci-2===slice[ri].d.top?' tm-main':'');cell.style.background='color-mix(in srgb,'+col(ci-3)+' '+Math.round(v*70)+'%,#fff)';if(v>0.55)cell.style.color='#fff';}}});}
async function run(){const value=D.value('lab-text');let res;try{if(!value.trim()){D.status('Add text first, or try the sample.');$('lab-text').focus();return;}D.checkChars(value);
D.busy(true,'lab-sample');D.status('Finding topics on this device…');res=await D.work('topics',{value,...opts()});}catch(err){if(!err.cancelled)D.status(err.message);return;}finally{D.busy(false,'lab-sample');}
last=res;names=[];page=0;filter=0;
$('lab-metrics').replaceChildren(...[['Documents',res.M.toLocaleString()],['Words modelled',res.N.toLocaleString()],['Vocabulary',res.V.toLocaleString()],['Topics',res.k],['Perplexity',Math.round(res.perplexity).toLocaleString()]].map(([k,v])=>{const d=el('div');d.append(el('strong',String(v)),el('span',k));return d;}));
$('lab-warn').textContent=res.notes.join(' ');drawTopics();fillFilter();$('tm-docfilter').value='0';drawDocs();
$('lab-results').hidden=false;D.status('Found '+res.k+' topics in '+res.M.toLocaleString()+' documents ('+res.iters+' iterations). Name each topic after reading its strongest documents.');$('lab-results').querySelector('h2').focus?.();}
const rank=rel=>{byRel=rel;$('tm-by-prob').setAttribute('aria-pressed',String(!rel));$('tm-by-rel').setAttribute('aria-pressed',String(rel));drawTopics();};
$('tm-by-prob').addEventListener('click',()=>rank(false));$('tm-by-rel').addEventListener('click',()=>rank(true));
$('tm-docfilter').addEventListener('change',e=>{filter=+e.target.value;page=0;drawDocs();});
$('tm-mode').addEventListener('change',syncMode);syncMode();
$('lab-run').addEventListener('click',run);
$('lab-sample').addEventListener('click',()=>{D.release('lab-text');$('lab-text').value=sample;$('tm-mode').value='headings';$('tm-k').value='4';$('tm-mindf').value='1';$('tm-iters').value='600';$('tm-seed').value='7';syncMode();run();});
$('lab-clear').addEventListener('click',()=>{D.release('lab-text');$('lab-text').value='';$('lab-results').hidden=true;last=null;D.status('Cleared. Nothing was stored.');});
$('lab-file').addEventListener('change',async e=>{try{const fs=await D.readFiles(e.target);const cur=D.value('lab-text').trim();D.hold('lab-text',(cur?cur+'\n\n':'')+fs.map(f=>'### '+f.name+'\n'+f.text.trim()).join('\n\n'));D.status('Added '+fs.length+' file(s). Press Find topics.');}catch(err){D.status(err.message);}e.target.value='';});
const words=t=>(byRel?t.rel:t.words);
$('tm-csv-topics').addEventListener('click',()=>{if(!last)return;const rows=[['topic','name','share','coherence','rank','word','probability','relevance_rank']];last.topics.forEach((t,i)=>{const rel=t.rel.map(x=>x[0]);t.words.forEach(([w,p],r)=>rows.push([t.id,nameOf(i),+t.share.toFixed(5),+t.coherence.toFixed(4),r+1,w,+p.toFixed(6),rel.indexOf(w)+1||'']));});D.download('topic-words.csv',D.toCSV(rows),'text/csv');});
$('tm-csv-docs').addEventListener('click',()=>{if(!last)return;D.download('document-topics.csv',D.toCSV([['document','words_used','main_topic',...last.topics.map((t,i)=>'T'+t.id+' '+nameOf(i))],...last.docs.map(d=>[d.name,d.tokens,d.top,...d.theta.map(v=>+v.toFixed(5))])]),'text/csv');});
$('tm-json').addEventListener('click',()=>{if(!last)return;const o={tool:'Dailwind Topic Modeling Lab',method:'LDA, collapsed Gibbs sampling',settings:{...opts(),alpha:last.alpha,beta:last.beta},documents:last.M,tokens:last.N,vocabulary:last.V,perplexity:last.perplexity,topics:last.topics.map((t,i)=>({id:t.id,name:nameOf(i),share:t.share,coherence:t.coherence,words:t.words,relevance:t.rel})),doc_topics:last.docs,notes:last.notes};D.download('topic-model.json',JSON.stringify(o,null,2),'application/json');});
})();
