
    /* ------------------ Data model & storage helpers ------------------ */
    // We'll store notes as an array in localStorage under key 'keep_notes_v1'
    const STORAGE_KEY = 'keep_notes_v1';

    // Generate a simple unique id for notes
    const uid = () => 'n_' + Math.random().toString(36).slice(2,9);

    // Load notes from storage (or return empty array)
    function loadNotes(){
      try{
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
      }catch(e){
        console.error('failed to parse notes', e);
        return [];
      }
    }

    // Save notes array to storage
    function saveNotes(notes){
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    }

    /* ------------------ Default colors available for notes ------------------ */
    const COLORS = ['#ffffff','#f28b82','#fbbc04','#fff475','#ccff90','#a7ffeb','#cbf0f8','#aecbfa','#d7aefb','#fdcfe8'];

    /* ------------------ App state ------------------ */
    let notes = loadNotes();
    let currentView = 'all'; // all, archived, trash
    let editingNoteId = null;

    /* ------------------ DOM references ------------------ */
    const notesGrid = document.getElementById('notes-grid');
    const addBtn = document.getElementById('add-note');
    const titleInput = document.getElementById('note-title');
    const bodyInput = document.getElementById('note-body');
    const composerSwatches = document.getElementById('composer-swatches');
    const editSwatches = document.getElementById('edit-swatches');
    const searchInput = document.getElementById('search');
    const viewLabel = document.getElementById('view-label');
    const modal = document.getElementById('modal');
    const editTitle = document.getElementById('edit-title');
    const editBody = document.getElementById('edit-body');
    const saveEditBtn = document.getElementById('save-edit');
    const cancelEditBtn = document.getElementById('cancel-edit');
    const showArchivedBtn = document.getElementById('show-archived');
    const showTrashBtn = document.getElementById('show-trash');

    /* ------------------ Initialize color swatches in composer & editor ------------------ */
    function initSwatches(){
      COLORS.forEach(c => {
        const s = document.createElement('div');
        s.className = 'swatch';
        s.style.background = c;
        s.title = c;
        s.addEventListener('click', () => {
          // clicking a swatch sets composer color (visual highlight)
          composerSelectedColor = c;
          composerSwatches.querySelectorAll('.swatch').forEach(x=> x.style.outline='');
          s.style.outline = '3px solid rgba(0,0,0,0.08)';
        });
        composerSwatches.appendChild(s);
      });

      // editor swatches (duplicate nodes so selection is independent)
      COLORS.forEach(c => {
        const s = document.createElement('div');
        s.className = 'swatch';
        s.style.background = c;
        s.title = c;
        s.addEventListener('click', () => {
          if(!editingNoteId) return;
          updateNoteColor(editingNoteId, c);
          modal.classList.remove('open');
        });
        editSwatches.appendChild(s);
      });
    }

    // composer selected color default
    let composerSelectedColor = COLORS[0];

    /* ------------------ Note model helpers ------------------ */
    function createNoteObject({title='',body='',color=COLORS[0],checklist=null,image=null,reminder=null} = {}){
      return {
        id: uid(),
        title: title || '',
        body: body || '',
        color: color || COLORS[0],
        pinned: false,
        archived: false,
        trashed: false,
        checklist: checklist || null, // array of {text,checked}
        image: image || null,
        reminder: reminder || null,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    }

    /* ------------------ CRUD operations ------------------ */
    function addNoteFromComposer(){
      const t = titleInput.value.trim();
      const b = bodyInput.value.trim();
      if(!t && !b) return; // ignore empty notes
      const note = createNoteObject({title:t, body:b, color:composerSelectedColor});
      notes.unshift(note); // add to front
      saveNotes(notes);
      renderNotes();
      // reset composer
      titleInput.value = '';
      bodyInput.value = '';
      composerSelectedColor = COLORS[0];
      composerSwatches.querySelectorAll('.swatch').forEach(x=> x.style.outline='');
    }

    function updateNote(id, patch){
      const i = notes.findIndex(n => n.id===id);
      if(i===-1) return;
      notes[i] = {...notes[i], ...patch, updatedAt: Date.now()};
      saveNotes(notes);
      renderNotes();
    }

    function updateNoteColor(id, color){
      updateNote(id, {color});
    }

    function togglePin(id){
      const n = notes.find(x=>x.id===id); if(!n) return;
      updateNote(id,{pinned:!n.pinned});
    }

    function toggleArchive(id){
      const n = notes.find(x=>x.id===id); if(!n) return;
      updateNote(id,{archived:!n.archived});
    }

    function moveToTrash(id){
      const n = notes.find(x=>x.id===id); if(!n) return;
      updateNote(id,{trashed:true});
    }

    function restoreFromTrash(id){
      updateNote(id,{trashed:false});
    }

    function permanentlyDelete(id){
      notes = notes.filter(x=>x.id!==id);
      saveNotes(notes);
      renderNotes();
    }

    /* ------------------ Rendering notes heavily using DOM methods ------------------ */
    function clearChildren(el){ while(el.firstChild) el.removeChild(el.firstChild); }

    function renderNotes(){
      clearChildren(notesGrid);

      // filter according to current view (all / archived / trash) and search
      const q = searchInput.value.trim().toLowerCase();
      let visible = notes.filter(n => {
        if(currentView === 'archived') return n.archived && !n.trashed;
        if(currentView === 'trash') return n.trashed;
        // default: all notes (not archived, not trashed)
        return !n.archived && !n.trashed;
      });

      if(q){
        visible = visible.filter(n => {
          const hay = (n.title + ' ' + n.body + (n.checklist ? n.checklist.map(i=>i.text).join(' ') : '') + (n.image||'')).toLowerCase();
          return hay.includes(q);
        });
      }

      // sort: pinned first, then recent
      visible.sort((a,b)=> (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));

      visible.forEach(n => {
        const card = document.createElement('article');
        card.className = 'note';
        card.style.background = n.color;
        if(n.pinned) card.classList.add('pinned');

        // title
        if(n.title) {
          const h = document.createElement('h3');
          h.textContent = n.title;
          card.appendChild(h);
        }

        // body
        if(n.body){
          const p = document.createElement('p');
          p.textContent = n.body;
          card.appendChild(p);
        }

        // checklist
        if(n.checklist && Array.isArray(n.checklist)){
          const ul = document.createElement('ul');
          ul.style.paddingLeft = '18px';
          ul.style.marginTop = '8px';
          n.checklist.forEach((item, idx) => {
            const li = document.createElement('li');
            const cb = document.createElement('input'); cb.type='checkbox'; cb.checked = !!item.checked;
            cb.addEventListener('change', () => {
              item.checked = cb.checked;
              updateNote(n.id, {checklist: n.checklist});
            });
            li.appendChild(cb);
            const span = document.createElement('span');
            span.textContent = ' ' + item.text;
            li.appendChild(span);
            ul.appendChild(li);
          });
          card.appendChild(ul);
        }

        // image (if present)
        if(n.image){
          const img = document.createElement('img');
          img.src = n.image; img.alt = 'note image';
          img.style.width = '100%';
          img.style.maxHeight = '180px';
          img.style.objectFit = 'cover';
          img.style.borderRadius = '8px';
          img.style.marginTop = '8px';
          card.appendChild(img);
        }

        // reminder (simple display)
        if(n.reminder){
          const r = document.createElement('div');
          r.className = 'small';
          r.textContent = 'Reminder: ' + (new Date(n.reminder)).toLocaleString();
          r.style.marginTop = '8px';
          card.appendChild(r);
        }

        // actions
        const actions = document.createElement('div');
        actions.className = 'note-actions';

        // pin/unpin
        const pinBtn = document.createElement('button'); pinBtn.className='panel-btn'; pinBtn.title='Pin'; pinBtn.textContent = n.pinned ? 'Unpin' : 'Pin';
        pinBtn.addEventListener('click', (ev) => { ev.stopPropagation(); togglePin(n.id); });
        actions.appendChild(pinBtn);

        // color picker (drop simple inline palette)
        const colorPicker = document.createElement('div'); colorPicker.className='panel-btn'; colorPicker.title='Change color'; colorPicker.textContent = 'Color';
        colorPicker.addEventListener('click', (ev)=>{
          ev.stopPropagation();
          // show quick palette
          const pal = document.createElement('div'); pal.style.display='flex'; pal.style.gap='6px'; pal.style.marginTop='6px';
          COLORS.forEach(c=>{
            const s = document.createElement('div'); s.className='swatch'; s.style.background=c; s.addEventListener('click', (e)=>{ e.stopPropagation(); updateNoteColor(n.id, c); });
            pal.appendChild(s);
          });
          // temporarily append palette
          if(colorPicker._palette){ colorPicker._palette.remove(); colorPicker._palette = null; }
          else{ colorPicker._palette = pal; colorPicker.appendChild(pal); setTimeout(()=>{ if(colorPicker._palette) colorPicker._palette.remove(); colorPicker._palette=null; }, 5000); }
        });
        actions.appendChild(colorPicker);

        // archive
        const archBtn = document.createElement('button'); archBtn.className='panel-btn'; archBtn.textContent = n.archived ? 'Unarchive' : 'Archive';
        archBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); toggleArchive(n.id); });
        actions.appendChild(archBtn);

        // delete (move to trash)
        if(!n.trashed){
          const delBtn = document.createElement('button'); delBtn.className='panel-btn'; delBtn.textContent='Delete';
          delBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); moveToTrash(n.id); });
          actions.appendChild(delBtn);
        } else {
          // trashed state: restore or delete permanently
          const restoreBtn = document.createElement('button'); restoreBtn.className='panel-btn'; restoreBtn.textContent='Restore';
          restoreBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); restoreFromTrash(n.id); });
          actions.appendChild(restoreBtn);

          const permBtn = document.createElement('button'); permBtn.className='panel-btn'; permBtn.textContent='Delete permanently';
          permBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); if(confirm('Delete permanently?')) permanentlyDelete(n.id); });
          actions.appendChild(permBtn);
        }

        // edit: clicking the card opens editor modal
        card.addEventListener('click', () => openEditor(n.id));

        card.appendChild(actions);

        notesGrid.appendChild(card);
      });

      // update view label
      viewLabel.textContent = currentView === 'all' ? 'All Notes' : (currentView === 'archived' ? 'Archived' : 'Trash');
    }

    /* ------------------ Editor modal functions ------------------ */
    function openEditor(id){
      const n = notes.find(x=>x.id===id); if(!n) return;
      editingNoteId = id;
      editTitle.value = n.title;
      editBody.value = n.body;
      modal.classList.add('open');
    }

    saveEditBtn.addEventListener('click', () => {
      if(!editingNoteId) return;
      updateNote(editingNoteId, {title: editTitle.value.trim(), body: editBody.value.trim()});
      editingNoteId = null; modal.classList.remove('open');
    });
    cancelEditBtn.addEventListener('click', () => { editingNoteId = null; modal.classList.remove('open'); });

    /* ------------------ Composer interactions for checklist/image/reminder ------------------ */
    document.getElementById('btn-checklist').addEventListener('click', ()=>{
      // convert composer body into a checklist input area
      const text = bodyInput.value.trim();
      const nodes = text ? text.split('\n').map(l=>l.trim()).filter(Boolean) : [''];
      // prompt simple checklist creation
      const checklist = nodes.map(t => ({text: t, checked: false}));
      const note = createNoteObject({title: titleInput.value.trim(), checklist, color:composerSelectedColor});
      notes.unshift(note);
      saveNotes(notes);
      renderNotes();
      titleInput.value=''; bodyInput.value='';
    });

    document.getElementById('btn-image').addEventListener('click', ()=>{
      const url = prompt('Enter image URL (direct link):');
      if(!url) return;
      const note = createNoteObject({title: titleInput.value.trim(), body: bodyInput.value.trim(), image: url, color:composerSelectedColor});
      notes.unshift(note);
      saveNotes(notes);
      renderNotes();
      titleInput.value=''; bodyInput.value='';
    });

    document.getElementById('btn-reminder').addEventListener('click', ()=>{
      const dt = prompt('Enter reminder date/time (YYYY-MM-DD HH:MM) in your local time');
      if(!dt) return;
      const timestamp = new Date(dt.replace(' ', 'T'));
      if(isNaN(timestamp)) { alert('Invalid date'); return; }
      const note = createNoteObject({title: titleInput.value.trim(), body: bodyInput.value.trim(), reminder: timestamp.toISOString(), color:composerSelectedColor});
      notes.unshift(note); saveNotes(notes); renderNotes(); titleInput.value=''; bodyInput.value='';
    });

    /* ------------------ Search & view toggles ------------------ */
    searchInput.addEventListener('input', () => renderNotes());
    showArchivedBtn.addEventListener('click', ()=>{ currentView = currentView === 'archived' ? 'all' : 'archived'; renderNotes(); });
    showTrashBtn.addEventListener('click', ()=>{ currentView = currentView === 'trash' ? 'all' : 'trash'; renderNotes(); });

    /* ------------------ Composer add button ------------------ */
    addBtn.addEventListener('click', addNoteFromComposer);

    // also add on ctrl+enter in body
    bodyInput.addEventListener('keydown', (e)=>{ if(e.key === 'Enter' && e.ctrlKey) addNoteFromComposer(); });

    /* ------------------ Simple reminder checking (runs only while page is open) ------------------ */
    function checkReminders(){
      const now = Date.now();
      notes.forEach(n => {
        if(n.reminder && !n.trashed){
          const t = new Date(n.reminder).getTime();
          if(t <= now && !n._reminded){
            // mark as reminded so we don't spam
            n._reminded = true;
            alert('Reminder: ' + (n.title || n.body || 'Untitled note'));
            saveNotes(notes);
          }
        }
      });
    }
    setInterval(checkReminders, 60_000);

    /* ------------------ Init app ------------------ */
    initSwatches();
    renderNotes();

    // seed demo note if storage empty (helpful for first run)
    if(!notes.length){
      notes.push(createNoteObject({title:'Welcome to Keep Clone', body:'Try creating notes, checklists, pin notes, archive, and delete. Use the color palette to change colors. Search works too!'}));
      saveNotes(notes); renderNotes();
    }

    /* ------------------ Extra helpful keyboard shortcuts ------------------ */
    document.addEventListener('keydown', (e)=>{
      // Ctrl+K focuses search
      if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k'){
        e.preventDefault(); searchInput.focus();
      }
    });

    /* ------------------ End of script ------------------ */
