"""Make paired crops from the project review's original and current browser captures."""
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1] / 'output/rebuild'
original, current = root / 'look-project-work/before', root / 'states'
font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 19)
heading = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 28)
# Each pair uses the same viewport and text setting. Crop coordinates are CSS pixels.
sheets = [
 ('Board and tools', [
 ('board','many',1280,(0,34,660,72),'The stage facts run into the next stage.','Each stage has 32 px before the next group.'),
 ('board','selected',360,(0,625,360,699),'The rail takes space from the selection keys.','The final key scrolls fully into keyboard focus.'),
 ('board','tool-package',720,(45,266,400,558),'The example counts pieces for a named agent.','The Package example names the work to build.'),
 ('board','failing',720,(250,390,720,619),'The refusal overlaps the card at the drop.','The refusal takes a clear space beside the card.')]),
 ('Connections, parts and challenges', [
 ('board','connection',720,(50,132,720,563),'The selected connection has a generic label and delete key.','The selected line has a named field and delete key.'),
 ('part','many',360,(60,350,360,574),'The amber open-point dot takes the tool drawing’s width.','The open-point dot keeps its own size.'),
 ('challenge','many',1280,(260,123,1085,295),'Each challenge places its kind and answer independently.','Kinds, questions and outcomes share columns.')]),
 ('Look and the code registry', [
 ('look','many',1280,(135,84,1115,488),'An empty theme column takes nearly half the picture.','The picture starts at the left edge of its section.'),
 ('look','theme-failure',720,(14,55,495,218),'A failed theme read stops at the underlying error.','The failed read names the file and offers Read theme again.'),
 ('registry','read-failures',720,(15,221,577,476),'The path has a gap and the failed suggestion disappears.','Paths read continuously and each failed operation has a key.'),
 ('registry','failing',720,(7,56,715,314),'An unread registry still offers Hide code and mapping.','The registry presents the failed read and its recovery.')]),
 ('Editing with another writer', [
 ('vision','comparing',720,(8,118,715,363),'Accepting the revision hides the other writer’s words.','The current finish stays beside the person’s draft.'),
 ('editor','comparing',720,(14,82,713,373),'The part editor adopts the revision without showing it.','Current wording stays visible before Save.'),
 ('package-edit','conflict',720,(87,214,427,563),'The package asks for Cancel and hides unavailable keys.','Read current brief opens the newer wording.'),
 ('package-edit','empty',720,(14,240,371,355),'Save disappears when the required fields are empty.','Save stays in place and shows its disabled state.')]),
 ('Build, package and Record', [
 ('build','many',1280,(633,79,1197,291),'Ready and returned packages say Start and See result.','Build and Result match the package and result views.'),
 ('package','failing',720,(90,425,696,528),'The activity failure says Read again.','Read package activity again names the failed operation.'),
 ('package-return','details',720,(88,390,475,562),'The returned brief says Review the build changes.','Review changes names the same action as the result tab.'),
 ('record','many',1280,(185,102,1090,300),'The time trails the detail as a separate value.','The row reads as actor, action, time and detail.')]),
 ('Working copies and project settings', [
 ('project-details','settings',720,(167,109,555,221),'The project switch spells the product name git.','The switch and its row both say Git.'),
 ('settle','single-counts',720,(90,192,630,385),'The old sentence counts files and lines as deletions.','Discard names the branch, working copy and counts.'),
 ('result','truncated',720,(18,595,388,732),'The diff counts headings and context as displayed lines.','The preview counts changed lines and names the branch.')])
]
for number, (title, items) in enumerate(sheets, 1):
    w, gap, left, top = 1512, 24, 30, 75
    col = (w-2*left-gap)//2
    rows=[]
    for screen,state,width,rect,a,b in items:
        engine='webkit' if state in ('truncated','single-counts') else 'chromium'
        source=f'{screen}/review/{engine}-default/{state}-{width}.jpg'
        pictures=[]
        for base in (original,current):
            src = base/source
            saved = current/screen/'review'/'before'/f'{engine}-default'/f'{state}-{width}.jpg'
            if base == original and src.exists():
                saved.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, saved)
            if base == original:
                src = saved
            with Image.open(src) as image:
                pictures.append(image.crop(rect))
        scale=min(col/pictures[0].width, 1.7, 430/pictures[0].height)
        size=tuple(round(v*scale) for v in pictures[0].size)
        rows.append((screen,state,width,pictures,size,(a,b)))
    height=top+sum(row[4][1]+107 for row in rows)+12
    page=Image.new('RGB',(w,height),'#152027'); d=ImageDraw.Draw(page)
    d.text((left,22),title,font=heading,fill='#f4f6f7')
    y=top
    for screen,state,width,pictures,size,captions in rows:
        for n,(im,caption) in enumerate(zip(pictures,captions)):
            x=left+n*(gap+col)
            d.text((x,y),f'{"Before" if not n else "After"}   /   {screen}   /   {width} px',font=font,fill='#b8cdd6')
            page.paste(im.resize(size,Image.Resampling.LANCZOS),(x,y+31))
            d.text((x,y+size[1]+43),caption,font=font,fill='#f0f3f4')
        y+=size[1]+107
    page.save(root/f'look-project-sheet-{number}.jpg',quality=92,optimize=True)
