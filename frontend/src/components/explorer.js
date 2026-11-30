const imagePattern=/\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i;
export const isImage=path=>imagePattern.test(path);

const documentShape='<path d="M5 2h9l5 5v15H5z"/><path d="M14 2v6h5"/>';
const icons={
  folder:'<path d="M3 6h7l2 2h9v12H3z"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  tex:documentShape+'<text x="12" y="17" text-anchor="middle" stroke="none" fill="currentColor" font-size="7">TeX</text>',
  pdf:documentShape+'<text x="12" y="17" text-anchor="middle" stroke="none" fill="currentColor" font-size="6">PDF</text>',
  file:documentShape+'<path d="M8 12h8M8 16h6"/>'
};

export function renderExplorer({container,files,query,expanded,activePath,main,onToggle,onOpen,onManage}){
  const root={children:new Map()};
  for(const file of files){
    let parent=root;
    const parts=file.path.split('/');
    parts.forEach((name,index)=>{
      if(!parent.children.has(name))parent.children.set(name,{name,path:parts.slice(0,index+1).join('/'),directory:index<parts.length-1||file.directory,children:new Map()});
      parent=parent.children.get(name);
    });
  }
  const term=query.trim().toLowerCase();
  const matches=node=>node.path.toLowerCase().includes(term)||[...node.children.values()].some(matches);
  function render(parent,target,depth){
    const nodes=[...parent.children.values()].sort((a,b)=>Number(b.directory)-Number(a.directory)||a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
    for(const node of nodes){
      if(term&&!matches(node))continue;
      const open=!!term||expanded.has(node.path);
      const row=document.createElement('div');row.className='tree-row';row.dataset.path=node.path;row.style.setProperty('--depth',depth);
      const button=document.createElement('button');button.type='button';button.className='file'+(node.path===activePath?' active':'');button.title=node.path;
      const arrow=document.createElement('span');arrow.className='tree-arrow';arrow.textContent=node.directory?(open?'▾':'▸'):'';arrow.setAttribute('aria-hidden','true');
      const kind=node.directory?'folder':isImage(node.path)?'image':/\.tex$/i.test(node.path)?'tex':/\.pdf$/i.test(node.path)?'pdf':'file';
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.classList.add('tree-icon',`icon-${kind}`);icon.innerHTML=icons[kind];
      const label=document.createElement('span');label.className='tree-label';label.textContent=node.name;
      button.append(arrow,icon,label);
      if(node.path===main){const star=document.createElement('span');star.className='tree-main';star.textContent='★';star.title='Arquivo principal';button.append(star);}
      if(node.directory)button.setAttribute('aria-expanded',String(open));
      button.onclick=()=>node.directory?onToggle(node.path):onOpen(node.path);
      const menu=document.createElement('button');menu.type='button';menu.className='tree-menu';menu.textContent='···';menu.title=`Mover ou excluir ${node.name}`;menu.setAttribute('aria-label',menu.title);menu.onclick=()=>onManage(node.path);
      row.append(button,menu);target.append(row);
      if(node.directory&&open){const group=document.createElement('div');group.className='tree-children';render(node,group,depth+1);target.append(group);}
    }
  }
  container.replaceChildren();render(root,container,0);
  if(term&&!container.childElementCount){const empty=document.createElement('p');empty.className='muted';empty.textContent='Nenhum arquivo encontrado.';container.append(empty);}
}
