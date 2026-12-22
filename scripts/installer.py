from pathlib import Path
import sys, shutil, os, hashlib, json, stat, tempfile
root=Path(__file__).resolve().parents[1]
files=['Lancer.cmd','admin.py','console.html','README.md','PREFERENCES.md','SPECIFICATIONS.md','AGENTS.md','.gitignore','Installer.cmd','scripts/installer.py','scripts/test.py','scripts/package.py','Tester.cmd','scripts/bootstrap.txt','scripts/python.cmd','scripts/previous.json','player.py','localweb.py','player.html','admin.tsv','player.tsv','Administration.cmd','Joueur.cmd','ccp.py','market.py','scripts/player-env.cmd','requirements.txt','scripts/test_sso.py','catalogue_eve.py','orders.js','orders.html','orders.css']
def install(dest):
    if dest.exists():
        raise FileExistsError('Dossier deja present. Aucun fichier remplace. Utilisez Lancer.cmd.')
    if not all((root/f).is_file() for f in files):
        raise FileNotFoundError('Archive incomplete. Extraire tous les fichiers.')
    dest.mkdir()
    (dest/'scripts').mkdir()
    for f in files:
        shutil.copyfile(root/f,dest/f)
def resume(dest):
    if not os.path.lexists(dest):
        install(dest)
        print("Installation terminee.")
        return
    old=json.loads((root/'scripts/previous.json').read_text())
    def check_path(path):
        if os.path.lexists(path) and (path.is_symlink() or
                getattr(path.lstat(),'st_file_attributes',0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
            raise OSError("Lien refuse : "+str(path))
    for path in (dest,dest/'scripts',dest/'data',dest/'admin-storage',dest/'players'):
        check_path(path)
        if os.path.lexists(path) and not path.is_dir():
            raise OSError("Dossier attendu : "+str(path))
    present=[]
    updates={}
    for f in files:
        path=dest/f
        check_path(path)
        if path.exists():
            if not path.is_file() or path.stat().st_size>1000000:
                raise OSError("Fichier inattendu : "+f)
            current=path.read_bytes()
            if current!=(root/f).read_bytes():
                if hashlib.sha256(current).hexdigest() not in old.get(f,[]):
                    raise OSError("Fichier modifie, aucun remplacement : "+f)
                updates[f]=current
            present.append(f)
    if 'admin.py' not in present:
        raise OSError("Dossier non reconnu. Aucun fichier remplace.")
    (dest/'scripts').mkdir(exist_ok=True)
    if updates:
        backup=Path(tempfile.mkdtemp(prefix='avant-correctif-',dir=dest))
        print("Copie des sources precedentes :",backup.name)
        for f,content in updates.items():
            (backup/f).parent.mkdir(exist_ok=True)
            (backup/f).write_bytes(content)
        for f,content in updates.items():
            path=dest/f
            if path.read_bytes()!=content:
                raise OSError("Modification concurrente : "+f)
            with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as out:
                out.write((root/f).read_bytes())
            os.replace(out.name,path)
        print("Sources reconnues mises a jour :",len(updates))
    for f in files:
        if f not in present:
            with (dest/f).open('xb') as out:
                out.write((root/f).read_bytes())
            print("Fichier manquant ajoute :",f)
    print("Installation verifiee.")

if __name__=='__main__':
    if os.name!='nt' or sys.version_info<(3,10):
        sys.exit('Windows et Python 3.10+ requis pour cet installateur.')
    try: resume(Path(r'D:\EVE-Market-Aggregator-Cloud'))
    except OSError as e: sys.exit(str(e))
