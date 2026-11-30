export function showFileActions({path,directory=false,draft=false,onAction}){
  const dialog=document.createElement('dialog');dialog.id='fileActionsDialog';dialog.className='file-actions-dialog';
  dialog.setAttribute('aria-labelledby','fileActionsTitle');
  dialog.innerHTML='<h2 id="fileActionsTitle"></h2><p id="fileActionsPath"></p><div id="fileActionChoices"><button type="button" data-action="move">Renomear ou mover</button><button type="button" data-action="duplicate">Duplicar</button><button type="button" data-action="delete" class="danger">Excluir</button></div><form id="fileActionForm" hidden><label id="fileDestinationLabel">Novo caminho<input id="fileDestination" required maxlength="500" autocomplete="off"></label><p id="fileDeleteDescription" hidden></p><p id="fileActionError" role="alert" hidden></p><div class="dialog-actions"><button type="button" id="fileActionBack">Voltar</button><button type="submit" id="fileActionConfirm">Confirmar</button></div></form><div class="dialog-actions"><button type="button" id="fileActionCancel">Cancelar</button></div>';
  document.body.append(dialog);
  const $=id=>dialog.querySelector(`#${id}`);
  $('fileActionsTitle').textContent=directory?'Gerenciar pasta':draft?'Gerenciar rascunho':'Gerenciar arquivo';$('fileActionsPath').textContent=path;
  dialog.querySelector('[data-action="duplicate"]').hidden=!draft;
  let action,busy=false;
  return new Promise(resolve=>{
    const finish=result=>{dialog.close();dialog.remove();resolve(result);};
    function choose(next){
      action=next;$('fileActionChoices').hidden=true;$('fileActionForm').hidden=false;$('fileActionError').hidden=true;
      const deleting=action==='delete';$('fileDestinationLabel').hidden=deleting;$('fileDestination').required=!deleting;$('fileDeleteDescription').hidden=!deleting;
      $('fileDestination').value=action==='duplicate'?path.replace(/\.md$/i,'-copia.md'):path;
      $('fileDeleteDescription').textContent=directory?'Excluir esta pasta e todos os arquivos e subpastas dentro dela? Esta ação não pode ser desfeita.':'Excluir este arquivo permanentemente? Esta ação não pode ser desfeita.';
      $('fileActionConfirm').textContent=deleting?'Excluir permanentemente':action==='duplicate'?'Criar cópia':'Salvar novo caminho';$('fileActionConfirm').classList.toggle('danger',deleting);
      if(deleting)$('fileActionBack').focus();else{$('fileDestination').focus();$('fileDestination').select();}
    }
    for(const button of dialog.querySelectorAll('[data-action]'))button.onclick=()=>choose(button.dataset.action);
    $('fileActionBack').onclick=()=>{$('fileActionForm').hidden=true;$('fileActionChoices').hidden=false;dialog.querySelector(`[data-action="${action}"]`).focus();};
    $('fileActionCancel').onclick=()=>{if(!busy)finish(false);};
    dialog.oncancel=event=>{event.preventDefault();if(!busy)finish(false);};
    $('fileActionForm').onsubmit=async event=>{
      event.preventDefault();if(busy)return;
      const destination=$('fileDestination').value.trim();
      if(action!=='delete'&&(!destination||destination===path)){$('fileActionError').textContent='Informe um caminho diferente do atual.';$('fileActionError').hidden=false;return;}
      busy=true;for(const control of dialog.querySelectorAll('button,input'))control.disabled=true;$('fileActionError').hidden=true;
      try{await onAction(action,destination);finish(true);}
      catch(error){$('fileActionError').textContent=error.message;$('fileActionError').hidden=false;}
      finally{busy=false;for(const control of dialog.querySelectorAll('button,input'))control.disabled=false;}
    };
    dialog.showModal();
  });
}
