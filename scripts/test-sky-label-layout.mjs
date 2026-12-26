import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root=fileURLToPath(new URL('..',import.meta.url));
const source=await readFile(root+'/src/spikes/sky/skyLabelLayout.ts','utf8');
const [silhouetteSource,manifestSource]=await Promise.all([
  readFile(root+'/src/spikes/sky/data/chinese-art/silhouettes.json','utf8'),
  readFile(root+'/src/spikes/sky/data/chinese-art/manifest.json','utf8'),
]);
const javascript=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText;
const {clipPolygon,layoutSkyLabels,overlapsFigure,rectsOverlap}=await import('data:text/javascript;base64,'+Buffer.from(javascript).toString('base64'));
const results=[];
function test(name,run){run();results.push(name);console.log('PASS',name);}
const polygon=[[100,100],[200,50],[300,100],[200,300]];
test('Rotated drawing envelopes protect the silhouette while retaining empty corner sky',()=>{
  assert.equal(overlapsFigure({x:95,y:250,w:30,h:25},polygon,0),false);
  assert.equal(overlapsFigure({x:185,y:140,w:30,h:25},polygon,0),true);
  assert.equal(overlapsFigure({x:200,y:292,w:30,h:25},polygon,6),true);
});
test('Clipping a partially visible silhouette retains its visible portion for caption avoidance', () => {
  const original = [[-100, 50], [190, 50], [190, 340], [-100, 300]];
  const clipped = clipPolygon(clipPolygon(original, ([x]) => x), ([, y]) => 310 - y);
  assert.ok(clipped.every(([x, y]) => x >= 0 && y <= 310));
  assert.ok(overlapsFigure({ x: 10, y: 90, w: 50, h: 44 }, clipped));
  assert.ok(!overlapsFigure({ x: 210, y: 90, w: 50, h: 44 }, clipped));
  assert.deepEqual(clipPolygon(original, ([x]) => x - 200), []);
});
test('A focused portrait caption stays on the visible side of the horizon', () => {
  const figure = [[136, 164], [260, 195], [260, 240], [136, 240]];
  const label = { id: 'focused', anchor: [194, 229], figure, w: 58, h: 44, priority: 100, horizonY: 240 };
  const placed = layoutSkyLabels([label], { width: 390, height: 390 }, [], 6).get(label.id);
  assert.ok(placed);
  assert.ok(placed.y + placed.h <= label.horizonY);
  assert.ok(!overlapsFigure(placed, figure));
});
test('A caption moves away from its own artwork and a footer without entering another drawing',()=>{
  const figures=[[[120,80],[280,100],[250,300],[100,260]],[[325,170],[390,180],[390,310],[325,300]]];
  const labels=figures.map((figure,i)=>({id:String(i),anchor:i?[355,320]:[180,280],w:62,h:44,priority:i?50:100,figure}));
  const ui=[{x:0,y:355,w:500,h:45}];
  const placed=layoutSkyLabels(labels,{width:500,height:400},ui,8);
  assert.ok(placed.has('0'));
  for(const r of placed.values()){
    assert.ok(!ui.some(o=>rectsOverlap(r,o,10)));
    assert.ok(!figures.some(p=>overlapsFigure(r,p)));
    assert.ok(r.x>=12&&r.y>=16&&r.x+r.w<=488&&r.y+r.h<=384);
  }
});
test('Selected captions win the label budget and all visible touch targets remain disjoint',()=>{
  const labels=Array.from({length:10},(_,i)=>({id:String(i),anchor:[55+i*70,160],w:52,h:44,priority:i===7?100:50}));
  const placed=layoutSkyLabels(labels,{width:800,height:400},[],1);
  assert.deepEqual([...placed.keys()],['7']);
  const all=[...layoutSkyLabels(labels,{width:800,height:400},[],10).values()];
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)assert.ok(!rectsOverlap(all[i],all[j],8));
});
test('A primary mansion caption can slide along its figure edge past a nearby obstruction',()=>{
  const viewport={width:390,height:400};
  const figure=[[200,100],[375,100],[375,200],[200,200]];
  const label={id:'mansion',anchor:[363,194],w:60,h:44,priority:70,figure};
  const obstructions=[{x:230,y:204,w:76,h:76},{x:240,y:20,w:125,h:60}];
  const placed=layoutSkyLabels([label],viewport,obstructions,6).get(label.id);
  assert.ok(placed,'The mansion has space toward the right end of the lower edge');
  assert.match(placed.slot,/^below-/);
  assert.ok(placed.x>=12 && placed.x+placed.w<=viewport.width-12);
  assert.ok(!obstructions.some(o=>rectsOverlap(placed,o,10)));
  assert.ok(!overlapsFigure(placed,figure));
  assert.equal(layoutSkyLabels([{...label,priority:10}],viewport,obstructions,6).size,0);
  assert.equal(layoutSkyLabels([label],viewport,obstructions,6,new Map([[label.id,placed]])).get(label.id).slot,placed.slot);
});
test('Narrow primary captions favor their own silhouette when figures are staggered',()=>{
  const viewport={width:390,height:844};
  const figures=[
    [[160,388],[211,395],[218,438],[175,447]],
    [[237,435],[326,451],[350,540],[252,557]],
  ];
  const labels=figures.map((figure,i)=>({id:String(i),anchor:i?[246,541]:[184,442],w:58,h:44,priority:70,figure}));
  const placed=layoutSkyLabels(labels,viewport,[],6);
  const ghost=placed.get('0'), willow=placed.get('1');
  assert.ok(ghost && willow);
  assert.match(ghost.slot,/^left/);
  assert.match(willow.slot,/^left/);
  assert.ok(Math.abs(ghost.y + ghost.h / 2 - 417) < 20);
  assert.ok(Math.abs(willow.y + willow.h / 2 - 496) <= 24);
});
test('A large diagonal portrait keeps its caption in the open part of the silhouette bounding box', () => {
  const figure = [[36, 310], [76, 200], [345, 420], [308, 620]];
  const adjacent = [[145, 640], [365, 630], [405, 730], [92, 740]];
  const label = { id: 'focused', anchor: [289, 623], w: 60, h: 44, priority: 100, figure };
  const viewport = { width: 390, height: 844 };
  const top = { x: 0, y: 0, w: 390, h: 195 };
  const date = { x: 0, y: 743, w: 390, h: 101 };
  const placed = layoutSkyLabels([label], viewport, [top, date], 6, new Map(), [figure, adjacent]).get(label.id);
  assert.ok(placed);
  assert.match(placed.slot, /outline/);
  assert.ok(!overlapsFigure(placed, figure));
  assert.ok(!overlapsFigure(placed, adjacent));
});
test('A focused caption stays attached to a tall rotated portrait with its foot near the header', () => {
  const figure = [[35, 148], [272, 190], [239, 418], [180, 425], [85, 371]];
  const label = { id: 'focused', anchor: [155, 115], w: 60, h: 44, priority: 100, figure };
  const placed = layoutSkyLabels([label], { width: 320, height: 568 }, [{ x: 0, y: 0, w: 320, h: 110 }], 6).get(label.id);
  assert.ok(placed);
  assert.ok(placed.y > 425);
  assert.ok(!overlapsFigure(placed, figure));
});
test('A lower-edge figure caption stays above the narrow date row',()=>{
  const viewport={width:390,height:844};
  const dateRow={x:0,y:780,w:390,h:64};
  const figure=[[175,801],[315,800],[350,900],[186,902]];
  const label={id:'kang',anchor:[272,851],w:58,h:44,priority:70,figure};
  const placed=layoutSkyLabels([label],viewport,[dateRow],6).get(label.id);
  assert.ok(placed);
  assert.ok(placed.y + placed.h <= dateRow.y - 10);
});
test('Small camera changes retain a valid caption side instead of jumping between positions',()=>{
  const figure=[[130,100],[230,100],[230,250],[130,250]];
  const before=new Map([['a',{x:242,y:153,w:52,h:44,slot:'right'}]]);
  const placement=layoutSkyLabels([{id:'a',anchor:[180,270],w:52,h:44,priority:100,figure}],{width:500,height:400},[],4,before).get('a');
  assert.equal(placement.slot,'right');
});
test('Portrait pair captions favor an inset position and remain clear when moon details open', () => {
  const small = [[39, 328], [118, 348], [143, 386], [90, 390]];
  const large = [[106, 405], [325, 377], [352, 431], [286, 507], [161, 497]];
  const viewport = { width: 390, height: 844 };
  const labels = [
    { id: 'small', anchor: [42, 318], w: 56, h: 44, priority: 90, figure: small },
    { id: 'large', anchor: [279, 497], w: 56, h: 44, priority: 90, figure: large },
  ];
  const notice = { x: 20, y: 62, w: 350, h: 46 };
  const disclosure = { x: 20, y: 114, w: 350, h: 240 };
  const resting = layoutSkyLabels(labels, viewport, [notice], 2);
  const expanded = layoutSkyLabels(labels, viewport, [notice, disclosure], 2, resting);
  for (const [placed, obstacles] of [[resting, [notice]], [expanded, [notice, disclosure]]]) {
    assert.equal(placed.size, 2);
    for (const label of placed.values()) {
      assert.ok(label.x >= 28);
      assert.ok(label.x + label.w <= viewport.width - 28);
      assert.ok(!obstacles.some(obstacle => rectsOverlap(label, obstacle, 10)));
      assert.ok(![small, large].some(outline => overlapsFigure(label, outline)));
    }
  }
});
test('Portrait Moon resizing relocates a nearby mansion caption without moving its sky anchor',()=>{
  const label={id:'kui',anchor:[320,232],w:60,h:44,priority:100,
    figure:[[220,70],[365,100],[340,220],[220,200]]};
  const viewport={width:390,height:844};
  const original=layoutSkyLabels([label],viewport,[],6).get('kui');
  assert.ok(original);
  for(const scale of [.6,1,1.5]){
    const r=40*scale,moon={x:390*.82-r,y:844*.28-r,w:r*2,h:r*2};
    const placed=layoutSkyLabels([label],viewport,[moon],6,new Map([['kui',original]])).get('kui');
    assert.ok(placed,'Mansion caption still has room below the Moon at '+scale+'x');
    assert.ok(!rectsOverlap(placed,moon,10));
    assert.ok(!overlapsFigure(placed,label.figure));
    assert.ok(Math.hypot(placed.x+placed.w/2-label.anchor[0],placed.y+placed.h/2-label.anchor[1])<=170);
    const restored=layoutSkyLabels([label],viewport,[],6,new Map([['kui',placed]])).get('kui');
    assert.deepEqual(restored,original,'Removing the portrait obstruction releases its label space');
  }
});
test('Captions disappear when the viewport offers no honest space; cardinal directions do not consume the artwork budget',()=>{
  const label={id:'a',anchor:[180,270],w:52,h:44,priority:100,figure:polygon};
  assert.equal(layoutSkyLabels([label],{width:390,height:400},[{x:0,y:0,w:390,h:400}],5).size,0);
  const labels=[{...label,figure:undefined,anchor:[80,140]},{id:'north',anchor:[280,140],w:40,h:28,priority:0,cardinal:true}];
  assert.equal(layoutSkyLabels(labels,{width:390,height:400},[],1).size,2);
});
test('All 28 silhouette envelopes are convex, source-matched and stay within their original raster',()=>{
  const silhouettes=JSON.parse(silhouetteSource),manifest=JSON.parse(manifestSource);
  assert.equal(silhouettes.entries.length,28);
  for(const e of silhouettes.entries){
    const asset=manifest.entries.find(a=>a.cultureId===e.cultureId);assert.equal(e.sourceSha256,asset.skyVariant.sha256);
    assert.ok(e.hull.length>=3);
    assert.ok(e.hull.every(p=>p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)));
    for(let i=0;i<e.hull.length;i++){
      const [a,b,c]=[0,1,2].map(j=>e.hull[(i+j)%e.hull.length]);
      assert.ok((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>=-1e-6);
    }
  }
});
await mkdir(root+'/output/yuhuang-layout-20261023',{recursive:true});
await writeFile(root+'/output/yuhuang-layout-20261023/label-checks.json',JSON.stringify({checks:results.length,results},null,2)+'\n');
