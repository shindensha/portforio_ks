"""Package only plugin assets, excluding development dependencies and test data."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import shutil
root = Path(__file__).resolve().parent.parent
files = ['suzaku-shaped-cover.php', 'block.json', 'index.js', 'style.css', 'editor.css',
         'view.js', 'design.js', 'design.css', 'editor-design.js', 'editor-design.css',
         'README.md', 'readme.txt']
for folder in ['split', 'image-text-box', 'pinned']:
    files.extend(f'{folder}/{name}' for name in ['block.json', 'index.js', 'style.css', 'editor.css'])
current = root / 'suzaku-shaped-cover.zip'
backup = root / 'suzaku-shaped-cover-1.12.0.zip'
if current.exists() and not backup.exists():
    with ZipFile(current) as old:
        plugin = next(name for name in old.namelist() if name.endswith('suzaku-shaped-cover.php'))
        if '1.12.0' in old.read(plugin).decode('utf-8-sig'):
            shutil.copy2(current, backup)
versioned = root / 'suzaku-shaped-cover-1.16.1.zip'
with ZipFile(versioned, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name in files:
        archive.write(root / name, 'suzaku-shaped-cover/' + name)
with ZipFile(versioned) as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == len(files)
    assert all(name.startswith('suzaku-shaped-cover/') for name in archive.namelist())
    assert b'1.16.1' in archive.read('suzaku-shaped-cover/suzaku-shaped-cover.php')
shutil.copy2(versioned, current)
print(f'Packaged {len(files)} files: {versioned.name} ({versioned.stat().st_size:,} bytes)')
