import 'pdfjs-dist/web/pdf_viewer.css';
import {getDocument, GlobalWorkerOptions, TextLayer} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = worker;
export class PDFViewer {
  constructor(container,status,{continuous=false}={}){
    this.container=container;this.status=status;this.continuous=continuous;this.page=1;this.zoom=1.1;this.chain=Promise.resolve();this.epoch=0;this.loadId=0;this.slots=[];
    container.classList.toggle('pdf-continuous',continuous);
    if(continuous)container.addEventListener('scroll',()=>{if(this.scrollFrame)return;this.scrollFrame=requestAnimationFrame(()=>{this.scrollFrame=null;this.updatePage();});},{passive:true});
    if(continuous){this.resizeObserver=new ResizeObserver(()=>{
      if(!this.pendingPosition||!container.clientHeight||!this.slots.length)return;
      const {page,fraction}=this.pendingPosition;this.pendingPosition=null;
      const slot=this.slots[Math.min(page,this.slots.length)-1];container.scrollTop=this.pageTop(slot)+fraction*slot.viewport.height;this.notify();
    });this.resizeObserver.observe(container);}
  }
  async load(url,reset=false){
    const loadId=++this.loadId;
    const doc=await getDocument(url).promise;
    if(loadId!==this.loadId){await doc.destroy();return;}
    const old=this.doc;this.doc=doc;
    if(reset)this.page=1;
    this.page=Math.min(this.page,doc.numPages);
    try{await this.render(reset);}finally{if(old)await old.destroy();}
  }
  async clear(){
    this.loadId++;this.epoch++;this.observer?.disconnect();this.slots=[];this.pendingPosition=null;
    const old=this.doc;this.doc=null;this.container.replaceChildren();
    await this.chain.catch(()=>{});if(old)await old.destroy();
  }
  notify(){if(this.doc)this.status(`${this.page} / ${this.doc.numPages} · ${Math.round(this.zoom*100)}%`);}
  pageTop(slot){return slot.wrapper.getBoundingClientRect().top-this.container.getBoundingClientRect().top+this.container.scrollTop;}
  updatePage(){
    if(!this.doc||!this.slots.length||!this.container.getClientRects().length)return;
    let page=1;
    for(const slot of this.slots){if(this.pageTop(slot)<=this.container.scrollTop+40)page=slot.number;else break;}
    if(page!==this.page){this.page=page;this.notify();}
  }
  render(reset=false){
    const epoch=++this.epoch,doc=this.doc,zoom=this.zoom;
    this.observer?.disconnect();
    const current=this.slots[this.page-1];
    const offset=!reset&&current?(this.pendingPosition?.fraction??Math.max(0,(this.container.scrollTop-this.pageTop(current))/(current.wrapper.offsetHeight||current.viewport.height))):0;
    this.chain=this.chain.catch(()=>{}).then(async()=>{
      if(!doc||epoch!==this.epoch)return;
      if(!this.continuous){
        const page=await doc.getPage(this.page),slot=this.makeSlot(page,this.page,zoom);
        if(epoch!==this.epoch)return;this.container.replaceChildren(slot.wrapper);
        await this.paint(slot,epoch);if(epoch!==this.epoch)return;
        this.container.replaceChildren(slot.wrapper);this.notify();return;
      }
      const slots=[],fragment=document.createDocumentFragment();
      for(let number=1;number<=doc.numPages;number++){
        const page=await doc.getPage(number);if(epoch!==this.epoch)return;
        const slot=this.makeSlot(page,number,zoom);slots.push(slot);fragment.append(slot.wrapper);
      }
      if(epoch!==this.epoch)return;
      this.slots=slots;this.container.replaceChildren(fragment);
      const selected=slots[this.page-1];
      this.pendingPosition=this.container.clientHeight?null:{page:this.page,fraction:offset};
      this.container.scrollTop=reset?0:this.pageTop(selected)+offset*selected.wrapper.offsetHeight;
      this.notify();await this.paint(selected,epoch);if(epoch!==this.epoch)return;
      // Keep canvases near the viewport; page placeholders preserve scroll geometry.
      this.observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
          const slot=slots[Number(entry.target.dataset.page)-1];
          slot.visible=entry.isIntersecting;
          if(entry.isIntersecting){
            if(slot.rendered||slot.queued)continue;slot.queued=true;
            this.chain=this.chain.catch(()=>{}).then(async()=>{
              if(epoch!==this.epoch||!slot.visible){slot.queued=false;return;}
              try{await this.paint(slot,epoch);}catch(error){if(epoch===this.epoch)this.status(`Não foi possível renderizar a página ${slot.number}.`);console.error(error);}finally{slot.queued=false;if(!slot.visible){slot.wrapper.replaceChildren();slot.rendered=false;}}
            });
          }else if(slot.rendered){slot.wrapper.replaceChildren();slot.rendered=false;}
        }
      },{root:this.container,rootMargin:'800px 0px'});
      for(const slot of slots)this.observer.observe(slot.wrapper);
    });return this.chain;
  }
  makeSlot(page,number,zoom){
    const viewport=page.getViewport({scale:zoom}),wrapper=document.createElement('div');
    wrapper.className='pdf-page';wrapper.dataset.page=number;wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label',`Página ${number}`);
    wrapper.style.width=`${viewport.width}px`;wrapper.style.height=`${viewport.height}px`;wrapper.style.setProperty('--scale-factor',zoom);
    return {page,number,viewport,wrapper,rendered:false,queued:false};
  }
  async paint(slot,epoch){
    if(epoch!==this.epoch||slot.rendered)return;
    const {page,viewport,wrapper}=slot,canvas=document.createElement('canvas'),ratio=Math.min(devicePixelRatio,2);
    canvas.width=Math.ceil(viewport.width*ratio);canvas.height=Math.ceil(viewport.height*ratio);canvas.style.width=`${viewport.width}px`;canvas.style.height=`${viewport.height}px`;
    await page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[ratio,0,0,ratio,0,0]}).promise;
    if(epoch!==this.epoch)return;
    const text=document.createElement('div');text.className='textLayer';
    wrapper.replaceChildren(canvas,text);
    await new TextLayer({textContentSource:await page.getTextContent(),container:text,viewport}).render();
    if(epoch!==this.epoch)return;
    slot.rendered=true;
  }
  async navigate(delta){
    if(!this.doc)return;this.page=Math.max(1,Math.min(this.doc.numPages,this.page+delta));
    if(this.continuous&&this.slots.length){this.container.scrollTop=this.pageTop(this.slots[this.page-1]);this.notify();}
    else await this.render();
  }
  async scale(delta){this.zoom=Math.max(.4,Math.min(2.5,this.zoom+delta));await this.render();}
}
