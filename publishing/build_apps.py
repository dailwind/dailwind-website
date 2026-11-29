"""Render publishing/apps.json into static pages: apps/index.html and, for apps
with a "slug", a detail page apps/<slug>/index.html.

The page shell (head, header, footer) is copied from toolkits/index.html so the
logo lockup and navigation stay identical. See publishing/APPS-README.md.
"""
from pathlib import Path
from html import escape
import json,re,sys
ROOT=Path(__file__).resolve().parent.parent
TITLE='Dailwind App Store | Android Apps by Dailwind App Studio'
DESC='Browse Android apps from Dailwind App Studio, including Owl Files Saver, LinguaX Arc and MedQuiz.'
PLAY_SVG='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 2.8v18.4c0 .5.5.8.9.6L20.6 12.6c.5-.3.5-.9 0-1.2L4.9 2.2c-.4-.2-.9.1-.9.6Z"/></svg>'
STATUS={'live','coming-soon'}
e=lambda s:escape(s,quote=True)

def load(path=ROOT/'publishing/apps.json'):
    apps=json.loads(Path(path).read_text())
    for a in apps:
        for k in ('name','status','description'):
            if not isinstance(a.get(k),str) or not a[k].strip():raise ValueError('App is missing '+k+': '+repr(a))
        if a['status'] not in STATUS:raise ValueError('Unknown status: '+a['status'])
        if a.get('slug') and not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',a['slug']):raise ValueError('Invalid slug: '+a['slug'])
        url=a.get('playStoreUrl')
        if url and not re.fullmatch(r'https://play\.google\.com/store/apps/details\?id=[A-Za-z0-9._]+',url):raise ValueError('Invalid playStoreUrl: '+url)
        for k in ('icon','icon2x','learnMoreUrl'):
            v=a.get(k)
            if k=='learnMoreUrl' and a.get('slug') and v=='apps/'+a['slug']+'/':continue
            if v and (v.startswith(('/','http')) or '..' in v or not (ROOT/v).exists()):raise ValueError(k+' must be an existing site path: '+v)
        pv=a.get('privacy')
        if pv is not None:
            if not a.get('slug'):raise ValueError('privacy needs a slug: '+a['name'])
            if not (isinstance(pv,dict) and isinstance(pv.get('effective'),str) and isinstance(pv.get('sections'),list) and pv['sections']):raise ValueError('privacy needs effective and sections: '+a['name'])
        for x in a.get('screenshots',[]):
            if not (isinstance(x,dict) and (ROOT/x.get('src','')).exists() and x.get('alt')):raise ValueError('Bad screenshot: '+repr(x))
        for x in a.get('phoneShots',[]):
            if not (isinstance(x,dict) and (ROOT/x.get('src','')).exists()):raise ValueError('Bad phoneShots entry: '+repr(x))
        for k in ('details','features'):
            if k in a and not (isinstance(a[k],list) and all(isinstance(x,str) for x in a[k])):raise ValueError(k+' must be a list of strings')
    return apps

def initials(name):return ''.join(w[0] for w in name.split()[:2]).upper()

def icon_html(a,up,size=72,lazy=True):
    soon=a['status']=='coming-soon'
    if a.get('icon'):
        srcset=' srcset="'+up+e(a['icon'])+' 1x, '+up+e(a['icon2x'])+' 2x"' if a.get('icon2x') else ''
        return '<img class="app-icon" src="'+up+e(a['icon'])+'"'+srcset+' width="'+str(size)+'" height="'+str(size)+'" alt="'+e(a['name'])+' app icon"'+(' loading="lazy"' if lazy else '')+' decoding="async">'
    return '<span class="app-icon" aria-hidden="true">'+('+' if soon else e(initials(a['name'])))+'</span>'

def badge(a):
    if a['status']=='coming-soon':return '<span class="app-badge soon">Coming Soon</span>'
    return '<span class="app-badge live"><span class="app-dot" aria-hidden="true"></span>'+('Live on Google Play' if a.get('playStoreUrl') else 'Live')+'</span>'

def play(a):
    if a.get('playStoreUrl'):
        return '<a class="play-button" href="'+e(a['playStoreUrl'])+'" rel="noopener" aria-label="Get '+e(a['name'])+' on Google Play (opens Google Play)">'+PLAY_SVG+'<span><small>GET IT ON</small>Google Play</span></a>'
    if a['status']=='live':return '<span class="play-button" role="link" aria-disabled="true">'+PLAY_SVG+'<span><small>GOOGLE PLAY</small>Play Store link coming soon</span></span>'
    return ''

def detail_url(a):
    # Own detail page: generated /apps/<slug>/ first, else learnMoreUrl; none for apps without either.
    if a.get('slug'):return e(a['slug'])+'/'
    if a.get('learnMoreUrl'):return '../'+e(a['learnMoreUrl'])
    return ''

def phone(a):
    """A phone mockup that shows the app the way the home page hero phone does (decorative; the card text repeats it)."""
    soon=a['status']=='coming-soon'
    up='../'
    ic=a.get('icon2x') or a.get('icon')
    icon='<img class="aps-icon" src="'+up+e(ic)+'" width="96" height="96" alt="" loading="lazy" decoding="async">' if ic else '<span class="aps-icon aps-icon-text">'+e(initials(a['name']))+'</span>'
    shots=(a.get('screenshots') or [])[1:4] or (a.get('phoneShots') or [])[:3]
    body=('<div class="aps-shots">'+''.join('<img src="'+up+e(x['src'])+'" alt="" loading="lazy" decoding="async">' for x in shots)+'</div>') if shots else (
        '<ul class="aps-feats">'+''.join('<li>'+e(f)+'</li>' for f in (a.get('features') or [])[:2])+'</ul>' if a.get('features') else '<p class="aps-desc">'+e(a['description'])+'</p>')
    get='<span class="aps-get'+(' is-soon' if soon else '')+'">'+('Coming soon' if soon else 'Get it on Google Play')+'</span>'
    return ('<div class="app-stage" aria-hidden="true"><div class="app-phone"><div class="app-phone-screen">'
            '<div class="aps-status"><span>9:41</span><span class="aps-sys">▮▮▮ ◔</span></div>'
            '<div class="aps-hero">'+icon+'<b>'+e(a['name'])+'</b><span class="aps-cat">'+e(a.get('category',''))+'</span>'
            '<span class="aps-badge'+(' soon' if soon else '')+'">'+('Coming soon' if soon else 'On Google Play')+'</span></div>'
            '<p class="aps-tag">'+e(a.get('tagline') or a['description'])+'</p>'+body+
            '<div class="aps-actions">'+get+'</div><i class="aps-home"></i></div></div></div>')

def card(a):
    soon=a['status']=='coming-soon'
    actions=[play(a)]
    links=[]
    if a.get('learnMoreUrl'):links.append('<a class="app-link" href="../'+e(a['learnMoreUrl'])+'" aria-label="Learn more about '+e(a['name'])+'">Learn more <span aria-hidden="true">›</span></a>')
    if a.get('privacy'):links.append('<a class="app-link app-privacy-link" href="'+e(a['slug'])+'/privacy/" aria-label="'+e(a['name'])+' privacy policy">Privacy Policy</a>')
    if links:actions.append('<span class="app-links">'+''.join(links)+'</span>')
    actions=[x for x in actions if x]
    act='<div class="app-actions">'+''.join(actions)+'</div>' if actions else ''
    sub='<p class="app-category">'+e(a['category'])+'</p>' if a.get('category') else ''
    url=detail_url(a)
    icon=icon_html(a,'../');name=e(a['name'])
    if url:
        # Icon link duplicates the name link, so keep it out of the tab order and accessibility tree.
        icon='<a class="app-icon-link" href="'+url+'" tabindex="-1" aria-hidden="true" aria-label="'+e(a['name'])+' details">'+icon+'</a>'
        name='<a class="app-name-link" href="'+url+'">'+name+'</a>'
    acc=' style="--accent:'+e(a.get('accent','#2563eb'))+'"'
    return ('<article class="app-card'+(' soon' if soon else '')+'"'+acc+'>'+phone(a)+'<div class="app-card-head">'+icon+'<div class="app-title"><h3 class="app-name">'+name+'</h3>'+sub+badge(a)+'</div></div>'
            '<p class="app-desc">'+e(a['description'])+'</p>'+act+'</article>')

def section(num,title,items,ident):
    return '<section class="wrap apps-section" aria-labelledby="'+ident+'"><header><span>'+num+'</span><h2 id="'+ident+'">'+title+'</h2></header><div class="app-grid">'+''.join(card(a) for a in items)+'</div></section>'

def shell_parts(shell,title,desc,url,up):
    head=shell[:shell.index('</head>')]
    head=head.replace('<link rel="stylesheet" href="../assets/toolkits-dashboard.css">','').replace('<script defer src="../assets/toolkits-dashboard.js"></script>','')  # the dashboard is for the Toolkits page only
    head=re.sub(r'<title>.*?</title>','<title>'+escape(title)+'</title>',head,flags=re.S)
    for pat in (r'(<meta name="description" content=")[^"]*',r'(<meta property="og:description" content=")[^"]*'):head=re.sub(pat,lambda m:m[1]+e(desc),head)
    head=re.sub(r'(<meta property="og:title" content=")[^"]*',lambda m:m[1]+e(title),head)
    head=head.replace('https://dailwind.com/toolkits/',url)
    # Drop toolkit-finder scripts and styles; keep shared site assets.
    head=re.sub(r'<script[^>]*src="\.\./assets/(toolkit-catalog|toolkit-finder|workspace-guide|toolkit-icon-motion|toolkit-enhance)\.js[^"]*"[^>]*></script>','',head)
    head=re.sub(r'<link rel="stylesheet" href="\.\./assets/workspace-guide\.css[^"]*">','',head)
    # Toolkits-only extras (icon motion styles, Recommended-by dialog) do not belong on app pages.
    head=re.sub(r'<script[^>]*src="\.\./assets/credits-3d\.js[^"]*"[^>]*></script>','',head)
    head=re.sub(r'<link rel="stylesheet" href="\.\./assets/(academic-review|credits-3d)\.css[^"]*">','',head)
    head+='<link rel="stylesheet" href="../assets/apps.css?v=6"><script src="../assets/apps-motion.js?v=2" defer></script>'
    header='<body class="apps-body">'+shell[re.search(r'<body[^>]*>',shell).end():re.search(r'<main id="main"[^>]*>',shell).start()].replace(' aria-current="page"','').replace('<a href="../apps/" >','<a href="../apps/" aria-current="page">')
    if 'aria-current="page"' not in header:raise ValueError('Navigation is missing the Apps link.')
    footer=shell[shell.index('</main>')+7:]
    footer=re.sub(r'<dialog id="credits-dialog".*?</dialog>','',footer,flags=re.S)
    if up!='../':
        fix=lambda s:s.replace('="../','="'+up)
        head,header,footer=fix(head),fix(header),fix(footer)
    return head+'</head>',header,footer

def render(apps,shell):
    head,header,footer=shell_parts(shell,TITLE,DESC,'https://dailwind.com/apps/','../')
    live=[a for a in apps if a['status']=='live'];soon=[a for a in apps if a['status']=='coming-soon']
    main='<main id="main" class="apps-page"><section class="wrap apps-hero"><p class="eyebrow">DAILWIND APPS / ANDROID</p><h1>Dailwind App Store</h1><p class="lede">Apps by Arslan Tahir and Dailwind App Studio.<br>Available now on Google Play, with more on the way.</p></section>'
    # One showcase: every app in its own phone, three to a row (live apps first, then coming soon).
    main+=section('01','All apps',live+soon,'apps-all')
    return head+header+main+'</main>'+footer

def video(a,up):
    v=a.get('video')
    if not v:return ''
    return ('<figure class="app-video"><video data-app-video src="'+up+e(v['src'])+'" poster="'+up+e(v['poster'])+'" width="'+str(v['width'])+'" height="'+str(v['height'])+'" muted loop playsinline preload="none" aria-label="'+e(v['label'])+'"></video></figure>')

def screenshots(a,up):
    shots=a.get('screenshots') or []
    if not shots:return ''
    items=''.join('<li><a href="'+up+e(x['src'])+'" class="app-shot" aria-label="Open screenshot: '+e(x['alt'])+'"><img src="'+up+e(x['src'])+'" width="'+str(x['width'])+'" height="'+str(x['height'])+'" alt="'+e(x['alt'])+'" loading="lazy" decoding="async"></a></li>' for x in shots)
    return '<section class="app-shots" aria-label="'+e(a['name'])+' screenshots"><h2>Screenshots</h2><ul class="app-shot-track">'+items+'</ul></section>'

def render_detail(a,shell):
    title=a['name']+' for Android | Dailwind App Store';desc=a['description']
    head,header,footer=shell_parts(shell,title,desc,'https://dailwind.com/apps/'+a['slug']+'/','../../')
    body=''.join('<p>'+e(p)+'</p>' for p in a.get('details',[]))
    feats='<h2>Features</h2><ul class="app-features">'+''.join('<li>'+e(f)+'</li>' for f in a['features'])+'</ul>' if a.get('features') else ''
    main=('<main id="main" class="apps-page"><section class="wrap app-detail"><p class="eyebrow"><a class="app-link" href="../">← Back to Apps</a></p>'
          '<article class="app-card app-detail-card"><div class="app-detail-head">'+icon_html(a,'../../',96,False)+'<div><h1 class="app-name">'+e(a['name'])+'</h1>'+('<p class="app-category">'+e(a['category'])+'</p>' if a.get('category') else '')+badge(a)+'</div></div>'
          '<p class="lede app-desc">'+e(a['description'])+'</p>'+video(a,'../../')+screenshots(a,'../../')+body+feats+'<div class="app-actions">'+play(a)+'<span class="app-links">'+('<a class="app-link" href="privacy/">Privacy Policy</a>' if a.get('privacy') else '')+'<a class="app-link" href="../">Back to Apps</a></span></div></article></section></main>')
    return head+header+main+footer

def linkify(text):
    out=e(text)
    out=re.sub(r'https://[A-Za-z0-9./_-]+[A-Za-z0-9/]',lambda m:'<a href="'+m[0]+'" rel="noopener">'+m[0]+'</a>',out)
    out=re.sub(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',lambda m:'<a href="mailto:'+m[0]+'">'+m[0]+'</a>',out)
    return out

def render_privacy(a,shell):
    pv=a['privacy'];title='Privacy Policy for '+a['name']+' | Dailwind App Store'
    desc='Privacy Policy for '+a['name']+' by Dailwind App Studio: what the app stores on your device, the permissions it uses and how to contact us.'
    head,header,footer=shell_parts(shell,title,desc,'https://dailwind.com/apps/'+a['slug']+'/privacy/','../../../')
    facts=''.join('<div><dt>'+e(k)+'</dt><dd>'+linkify(v)+'</dd></div>' for k,v in pv.get('facts',[]))
    emails=[x for k,v in pv.get('facts',[]) if 'mail' in k.lower() for x in re.findall(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',v)]
    sites=[v for k,v in pv.get('facts',[]) if k.lower()=='website']
    body=''
    for sec in pv['sections']:
        body+='<section><h2>'+e(sec['h'])+'</h2>'+''.join('<p>'+linkify(x)+'</p>' for x in sec.get('p',[]))
        if sec.get('ul'):body+='<ul>'+''.join('<li>'+linkify(x)+'</li>' for x in sec['ul'])+'</ul>'
        body+=''.join('<p>'+linkify(x)+'</p>' for x in sec.get('after',[]))
        if sec.get('contact'):
            body+='<ul class="app-policy-contact">'+''.join('<li>Email: <a href="mailto:'+e(m)+'">'+e(m)+'</a></li>' for m in emails)+''.join('<li>Website: '+linkify(w)+'</li>' for w in sites)+'</ul>'
        body+='</section>'
    main=('<main id="main" class="apps-page"><section class="wrap app-detail app-policy"><p class="eyebrow"><a class="app-link" href="../">← Back to '+e(a['name'])+'</a></p>'
          '<article class="app-card app-detail-card"><div class="app-detail-head">'+icon_html(a,'../../../',72,False)+'<div><p class="app-category">'+e(a['name'])+' · Privacy</p><h1 class="app-name">Privacy Policy for '+e(a['name'])+'</h1>'
          '<p class="app-policy-date">Effective Date: '+e(pv['effective'])+'</p></div></div>'+('<dl class="app-policy-facts">'+facts+'</dl>' if facts else '')+body+
          '<div class="app-actions"><span class="app-links"><a class="app-link" href="../">About '+e(a['name'])+'</a><a class="app-link" href="../../">All apps</a></span></div></article></section></main>')
    return head+header+main+footer

ORBIT_START='<!-- app-orbit:start -->';ORBIT_END='<!-- app-orbit:end -->'

def render_orbit(apps):
    """Home page showcase: one phone that presents each app in turn (built from apps.json)."""
    shown=[a for a in apps if a.get('icon')]
    slides='';picks=''
    for i,a in enumerate(shown):
        acc=e(a.get('accent','#0071e3'));soon=a['status']=='coming-soon'
        badge='<span class="ps-badge'+(' soon' if soon else '')+'">'+('Coming soon' if soon else 'On Google Play')+'</span>'
        get=('<a class="ps-get" href="'+e(a['playStoreUrl'])+'" rel="noopener" tabindex="-1">Get it on Google Play</a>' if a.get('playStoreUrl') else '<span class="ps-get is-soon">Coming soon</span>')
        more=('<a class="ps-more" href="'+e(a['learnMoreUrl'])+'" tabindex="-1">Learn more</a>' if a.get('learnMoreUrl') else '')
        shots=''.join('<img src="'+e(x['src'])+'" width="'+str(x['width'])+'" height="'+str(x['height'])+'" alt="" loading="lazy" decoding="async">' for x in (a.get('screenshots') or [])[1:4])
        feats=''.join('<li>'+e(f)+'</li>' for f in (a.get('features') or [])[:2])
        slides+=('<article class="ps-slide'+(' is-on' if i==0 else '')+'" data-ps-slide="'+str(i)+'" style="--accent:'+acc+'" aria-label="'+e(a['name'])+'"'+('' if i==0 else ' aria-hidden="true"')+'>'
                 '<div class="ps-hero"><img class="ps-icon" src="'+e(a.get('icon2x') or a['icon'])+'" width="96" height="96" alt="" decoding="async">'
                 '<h3>'+e(a['name'])+'</h3><p class="ps-cat">'+e(a.get('category',''))+'</p>'+badge+'</div>'
                 '<p class="ps-tag">'+e(a.get('tagline') or a['description'])+'</p>'
                 +('<div class="ps-shots">'+shots+'</div>' if shots else ('<ul class="ps-feats">'+feats+'</ul>' if feats else '<p class="ps-desc">'+e(a['description'])+'</p>'))+
                 '<div class="ps-actions">'+get+more+'</div></article>')
        picks+=('<button class="ps-pick'+(' is-on' if i==0 else '')+'" type="button" data-ps-pick="'+str(i)+'" style="--accent:'+acc+'" aria-label="Show '+e(a['name'])+'" aria-pressed="'+('true' if i==0 else 'false')+'">'
                '<img src="'+e(a['icon'])+'" width="56" height="56" alt="" decoding="async"><span>'+e(a['name'])+'</span></button>')
    sets=''
    for i,a in enumerate(shown):
        bs=(a.get('bubbles') or [a.get('tagline') or a['name']])[:3]
        sets+=('<div class="show-bset'+(' is-on' if i==0 else '')+'" data-ps-bset="'+str(i)+'" style="--accent:'+e(a.get('accent','#0071e3'))+'" aria-hidden="true">'
               +''.join('<div class="show-bubble b'+str(k+1)+'" style="--d:'+str(round(.25+k*.22,2))+'s"><div class="show-bubble-in"><i class="show-orb"></i><span>'+e(t)+'</span></div></div>' for k,t in enumerate(bs))+'</div>')
    new=next((a for a in shown if a['status']=='coming-soon'),shown[0] if shown else None)
    badge=('<a class="show-new" href="'+e(new.get('learnMoreUrl') or 'apps/')+'"><span class="show-new-tag">New</span><span class="show-new-text">'+e(new['name'])+(' is coming soon' if new['status']=='coming-soon' else ' is on Google Play')+'</span><span class="show-new-go" aria-hidden="true">›</span></a>') if new else ''
    words='Our apps, in your pocket.'.split(' ')
    title=''.join('<span class="w'+(' is-accent' if k>=2 else '')+'" style="--i:'+str(k)+'">'+e(w)+'</span> ' for k,w in enumerate(words)).strip()
    return (ORBIT_START+'<section class="app-show" aria-labelledby="app-show-title" data-app-show>'
            '<div class="show-copy">'+badge+'<h2 id="app-show-title">'+title+'</h2>'
            '<p class="banner-tagline">Private, offline Android apps for study, research and your everyday files.</p>'
            '<div class="show-ctas"><a class="show-cta" href="apps/">Explore our apps<span class="show-cta-arrow" aria-hidden="true"></span></a>'
            '<a class="show-cta2" href="toolkits/">Try free toolkits</a></div></div>'
            '<div class="show-stage"><i class="show-glow" aria-hidden="true"></i><div class="show-bubbles">'+sets+'</div>'
            '<div class="show-hand"><div class="show-screen" aria-live="polite">'
            '<div class="ps-status" aria-hidden="true"><span>9:41</span><span class="ps-sys">▮▮▮ ◔</span></div>'
            +slides+'<i class="ps-home" aria-hidden="true"></i></div>'
            '<img class="show-hand-img" src="assets/apps/hand-phone-v1.webp" width="524" height="880" alt="" decoding="async" fetchpriority="high"></div>'
            '<div class="show-fog" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>'
            '<div class="show-picks" role="group" aria-label="Choose an app">'+picks+'</div>'
            '</section>'+ORBIT_END)

def home_with_orbit(apps):
    home=(ROOT/'index.html').read_text()
    block=render_orbit(apps)
    if ORBIT_START in home:
        a=home.index(ORBIT_START);b=home.index(ORBIT_END)+len(ORBIT_END)
        return home[:a]+block+home[b:]
    anchor='<section class="product-banner first-product">'
    if anchor not in home:raise ValueError('Home page anchor for the app showcase is missing.')
    return home.replace(anchor,block+' '+anchor,1)

def build():
    apps=load();shell=(ROOT/'toolkits/index.html').read_text()
    pages={ROOT/'apps/index.html':render(apps,shell),ROOT/'index.html':home_with_orbit(apps)}
    for a in apps:
        if a.get('slug'):pages[ROOT/'apps'/a['slug']/'index.html']=render_detail(a,shell)
        if a.get('privacy'):pages[ROOT/'apps'/a['slug']/'privacy'/'index.html']=render_privacy(a,shell)
    return pages

if __name__=='__main__':
    pages=build()
    if '--check' in sys.argv:
        stale=[str(p.relative_to(ROOT)) for p,t in pages.items() if not p.exists() or p.read_text()!=t]
        if stale:sys.exit('Out of date: '+', '.join(stale)+'; run python3 publishing/build_apps.py')
        print('App pages are up to date.')
    else:
        for p,t in pages.items():p.parent.mkdir(parents=True,exist_ok=True);p.write_text(t);print('Wrote',p.relative_to(ROOT))
