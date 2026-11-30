import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1440,height:960}});
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const base=process.env.NEXOTEX_URL||'http://localhost:8000';
let pid;
const row=path=>page.locator('#tree .tree-row').filter({has:page.locator(`button.file[title="${path}"]`)});
const open=path=>row(path).locator('button.file').click();
const saveFile=async(path,content,directory=false)=>{const r=await page.request.put(`${base}/api/projects/${pid}/file`,{data:{path,content,directory}});assert(r.ok());};
try {
  const response=await page.request.post(`${base}/api/projects`,{data:{name:'Explorador e PDF contínuo'}});pid=(await response.json()).id;
  await saveFile('main.tex',String.raw`\documentclass{article}\begin{document}First page\newpage Second page\newpage Third page\newpage Fourth page\end{document}`);
  await saveFile('capitulos/parte/intro.tex','Introduction');await saveFile('vazia','',true);
  await saveFile('figuras/diagrama.SVG','<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#8ec9b2"/></svg>');
  await saveFile('figuras/quebrada.png','invalid image');
  await page.goto(base);await page.selectOption('#projects',pid);await page.waitForFunction(()=>document.querySelector('#fileLabel').textContent==='main.tex');
  assert(await row('main.tex').locator('.icon-tex').count());assert(await row('capitulos').locator('.icon-folder').count());
  assert.equal(await row('capitulos/parte').count(),0);
  await open('capitulos');await open('capitulos/parte');assert(await row('capitulos/parte/intro.tex').isVisible());
  assert.equal(await row('capitulos/parte/intro.tex').locator('.tree-label').textContent(),'intro.tex');
  await open('capitulos');assert.equal(await row('capitulos/parte/intro.tex').count(),0);
  await page.fill('#filter','intro.tex');assert(await row('capitulos/parte/intro.tex').isVisible());assert(await row('capitulos').isVisible());
  await page.fill('#filter','');assert.equal(await row('capitulos/parte/intro.tex').count(),0);
  await open('vazia');assert.equal(await row('vazia').locator('button.file').getAttribute('aria-expanded'),'true');
  await open('figuras');assert(await row('figuras/diagrama.SVG').locator('.icon-image').count());await open('figuras/diagrama.SVG');
  await page.waitForFunction(()=>document.querySelector('#imagePreview')?.naturalWidth===320);
  assert.equal(await page.locator('#rightMode').inputValue(),'image');assert.equal(await page.locator('#imageName').textContent(),'figuras/diagrama.SVG');
  assert.equal(await page.locator('#imageInfo').textContent(),'320 × 180 px');assert((await page.locator('#editor .cm-content').textContent()).includes('First page'));
  await open('figuras/quebrada.png');await page.waitForSelector('#imageError:not([hidden])');
  await page.selectOption('#rightFile','figuras/diagrama.SVG');await page.waitForFunction(()=>document.querySelector('#imagePreview')?.naturalWidth===320);
  // The exit control remains visible at the top in both themes and narrow windows.
  for(const theme of ['dark','light']){
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await page.click('#focus');
    const box=await page.locator('#exitFocus').boundingBox();assert(box&&box.y<100);
    await page.click('#exitFocus');assert(!(await page.locator('body').evaluate(el=>el.classList.contains('focus'))));
  }
  await page.setViewportSize({width:390,height:844});await page.click('#focus');assert(await page.locator('#exitFocus').isVisible());await page.click('#exitFocus');
  await page.setViewportSize({width:1440,height:960});await page.selectOption('#rightMode','compiled');await page.click('#compile');
  await page.waitForFunction(()=>document.querySelectorAll('#pdf .pdf-page').length===4,null,{timeout:150000});
  await page.waitForSelector('#pdf .textLayer span');
  assert((await page.locator('#pages').textContent()).includes('1 / 4'));
  await page.locator('#pdf').evaluate(el=>el.scrollTop=el.scrollHeight-el.clientHeight);
  await page.waitForSelector('#pdf [data-page="4"] canvas');
  await page.waitForFunction(()=>document.querySelector('#pages').textContent.startsWith('4 / 4'));
  await page.click('#zoomIn');await page.waitForSelector('#pdf [data-page="4"] canvas');
  await page.waitForFunction(()=>document.querySelector('#pages').textContent.includes('120%'));
  assert((await page.locator('#pages').textContent()).startsWith('4 / 4'));
  await page.click('#previous');await page.waitForFunction(()=>document.querySelector('#pages').textContent.startsWith('3 / 4'));
  const updatedPDF=page.waitForResponse(response=>response.url().includes(`/api/projects/${pid}/pdf?v=`),{timeout:150000});
  await page.click('#compile');await updatedPDF;await page.waitForSelector('#pdf [data-page="3"] canvas');
  assert((await page.locator('#pages').textContent()).startsWith('3 / 4'));
  // Recompiling while an image is shown must preserve the PDF's reading position.
  await open('figuras/diagrama.SVG');await page.waitForFunction(()=>document.querySelector('#imagePreview')?.naturalWidth===320);
  const backgroundPDF=page.waitForResponse(response=>response.url().includes(`/api/projects/${pid}/pdf?v=`),{timeout:150000});
  await page.click('#compile');await backgroundPDF;
  await page.selectOption('#rightMode','compiled');await page.waitForSelector('#pdf [data-page="3"] canvas');
  await page.waitForFunction(()=>document.querySelector('#pages').textContent.startsWith('3 / 4'));
  // Preview and folder state survive reload, and text edits still autosave.
  await page.reload();await page.waitForSelector('#pdf [data-page="1"] canvas',{timeout:30000});
  assert(await row('figuras/diagrama.SVG').isVisible());
  await open('capitulos');await open('capitulos/parte/intro.tex');
  await page.locator('#editor .cm-content').click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' saved');
  await page.waitForFunction(()=>document.querySelector('#message').textContent==='Salvo no disco');
  const saved=await page.request.get(`${base}/api/projects/${pid}/file?path=capitulos/parte/intro.tex`);assert.equal((await saved.json()).content,'Introduction saved');
  await open('figuras/diagrama.SVG');await page.waitForFunction(()=>document.querySelector('#imagePreview')?.naturalWidth===320);
  if(process.env.NEXOTEX_SCREENSHOT)await page.screenshot({path:process.env.NEXOTEX_SCREENSHOT,fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: pastas expansíveis, busca com ancestrais, ícones, prévia SVG, erro de imagem, foco no topo, PDF contínuo de 4 páginas, rolagem, zoom, recompilação, recarga e autosave.');
} finally {
  if(pid)await page.request.delete(`${base}/api/projects/${pid}`);
  await browser.close();
}
