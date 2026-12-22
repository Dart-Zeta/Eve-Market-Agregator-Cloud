from installer import root, files
from zipfile import ZipFile, ZIP_DEFLATED
import base64,hashlib,io,textwrap
buf=io.BytesIO()
with ZipFile(buf,'w',ZIP_DEFLATED) as z:
    for f in files:
        z.write(root/f,'EMA-Admin/'+f)
data=buf.getvalue()
header=(root/'scripts/bootstrap.txt').read_text().replace('@HASH@',hashlib.sha256(data).hexdigest())
payload=textwrap.fill(base64.b64encode(data).decode(),76)
with (root/'EMA-Cloud-0.4.1.cmd').open('w',encoding='ascii',newline='\r\n') as out:
    out.write(header.rstrip()+'\n'+payload+'\n')
print('Installateur autonome créé.')
