import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1440,height:960}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const base=process.env.NEXOTEX_URL||'http://localhost:8000';let pid;
const row=path=>page.locator('#tree .tree-row').filter({has:page.locator(`button.file[title="${path}"]`)});
const draftRow=path=>page.locator('#draftTree .tree-row').filter({has:page.locator('button.file',{hasText:path.replace(/^rascunhos\//,'')})});
const getFile=async path=>page.request.get(`${base}/api/projects/${pid}/file?path=${encodeURIComponent(path)}`);
const saveFile=async(path,content)=>assert((await page.request.put(`${base}/api/projects/${pid}/file`,{data:{path,content}})).ok());
async function menu(path,draft=false){await (draft?draftRow(path).locator('button').last():row(path).locator('.tree-menu')).click();await page.waitForSelector('#fileActionsDialog[open]');assert.equal(await page.locator('#fileActionsPath').textContent(),path);}
async function remove(path,draft=false){await menu(path,draft);await page.click('[data-action="delete"]');await page.click('#fileActionConfirm');await page.waitForSelector('#fileActionsDialog',{state:'detached'});}
try {
  const created=await page.request.post(`${base}/api/projects`,{data:{name:'Exclusão e abas'}});pid=(await created.json()).id;
  await saveFile('second.tex','Second document');await saveFile('pasta/filho.tex','Child');
  await saveFile('figura.svg','<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>');
  assert((await page.request.post(`${base}/api/projects/${pid}/drafts`,{data:{path:'rascunhos/nota.md',content:'# Note'}})).ok());
  await page.goto(base);await page.selectOption('#projects',pid);await page.waitForFunction(()=>document.querySelector('#fileLabel').textContent==='main.tex');
  // Closing an inactive tab preserves the active editor; closing the last tab preserves the project and disk files.
  await row('second.tex').locator('.file').click();await page.getByRole('button',{name:'Fechar main.tex',exact:true}).click();
  assert.equal(await page.locator('#fileLabel').textContent(),'second.tex');
  await page.locator('#editor .cm-content').click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' saved before close');
  await page.getByRole('button',{name:'Fechar second.tex',exact:true}).click();await page.waitForSelector('#noFileOpen:not([hidden])');
  assert.equal((await (await getFile('second.tex')).json()).content,'Second document saved before close');assert((await getFile('main.tex')).ok());
  assert.equal(await page.locator('#projects').inputValue(),pid);assert.equal(await page.locator('#tabs .editor-tab').count(),0);
  assert(!(await page.locator('#editor').isVisible()));assert(await page.locator('#emptyNewFile').isVisible());
  await row('main.tex').locator('.file').click();await row('second.tex').locator('.file').click();
  await page.getByRole('button',{name:'Fechar second.tex',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#fileLabel').textContent==='main.tex');
  // Cancel a deletion with an image open: nothing is changed or closed.
  await row('figura.svg').locator('.file').click();await page.waitForFunction(()=>document.querySelector('#imagePreview')?.naturalWidth===20);
  await menu('figura.svg');await page.click('[data-action="delete"]');await page.click('#fileActionCancel');assert((await getFile('figura.svg')).ok());assert(await page.locator('#imagePreview').isVisible());
  await remove('figura.svg');assert.equal((await getFile('figura.svg')).status(),404);assert.equal(await row('figura.svg').count(),0);assert.equal(await page.locator('#rightMode').inputValue(),'compiled');
  // Rename and surface a real server error within the dialog without closing the active tab.
  await menu('second.tex');await page.click('[data-action="move"]');await page.fill('#fileDestination','main.tex');await page.click('#fileActionConfirm');
  await page.waitForSelector('#fileActionError:not([hidden])');assert((await getFile('second.tex')).ok());await page.click('#fileActionCancel');
  await menu('second.tex');await page.click('[data-action="move"]');await page.fill('#fileDestination','renamed.tex');await page.click('#fileActionConfirm');await page.waitForSelector('#fileActionsDialog',{state:'detached'});assert((await getFile('renamed.tex')).ok());
  await remove('renamed.tex');assert.equal((await getFile('renamed.tex')).status(),404);
  // Deleting a folder removes its children; deleting a draft removes its tab and metadata.
  await remove('pasta');assert.equal((await getFile('pasta/filho.tex')).status(),404);
  await draftRow('rascunhos/nota.md').locator('.file').click();await page.waitForSelector('#draftBar:not([hidden])');
  await menu('rascunhos/nota.md',true);await page.click('[data-action="duplicate"]');await page.click('#fileActionConfirm');await page.waitForSelector('#fileActionsDialog',{state:'detached'});
  assert((await getFile('rascunhos/nota-copia.md')).ok());
  await remove('rascunhos/nota-copia.md',true);await remove('rascunhos/nota.md',true);
  assert.equal((await getFile('rascunhos/nota.md')).status(),404);assert.equal(await page.locator('#draftTree button.file').count(),0);
  await remove('main.tex');await page.waitForSelector('#noFileOpen:not([hidden])');
  // Wait beyond autosave to ensure deleted files are not recreated.
  await page.waitForTimeout(1000);assert.equal((await getFile('main.tex')).status(),404);assert.equal((await getFile('rascunhos/nota.md')).status(),404);
  await page.reload();await page.waitForSelector('#noFileOpen:not([hidden])');assert.equal(await page.locator('#projects').inputValue(),pid);
  assert.deepEqual(errors,[]);
  console.log('PASS: fechar abas ativas/inativas, salvar ao fechar, estado vazio, cancelar exclusão, excluir TeX/imagem/pasta/rascunho, renomear, duplicar, erro visível e persistência sem recriação.');
} finally {if(pid)await page.request.delete(`${base}/api/projects/${pid}`);await browser.close();}
