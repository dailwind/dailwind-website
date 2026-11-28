"""Build a static journals from articles/uploads. Python standard library only."""
from pathlib import Path
from html import escape
from urllib.parse import quote,urlsplit
from datetime import date
import argparse,hashlib,json,re,shutil,unicodedata,xml.etree.ElementTree as ET

def inline(text):
    # Escape raw HTML first. Only explicitly safe link protocols are emitted.
    pattern=re.compile(r'\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`')
    out=[];last=0
    for m in pattern.finditer(text):
        out.append(escape(text[last:m.start()]));last=m.end()
        if m[1] is not None:
            target=m[2];u=urlsplit(target)
            if u.scheme in {'https','http','mailto'} and (u.netloc or u.scheme=='mailto'):
                out.append('<a href="'+escape(target,quote=True)+'" rel="noopener noreferrer">'+escape(m[1])+'</a>')
            else:out.append(escape(m[0]))
        elif m[3] is not None:out.append('<strong>'+escape(m[3])+'</strong>')
        else:out.append('<code>'+escape(m[4])+'</code>')
    out.append(escape(text[last:]));return ''.join(out)

def markdown(text,plain=False):
    if plain:return ''.join('<p>'+escape(p).replace('\n','<br>')+'</p>' for p in re.split(r'\n\s*\n',text.strip()) if p.strip())
    out=[];paragraph=[];items=[];list_type=None;fence=False;code=[];quotation=[]
    def flush_p():
        if paragraph:out.append('<p>'+inline(' '.join(paragraph))+'</p>');paragraph.clear()
    def flush_quote():
        if quotation:out.append('<blockquote><p>'+'<br>'.join(inline(q) for q in quotation)+'</p></blockquote>');quotation.clear()
    def flush_list():
        nonlocal list_type
        if items:out.append('<'+list_type+'>'+''.join('<li>'+inline(v)+'</li>' for v in items)+'</'+list_type+'>');items.clear()
        list_type=None
    for line in text.splitlines()+['']:
        if line.startswith('```'):
            flush_p();flush_list();flush_quote()
            if fence:out.append('<pre><code>'+escape('\n'.join(code))+'</code></pre>');code=[]
            fence=not fence;continue
        if fence:code.append(line);continue
        if not line.strip():flush_p();flush_list();flush_quote();continue
        if line.strip() in {'---','***','___'}:
            flush_p();flush_list();flush_quote();out.append('<hr>');continue
        if not (line.startswith('> ') or line.strip()=='>'):flush_quote()
        h=re.match(r'^(#{1,6})\s+(.+)',line)
        li=re.match(r'^\s*(?:([-*])|\d+[.)])\s+(.+)',line)
        if h:
            flush_p();flush_list();level=min(6,len(h[1])+1);out.append(f'<h{level}>'+inline(h[2])+f'</h{level}>')
        elif li:
            flush_p();kind='ul' if li[1] else 'ol'
            if list_type and list_type!=kind:flush_list()
            list_type=kind;items.append(li[2])
        elif line.startswith('> ') or line.strip()=='>':
            flush_p();flush_list();quotation.append(line[2:] if line.startswith('> ') else '')
        else:flush_list();paragraph.append(line.strip())
    if code:out.append('<pre><code>'+escape('\n'.join(code))+'</code></pre>')
    return '\n'.join(out)

def metadata(path):
    data={};text=''
    if path.suffix.lower()!='.pdf':
        text=path.read_text(encoding='utf-8-sig')
        if text.startswith('---\n'):
            end=text.find('\n---',4)
            if end<0:raise ValueError(f'{path.name}: front matter needs a closing --- line.')
            front=text[4:end];text=text[end+4:].lstrip('\r\n')
            for line in front.splitlines():
                if ':' not in line or not line.strip() or line.lstrip().startswith('#'):continue
                key,val=line.split(':',1);data[key.strip()]=val.strip().strip('"\'')
    side=path.with_suffix('.json')
    if side.is_symlink():raise ValueError('Article metadata must not be a symlink.')
    if side.exists():
        if side.stat().st_size>1024*1024:raise ValueError('Article metadata exceeds 1 MB.')
        extra=json.loads(side.read_text(encoding='utf-8-sig'))
        if not isinstance(extra,dict):raise ValueError(f'{side.name}: metadata must be a JSON object.')
        data.update(extra)
    for key in ('title','author','date','summary','category','original_title','original_author','translation_note','editorial_note'):
        if key in data and not isinstance(data[key],str):raise ValueError(f'{path.name}: {key} must be text in quotes.')
    name=re.sub(r'^\d{4}-\d{2}-\d{2}[-_ ]*','',path.stem).replace('_',' ').replace('-',' ').strip()
    title=data.get('title') or name or path.stem
    first_heading=re.search(r'^#\s+(.+)$',text,re.M)
    if not data.get('title') and first_heading:title=first_heading[1].strip();text=text[:first_heading.start()]+text[first_heading.end():]
    when=data.get('date','').strip()
    if not when and re.match(r'^\d{4}-\d{2}-\d{2}',path.stem):when=path.stem[:10]
    if when:
        try:date.fromisoformat(when)
        except ValueError:raise ValueError(f'{path.name}: date must use YYYY-MM-DD.')
    result={'title':title[:250],'author':data.get('author','').strip()[:200],'date':when,'summary':data.get('summary','').strip()[:600],'category':data.get('category','Shared reading').strip()[:100],'format':path.suffix.lower()[1:]}
    for key in ('original_title','original_author','translation_note','editorial_note'):
        if data.get(key):result[key]=data[key].strip()[:1200]
    if isinstance(data.get('section'),str) and data['section'].strip():result['section']=data['section'].strip().casefold()[:40]
    return result,text

def slug_for(path):
    name=unicodedata.normalize('NFKD',path.stem).encode('ascii','ignore').decode().lower()
    slug=re.sub(r'[^a-z0-9]+','-',name).strip('-')[:90]
    return (slug or 'article')+'-'+hashlib.sha256(path.name.encode()).hexdigest()[:8]

def page_title(meta):
    # One pattern for every article: "Title by Author: Category | Dailwind Journals",
    # dropping the author, then the category, to stay near 60 characters. The brand is always kept.
    title=meta['title'];author=meta.get('author','');category=meta.get('category','')
    category=' '.join(w[:1].upper()+w[1:] for w in category.split())
    brand=' | Dailwind Journals'
    options=[title+' by '+author+': '+category+brand if author and category else '',title+': '+category+brand if category else '',title+brand]
    return next((o for o in options if o and len(o)<=62),title+brand)

def meta_description(meta,summary):
    if len(summary)>=120:return summary
    extra=(' By '+meta['author']+',' if meta.get('author') else '')+' free to read in the Dailwind Journals.'
    return summary+extra if len(summary+extra)<=165 else summary

# ---- Reading Room v2 (Nov 2026, "News Hub" style): covers, avatars and cards ----
PALETTES=[('#dff3e4','#7cc79a','#1f7a4d'),('#fde7ef','#f29bbd','#b03a6f'),('#e5edff','#93aef7','#2d55c4'),('#fff1d6','#f6c56b','#a5670c'),('#efe6ff','#b9a0f5','#6a43c9'),('#dcf5f5','#7fd3d3','#16787a')]
def _hash(text):return int(hashlib.sha256(text.encode()).hexdigest()[:8],16)
CAT_PALETTE=(('poe',1),('fiction',3),('story',3),('education',2),('research',4),('essay',5),('app',0),('teach',0))
def palette(cat):
    c=(cat or 'reading').casefold()
    for key,i in CAT_PALETTE:
        if key in c:return PALETTES[i]
    return PALETTES[_hash(c)%len(PALETTES)]
def glyph(item):
    c=(item.get('category') or '').casefold()
    if item.get('format')=='pdf':return 'PDF'
    if 'poe' in c:return '\u275d'
    if 'fiction' in c or 'story' in c:return '\u00a7'
    return '\u00b6'
def cover(item,cls='rh-cover',up='../../'):
    a,b,c=palette(item.get('category'))
    img=('<img class="rh-cover-img" src="'+up+escape(item['cover'],quote=True)+'" alt="" decoding="async">') if item.get('cover') else ''
    if img and 'rh-cover-hero' in cls:img+='<img class="rh-cover-book" src="'+up+escape(item['cover'],quote=True)+'" alt="" decoding="async">'
    return ('<div class="'+cls+(' has-img' if img else '')+'" style="--c1:'+a+';--c2:'+b+';--c3:'+c+'" aria-hidden="true">'+img+'<i class="rh-cover-orb"></i><i class="rh-cover-orb o2"></i>'
            '<span class="rh-cover-glyph">'+glyph(item)+'</span><span class="rh-cover-cat">'+escape(item.get('category') or 'Reading')+'</span>'
            '<span class="rh-cover-title">'+escape(item['title'])+'</span></div>')
def initials(name):
    parts=[w for w in re.split(r'\s+',name or '') if w[:1].isalpha()]
    return ((parts[0][0]+(parts[-1][0] if len(parts)>1 else '')) if parts else 'D').upper()
def avatar(item):
    a,b,c=palette(item.get('author') or 'Dailwind')
    return '<span class="rh-av" style="--c2:'+b+';--c3:'+c+'" aria-hidden="true">'+escape(initials(item.get('author')))+'</span>'
def nice_date(when):
    try:d=date.fromisoformat(when);return d.strftime('%d %b %Y').lstrip('0')
    except Exception:return ''
def reading(item):return 'PDF' if item.get('format')=='pdf' else str(item.get('minutes') or 1)+' min read'
def head(item,url,tag='h3'):
    when=item.get('date') or ''
    return ('<header class="rh-card-head">'+avatar(item)+'<div class="rh-who"><b>'+escape(item.get('author') or 'Dailwind')+'</b>'
            +('<time datetime="'+escape(when,quote=True)+'" data-rh-ago>'+nice_date(when)+'</time>' if when else '<span>Dailwind Journals</span>')+'</div>'
            '<a class="rh-circle rh-go" href="'+url+'" tabindex="-1" aria-hidden="true"></a></header>'
            '<'+tag+' class="rh-title"><a href="'+url+'">'+escape(item['title'])+'</a></'+tag+'>')
def card(item):
    url=escape(item['url'],quote=True);fmt=item['format']
    search=escape(' '.join([item.get(k,'') for k in ('title','author','summary','category','original_title','original_author')]).casefold(),quote=True)
    return ('<article class="rh-card" data-article-row data-format="'+fmt+'" data-cat="'+escape((item.get('category') or '').casefold(),quote=True)+'" data-search="'+search+'">'
            +head(item,url)+'<a class="rh-cover-link" href="'+url+'" tabindex="-1" aria-hidden="true">'+cover(item)+'</a>'
            '<p class="rh-sum">'+escape(item.get('summary') or '')+'</p>'
            '<footer class="rh-foot"><span class="rh-chip rh-time">'+reading(item)+'</span><span class="rh-chip">'+escape(item.get('category') or 'Reading')+'</span>'
            '<button class="rh-circle rh-share" type="button" data-share="'+url+'" data-title="'+escape(item['title'],quote=True)+'" aria-label="Share '+escape(item['title'],quote=True)+'"></button></footer></article>')
def deck_card(item,i):
    url=escape(item['url'],quote=True)
    return ('<article class="rh-dcard'+(' is-front' if i==0 else '')+'" data-rh-card="'+str(i)+'">'+head(item,url)
            +'<a class="rh-cover-link" href="'+url+'" tabindex="-1" aria-hidden="true">'+cover(item)+'</a>'
            '<footer class="rh-foot"><span class="rh-chip rh-time">'+reading(item)+'</span><span class="rh-chip">'+escape(item.get('category') or 'Reading')+'</span>'
            '<button class="rh-circle rh-share" type="button" data-share="'+url+'" data-title="'+escape(item['title'],quote=True)+'" aria-label="Share '+escape(item['title'],quote=True)+'"></button></footer></article>')
def latest_row(item):
    url=escape(item['url'],quote=True)
    return ('<a class="rh-mini" href="'+url+'">'+cover(item,'rh-cover rh-cover-sm')+'<span><b>'+escape(item['title'])+'</b><small>'+escape(item.get('author') or 'Dailwind')+' · '+reading(item)+'</small></span></a>')

MOVED='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' \'wasm-unsafe-eval\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\'; media-src \'self\' blob:; connect-src \'self\'; worker-src \'self\'; frame-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><meta name="referrer" content="strict-origin-when-cross-origin"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, follow"><meta http-equiv="refresh" content="0;url=journals/"><title>Moved: Dailwind Journals | Dailwind App Studio</title><meta name="description" content="This page has moved to Dailwind Journals on Dailwind App Studio."><link rel="canonical" href="https://dailwind.com/journals/"><script src="assets/redirect.js"></script></head><body><main><h1>This page has moved</h1><p><a href="journals/">Continue to Dailwind Journals</a></p></main></body></html>\n'
def moved(url,canonical,name,up):
    return (MOVED.replace('url=journals/','url='+url).replace('href="https://dailwind.com/journals/"','href="'+escape(canonical,quote=True)+'"')
            .replace('src="assets/redirect.js"','src="'+up+'assets/redirect.js"').replace('href="journals/"','href="'+escape(url,quote=True)+'"')
            .replace('Moved: Dailwind Journals','Moved: '+escape(name)).replace('moved to Dailwind Journals','moved to '+escape(name)+' in Dailwind Journals'))

# ---- Dailwind Journals library (Nov 2026): a room with a shelf of books, like a reading app ----
SECTIONS=[('all','Library'),('poetry','Poetry'),('fiction','Fiction'),('essays','Essays & Letters'),('research','Research Papers'),('reviews','Reviews'),('interviews','Interviews'),('art','Art & Photography'),('books','Books')]
def section_of(item):
    s=(item.get('section') or '').casefold()
    if s in dict(SECTIONS):return s
    c=(item.get('category') or '').casefold()
    for keys,sec in ((('poe','verse'),'poetry'),(('fiction','story','novel'),'fiction'),(('interview','conversation'),'interviews'),(('art','photo','illustration'),'art'),(('review','app'),'reviews'),(('research','paper','study','corpus','linguistic'),'research'),(('book','excerpt','chapter'),'books')):
        if any(k in c for k in keys):return sec
    return 'essays'
SPINES=[('#151515','#f3efe6','jl-f-didone'),('#f3eee4','#1b1b1b','jl-f-caps'),('#c4353c','#fbe8cf','jl-f-cond'),('#1e2a46','#e8c56a','jl-f-serif'),('#fbfaf6','#151515','jl-f-black'),('#d8a224','#1c1c1c','jl-f-cond'),('#2e4a3b','#efe6d3','jl-f-serif'),('#5b2a4a','#f6dfe8','jl-f-didone')]
def jl_book(item,i):
    url=escape(item['url'],quote=True);bg,ink,font=SPINES[i%len(SPINES)]
    w=(56,48,62,52,66,50,58,54)[i%8];h=(34,36.5,32.5,35,33,37,34.5,35.5)[i%8]
    search=escape(' '.join([item.get(k,'') for k in ('title','author','summary','category','original_title','original_author')]).casefold(),quote=True)
    img=('<img src="../'+escape(item['cover'],quote=True)+'" alt="" loading="lazy" decoding="async">') if item.get('cover') else '<i class="jl-cover-art" style="--c1:'+palette(item.get('category'))[0]+';--c2:'+palette(item.get('category'))[1]+'"></i>'
    return ('<article class="jl-book" data-jl-book data-article-row data-section="'+section_of(item)+'" data-format="'+item['format']+'" data-search="'+search+'" data-author="'+escape(item.get('author') or 'Dailwind',quote=True)+'" data-title="'+escape(item['title'],quote=True)+'" data-url="'+url+'" data-initials="'+escape(initials(item.get('author')),quote=True)+'" style="--spine:'+bg+';--ink:'+ink+';--w:'+str(w)+';--h:'+str(h)+';--i:'+str(i)+'">'
            '<button class="jl-spine '+font+'" type="button" aria-label="Take out '+escape(item['title'],quote=True)+'"><span class="jl-spine-title">'+escape(item['title'])+'</span><span class="jl-spine-author">'+escape(item.get('author') or 'Dailwind')+'</span><i class="jl-spine-mark" aria-hidden="true">D</i></button>'
            '<a class="jl-cover" href="'+url+'">'+img+'<span class="jl-cover-shade" aria-hidden="true"></span><span class="jl-cover-kicker">'+escape(dict(SECTIONS)[section_of(item)])+'</span><b class="jl-cover-title">'+escape(item['title'])+'</b><span class="jl-cover-author">'+escape(item.get('author') or 'Dailwind')+'</span><span class="jl-cover-pub">DAILWIND JOURNALS</span></a></article>')
def jl_row(item):
    url=escape(item['url'],quote=True)
    img=('<img src="../'+escape(item['cover'],quote=True)+'" alt="" loading="lazy" decoding="async" width="64" height="96">') if item.get('cover') else '<i class="jl-cover-art" style="--c1:'+palette(item.get('category'))[0]+';--c2:'+palette(item.get('category'))[1]+'"></i>'
    return ('<a class="jl-row" href="'+url+'" data-jl-row data-section="'+section_of(item)+'">'+img+'<span><small>'+escape(dict(SECTIONS)[section_of(item)])+' · '+reading(item)+'</small><b>'+escape(item['title'])+'</b><em>'+escape(item.get('author') or 'Dailwind')+'</em><span class="jl-row-sum">'+escape(item.get('summary') or '')+'</span></span></a>')
def jl_nav(entries):
    counts={k:0 for k,_ in SECTIONS}
    for e in entries:counts[section_of(e)]+=1
    counts['all']=len(entries)
    return ''.join('<button class="jl-nav-item'+(' is-on' if k=='all' else '')+'" type="button" data-jl-section="'+k+'" aria-pressed="'+('true' if k=='all' else 'false')+'"><i class="jl-ic jl-ic-'+k+'" aria-hidden="true"></i><span>'+escape(n)+'</span><em>'+str(counts[k])+'</em></button>' for k,n in SECTIONS)

def build(site,template):
    source=site/'journals/uploads';read=site/'journals/read';source.mkdir(parents=True,exist_ok=True)
    shell=template.read_text();entries=[];pages=[]
    for path in sorted(source.iterdir()):
        if path.is_symlink():raise ValueError('Article sources must be ordinary files, not links.')
        if not path.is_file() or path.name.startswith('.') or path.suffix.lower() not in {'.md','.txt','.pdf'}:continue
        if path.stat().st_size>(50*1024*1024 if path.suffix.lower()=='.pdf' else 5*1024*1024):raise ValueError('Article exceeds publishing size limit: '+path.name)
        meta,text=metadata(path);slug=slug_for(path);meta['slug']=slug;meta['url']='read/'+slug+'.html';meta['file']='uploads/'+quote(path.name)
        if (site/'assets/journals'/(path.stem+'.avif')).exists():meta['cover']='assets/journals/'+path.stem+'.avif'
        meta['section']=section_of(meta)
        if path.suffix.lower()=='.pdf':
            with path.open('rb') as f:
                if not f.read(1024).lstrip().startswith(b'%PDF-'):raise ValueError(f'{path.name} is not a PDF. Export it as PDF first.')
            body='<div class="pdf-note"><span class="pdf-label">PDF DOCUMENT</span><p>This article is available as a PDF. Open it in your browser or download a copy.</p><div class="button-row"><a class="button" href="../'+escape(meta['file'],quote=True)+'">Open PDF ↗</a><a class="underlink" href="../'+escape(meta['file'],quote=True)+'" download>Download PDF</a></div><p class="small-text">'+f'{path.stat().st_size/1024/1024:.1f} MB'+'</p></div>'
        else:body=markdown(text,path.suffix.lower()=='.txt');meta['minutes']=max(1,round(len(re.findall(r"\w+",text))/200))
        notices=[]
        if meta.get('translation_note'):
            original=''
            if meta.get('original_title'):original='<p>Original title: <bdi lang="ur" dir="rtl">'+escape(meta['original_title'])+'</bdi></p>'
            if meta.get('original_author'):original+='<p>Original byline: <bdi lang="ur" dir="rtl">'+escape(meta['original_author'])+'</bdi></p>'
            notices.append('<aside class="translation-note" aria-label="Translation details"><p>'+escape(meta['translation_note'])+'</p>'+original+'</aside>')
        if meta.get('editorial_note'):notices.append('<aside class="translation-note" aria-label="Editorial note"><p>'+escape(meta['editorial_note'])+'</p></aside>')
        if meta['category'].casefold() in {'poetry','poem','poems'}:body='<div class="poem-body">'+body+'</div>'
        body=''.join(notices)+body
        byline=' · '.join(filter(None,[escape(meta['author']),escape(meta['date']),{'md':'Online reading','txt':'Text','pdf':'PDF'}[meta['format']]]))
        summary=meta['summary'] or ('A shared PDF document.' if meta['format']=='pdf' else 'An article from Dailwind Journals.')
        mapping={'__ARTICLE_PAGE_TITLE__':escape(page_title(meta),quote=True),'__ARTICLE_META_DESCRIPTION__':escape(meta_description(meta,summary),quote=True),'__ARTICLE_TITLE__':escape(meta['title'],quote=True),'__ARTICLE_DESCRIPTION__':escape(meta['summary'] or ('A shared PDF document.' if meta['format']=='pdf' else 'An article from Dailwind Journals.'),quote=True),'__ARTICLE_CATEGORY__':escape(meta['category']),'__ARTICLE_BYLINE__':byline,'__ARTICLE_SLUG__':slug,'__ARTICLE_BODY__':body,'__ARTICLE_COVER__':cover(meta,'rh-cover rh-cover-hero'),'__ARTICLE_AVATAR__':avatar(meta),'__ARTICLE_AUTHOR__':escape(meta['author'] or 'Dailwind'),'__ARTICLE_DATE__':escape(meta['date'],quote=True),'__ARTICLE_DATE_TEXT__':nice_date(meta['date']) or 'Dailwind Journals','__ARTICLE_READING__':reading(meta),'__ARTICLE_URL__':escape(meta['url'],quote=True)}
        page=re.sub(r'__ARTICLE_(?:PAGE_TITLE|META_DESCRIPTION|TITLE|DESCRIPTION|CATEGORY|BYLINE|SLUG|BODY|COVER|AVATAR|AUTHOR|DATE_TEXT|DATE|READING|URL)__',lambda m:mapping[m[0]],shell)
        pages.append((slug+'.html',page));entries.append(meta)
    entries.sort(key=lambda e:(e['date'],e['title'].casefold()),reverse=True)
    # Commit generated files only once every input has validated.
    if read.exists():shutil.rmtree(read)
    read.mkdir(parents=True)
    for name,html in pages:(read/name).write_text(html)
    # Old addresses (/articles/...) keep working: small "moved" pages that forward to /journals/.
    old=site/'articles'
    if old.exists():shutil.rmtree(old)
    (old/'read').mkdir(parents=True)
    (old/'index.html').write_text(moved('../journals/','https://dailwind.com/journals/','Dailwind Journals','../'))
    for meta in entries:(old/'read'/(meta['slug']+'.html')).write_text(moved('../../journals/'+meta['url'],'https://dailwind.com/journals/'+meta['url'],meta['title'],'../../'))
    rows=[jl_row(item) for item in entries]
    books=''.join(jl_book(item,i) for i,item in enumerate(entries))
    writers=len({(e.get('author') or '').casefold() for e in entries})
    minutes=sum((e.get('minutes') or 3) for e in entries)
    stats='<b data-jl-pieces>'+str(len(entries))+'</b> pieces · <b>'+str(writers)+'</b> writers · <b>'+str(minutes)+'</b> min of reading'
    cats=[]
    for item in entries:
        c=item.get('category') or ''
        if c and c.casefold() not in [x.casefold() for x in cats]:cats.append(c)
    pills='<button class="rh-pill is-on" type="button" data-rh-cat="all" aria-pressed="true">All</button>'+''.join('<button class="rh-pill" type="button" data-rh-cat="'+escape(c.casefold(),quote=True)+'" aria-pressed="false">'+escape(c)+'</button>' for c in cats)
    if any(i['format']=='pdf' for i in entries):pills+='<button class="rh-pill" type="button" data-rh-cat="pdf" aria-pressed="false">PDF</button>'
    featured=''.join(deck_card(item,i) for i,item in enumerate(entries[:3]))
    latest=''.join(latest_row(item) for item in entries[:5])
    empty='<div class="articles-empty"><span class="empty-mark" aria-hidden="true">¶</span><h2>Dailwind Journals is open.</h2><p>New articles will be collected here as they are shared. Come back for writing on language, education and research.</p></div>'
    index=site/'journals/index.html';html=index.read_text();html=re.sub(r'<!-- ARTICLE_LIST_START -->.*?<!-- ARTICLE_LIST_END -->',lambda m:'<!-- ARTICLE_LIST_START -->'+(''.join(rows) or empty)+'<!-- ARTICLE_LIST_END -->',html,flags=re.S)
    for key,val in (('BOOKS',books),('NAV',jl_nav(entries)),('STATS',stats)):
        html=re.sub(r'<!-- JL_'+key+r'_START -->.*?<!-- JL_'+key+r'_END -->',lambda m:'<!-- JL_'+key+'_START -->'+val+'<!-- JL_'+key+'_END -->',html,flags=re.S)
    html=re.sub(r'(<p id="article-count"[^>]*>).*?(</p>)',lambda m:m[1]+str(len(entries))+(' piece' if len(entries)==1 else ' pieces')+m[2],html)
    index.write_text(html);(site/'journals/catalog.json').write_text(json.dumps(entries,indent=2,ensure_ascii=False)+'\n')
    sitemap=site/'sitemap.xml'
    if sitemap.exists():
        ns={'m':'http://www.sitemaps.org/schemas/sitemap/0.9'};ET.register_namespace('',ns['m']);tree=ET.parse(sitemap);root=tree.getroot();base=None
        for node in list(root):
            loc=node.find('m:loc',ns)
            if loc is None:continue
            if base is None:base=loc.text.split('/journals/')[0] if '/journals/' in loc.text else urlsplit(loc.text).scheme+'://'+urlsplit(loc.text).netloc
            if '/journals/read/' in loc.text:root.remove(node)
        for entry in entries:
            node=ET.SubElement(root,'{'+ns['m']+'}url');ET.SubElement(node,'{'+ns['m']+'}loc').text=(base or 'https://dailwind.com')+'/journals/'+entry['url']
            if re.fullmatch(r'\d{4}-\d{2}-\d{2}',entry.get('date') or ''):ET.SubElement(node,'{'+ns['m']+'}lastmod').text=entry['date']
        tree.write(sitemap,encoding='unicode',xml_declaration=True)
    print(f'Articles built: {len(entries)}; no manual catalog editing required.')
    return entries

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parent.parent);parser.add_argument('--template',type=Path,default=Path(__file__).resolve().parent/'article-template.html');args=parser.parse_args();build(args.site.resolve(),args.template.resolve())
