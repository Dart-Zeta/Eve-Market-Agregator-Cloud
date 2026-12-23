"""Generate web/demo.html from web/index.html: same page, answered by web/demo.js instead of the server."""
import sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
page=(root/'web/index.html').read_text(encoding='utf8')
def swap(old,new):
    global page
    assert page.count(old)==1,old
    page=page.replace(old,new)
swap('<meta name="referrer"','<meta name="robots" content="noindex"><meta name="referrer"')
swap('<body class="connected">','<body class="connected demo">')
swap('</small></strong>','</small></strong><span id="preview"></span>')
swap('<div id="profile"','''<div class="row" id="tips"><span data-i="Aperçu sans connexion EVE. Les données importées restent dans cet onglet."></span><a href="/modele.csv" download data-i="Modèle CSV"></a>
<button class="secondary" id="choose" data-i="Importer un CSV"></button><input id="import" type="file" accept=".csv,text/csv" hidden><button class="secondary" id="demo" data-i="Exemple"></button><p id="notice" role="alert" hidden></p></div>
<div id="profile"''')
swap('<script src="/map.js">','<script src="/demo.js"></script><script src="/map.js">')
if '--check' in sys.argv:assert (root/'web/demo.html').read_text(encoding='utf8')==page,'web/demo.html is out of date'
else:(root/'web/demo.html').write_text(page,encoding='utf8',newline='\n')
