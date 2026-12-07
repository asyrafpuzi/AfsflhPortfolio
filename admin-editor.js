const editorConfig = window.ARTASUFLET_SUPABASE || {};
const EDITOR_API = editorConfig.functionUrl;

if (EDITOR_API) {
  const finishPortfolioLoading = () => document.documentElement.classList.remove('portfolio-loading');
  const tokenKey = 'artasuflet-admin-token';
  const state = {
    active: false,
    selectedImage: null,
    manager: null,
    editingIndex: null,
    data: { content: {}, services: [], projects: [] }
  };
  const textSelector = 'header .logo > span:last-child, header nav a, header .mobile-nav a, main > section:not(#projects):not(.services) .small-label, main > section:not(#projects):not(.services) h1, main > section:not(#projects):not(.services) h2, main > section:not(#projects):not(.services) h3, main > section:not(#projects):not(.services) p, main > section:not(#projects):not(.services) strong, main > section:not(#projects):not(.services) b, main > section:not(#projects):not(.services) .role, main > section:not(#projects):not(.services) .line-icon, main > section:not(#projects):not(.services) .contact-button, footer .footer-logo strong, footer .footer-bottom > span, footer nav a';
  const textElements = [...document.querySelectorAll(textSelector)];
  const imageElements = [...document.querySelectorAll('main img')].filter((image) => !image.closest('.project-tile'));
  const linkElements = [...document.querySelectorAll('header a, footer a')];
  const footerTrigger = document.querySelector('.footer-bottom > span');
  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character]));
  const plainText = (value = '') => String(value).replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]+>/g, '').trim();

  textElements.forEach((element, index) => { element.dataset.remoteEditKey ||= `text-${index}`; });
  imageElements.forEach((element, index) => { element.dataset.remoteEditKey ||= `image-${index}`; });
  linkElements.forEach((element, index) => { element.dataset.remoteEditKey ||= `link-${index}`; });

  const shell = document.createElement('div');
  shell.innerHTML = `
    <div class="site-editor-modal" id="remote-editor-login" aria-hidden="true">
      <div class="editor-backdrop" data-remote-close></div>
      <div class="editor-login-card" role="dialog" aria-modal="true" aria-labelledby="remote-editor-title">
        <button class="editor-close" type="button" data-remote-close aria-label="Close">×</button>
        <p class="editor-kicker">ArtaSuflet admin</p>
        <h2 id="remote-editor-title">Unlock portfolio</h2>
        <p>Enter the admin passcode to edit this portfolio online.</p>
        <form id="remote-editor-login-form"><label>Passcode<input id="remote-editor-passcode" type="password" inputmode="numeric" autocomplete="off" required /></label><button class="contact-button" type="submit">UNLOCK</button></form>
        <p class="editor-error" id="remote-editor-error" role="alert"></p>
      </div>
    </div>
    <div class="site-editor-modal" id="remote-editor-manager" aria-hidden="true">
      <div class="editor-backdrop" data-manager-close></div>
      <div class="editor-manager-card" role="dialog" aria-modal="true" aria-labelledby="manager-title">
        <button class="editor-close" type="button" data-manager-close aria-label="Close">×</button>
        <p class="editor-kicker">ArtaSuflet content manager</p>
        <h2 id="manager-title">Manage content</h2>
        <div id="manager-list"></div>
        <button class="contact-button manager-add" type="button" id="manager-add">ADD NEW</button>
        <form id="manager-form" hidden></form>
      </div>
    </div>
    <div class="editor-toolbar" id="remote-editor-toolbar" aria-hidden="true">
      <strong>ADMIN EDIT MODE</strong><span class="editor-help">Click text to edit · double-click links · replace images · manage Services/Projects</span>
      <button type="button" id="remote-editor-save">SAVE ONLINE</button><button type="button" id="remote-editor-services">SERVICES</button><button type="button" id="remote-editor-projects">PROJECTS</button><button type="button" id="remote-editor-exit">EXIT</button><button type="button" id="remote-editor-signout">SIGN OUT</button>
      <input id="remote-editor-image-input" type="file" accept="image/*" hidden />
    </div>`;
  document.body.appendChild(shell);

  const loginModal = $('#remote-editor-login');
  const managerModal = $('#remote-editor-manager');
  const toolbar = $('#remote-editor-toolbar');
  const imageInput = $('#remote-editor-image-input');
  const managerForm = $('#manager-form');

  const api = async (action, { method = 'GET', body = null, auth = false, form = false } = {}) => {
    const headers = {};
    const currentToken = sessionStorage.getItem(tokenKey);
    if (auth && currentToken) headers['x-admin-token'] = currentToken;
    const options = { method, headers };
    const endpoint = `${EDITOR_API}?action=${encodeURIComponent(action)}`;
    if (body !== null) {
      if (form) options.body = body;
      else { headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
    }
    const response = await fetch(endpoint, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    return result;
  };

  const setError = (message) => { $('#remote-editor-error').textContent = message || ''; };
  const closeLogin = () => { loginModal.classList.remove('open'); loginModal.setAttribute('aria-hidden', 'true'); setError(''); };
  const openLogin = () => { loginModal.classList.add('open'); loginModal.setAttribute('aria-hidden', 'false'); setTimeout(() => $('#remote-editor-passcode')?.focus(), 30); };
  const setMode = (enabled) => {
    state.active = enabled;
    document.body.classList.toggle('editor-active', enabled);
    toolbar.setAttribute('aria-hidden', String(!enabled));
    textElements.forEach((element) => { element.contentEditable = enabled ? 'true' : 'false'; });
  };

  const captureContent = () => {
    const content = { texts: {}, images: {}, links: {} };
    textElements.forEach((element) => { content.texts[element.dataset.remoteEditKey] = element.innerHTML; });
    imageElements.forEach((element) => { content.images[element.dataset.remoteEditKey] = { src: element.src, alt: element.alt || '' }; });
    linkElements.forEach((element) => { content.links[element.dataset.remoteEditKey] = element.href; });
    return content;
  };

  const applyContent = (content) => {
    Object.entries(content?.texts || {}).forEach(([key, value]) => { const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`); if (element) element.innerHTML = value; });
    Object.entries(content?.images || {}).forEach(([key, value]) => { const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`); if (element && value) { element.src = value.src || value; element.alt = value.alt || element.alt; } });
    Object.entries(content?.links || {}).forEach(([key, value]) => { const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`); if (element && value) element.href = value; });
  };

  const captureServices = () => [...document.querySelectorAll('.services-grid > .service-card')].map((card, index) => ({
    id: card.dataset.serviceId || `service-${index}`, number: card.querySelector('.service-top b')?.textContent.trim() || `${String(index + 1).padStart(2, '0')}.`, icon: plainText(card.querySelector('.line-icon')?.innerHTML || ''), title: plainText(card.querySelector('h3')?.innerHTML || ''), description: plainText(card.querySelector('p')?.innerHTML || '')
  }));

  const captureProjects = () => [...document.querySelectorAll('.project-collage > .project-tile')].map((tile, index) => ({
    id: tile.dataset.projectId || `project-${index}`, title: tile.dataset.title || '', copy: tile.dataset.copy || '', captionTitle: plainText(tile.querySelector('.tile-caption b')?.innerHTML || ''), captionMeta: plainText(tile.querySelector('.tile-caption span')?.innerHTML || ''), image: tile.querySelector('img')?.src || '', imageAlt: tile.querySelector('img')?.alt || '', layout: [...tile.classList].find((name) => name.startsWith('tile-') && name !== 'tile-art') || 'tile-wide', artClass: [...(tile.querySelector('.tile-art')?.classList || [])].filter((name) => name !== 'tile-art').join(' ') || 'art-cream'
  }));

  const renderServices = (services) => {
    if (!Array.isArray(services) || !services.length) return;
    const grid = $('.services-grid');
    grid.innerHTML = services.map((service, index) => `<article class="service-card" data-service-id="${escapeHtml(service.id || `service-${index}`)}"><div class="service-top"><span class="line-icon">${escapeHtml(service.icon || '✒')}</span><b>${escapeHtml(service.number || `${String(index + 1).padStart(2, '0')}.`)}</b></div><h3>${escapeHtml(service.title || 'New service').replace(/\n/g, '<br>')}</h3><p>${escapeHtml(service.description || '')}</p></article>`).join('');
  };

  const renderProjects = (projects) => {
    if (!Array.isArray(projects) || !projects.length) return;
    const collage = $('.project-collage');
    collage.innerHTML = projects.map((project, index) => `<article class="project-tile ${escapeHtml(project.layout || 'tile-wide')} reveal" data-project-id="${escapeHtml(project.id || `project-${index}`)}" data-title="${escapeHtml(project.title || '')}" data-copy="${escapeHtml(project.copy || '')}"><div class="tile-art ${escapeHtml(project.artClass || 'art-cream')}"><img class="tile-photo" src="${escapeHtml(project.image || 'assets/cards.jpeg')}" alt="${escapeHtml(project.imageAlt || project.title || 'ArtaSuflet project')}"></div><div class="tile-caption"><b>${escapeHtml(project.captionTitle || project.title || 'PROJECT')}</b><span>${escapeHtml(project.captionMeta || '')}</span></div></article>`).join('');
    collage.querySelectorAll('.reveal').forEach((element) => element.classList.add('visible'));
  };

  const applyPortfolio = (portfolio) => {
    state.data = { content: portfolio.content || {}, services: portfolio.services || [], projects: portfolio.projects || [] };
    applyContent(state.data.content);
    renderServices(state.data.services);
    renderProjects(state.data.projects);
  };

  const uploadImage = async (file) => {
    const form = new FormData(); form.append('action', 'upload'); form.append('file', file);
    return (await api('upload', { method: 'POST', body: form, auth: true, form })).url;
  };

  const openManager = (kind) => {
    state.manager = kind;
    state.editingIndex = null;
    $('#manager-title').textContent = kind === 'services' ? 'Manage Services' : 'Manage Projects';
    managerModal.classList.add('open'); managerModal.setAttribute('aria-hidden', 'false');
    renderManagerList(); hideManagerForm();
  };
  const closeManager = () => { managerModal.classList.remove('open'); managerModal.setAttribute('aria-hidden', 'true'); };
  const renderManagerList = () => {
    const items = state.data[state.manager] || [];
    $('#manager-list').innerHTML = items.length ? items.map((item, index) => `<div class="manager-item"><div><strong>${escapeHtml(item.title || item.captionTitle || 'Untitled')}</strong><small>${escapeHtml(item.description || item.copy || item.captionMeta || '')}</small></div><div><button type="button" class="manager-edit" data-index="${index}">EDIT</button><button type="button" class="manager-delete" data-index="${index}">DELETE</button></div></div>`).join('') : '<p class="manager-empty">No entries yet. Add your first one.</p>';
  };
  const hideManagerForm = () => { managerForm.hidden = true; managerForm.innerHTML = ''; };
  const showManagerForm = (index = null) => {
    state.editingIndex = index;
    const item = index === null ? {} : state.data[state.manager][index];
    managerForm.hidden = false;
    if (state.manager === 'services') {
      managerForm.innerHTML = `<label>Title<input name="title" required value="${escapeHtml(item.title || '')}"></label><label>Number<input name="number" value="${escapeHtml(item.number || '')}" placeholder="01."></label><label>Icon<input name="icon" value="${escapeHtml(item.icon || '✒')}"></label><label>Description<textarea name="description" rows="4" required>${escapeHtml(item.description || '')}</textarea></label><div class="manager-form-actions"><button type="submit" class="contact-button">${index === null ? 'ADD SERVICE' : 'UPDATE SERVICE'}</button><button type="button" class="manager-cancel" id="manager-cancel">CANCEL</button></div>`;
    } else {
      managerForm.innerHTML = `<label>Project title<input name="title" required value="${escapeHtml(item.title || '')}"></label><label>Project description<textarea name="copy" rows="3">${escapeHtml(item.copy || '')}</textarea></label><label>Caption title<input name="captionTitle" value="${escapeHtml(item.captionTitle || '')}"></label><label>Caption detail<input name="captionMeta" value="${escapeHtml(item.captionMeta || '')}"></label><label>Layout<select name="layout"><option value="tile-wide">Wide</option><option value="tile-tall">Tall</option><option value="tile-small">Small</option><option value="tile-event">Event</option></select></label><label>Image<input name="image" type="file" accept="image/*"></label><div class="manager-current-image">${item.image ? `<img src="${escapeHtml(item.image)}" alt="Current project image">` : ''}</div><div class="manager-form-actions"><button type="submit" class="contact-button">${index === null ? 'ADD PROJECT' : 'UPDATE PROJECT'}</button><button type="button" class="manager-cancel" id="manager-cancel">CANCEL</button></div>`;
      managerForm.elements.layout.value = item.layout || 'tile-wide';
    }
  };

  footerTrigger?.addEventListener('click', (event) => { event.preventDefault(); event.stopImmediatePropagation(); if (!state.active) openLogin(); }, true);
  document.querySelectorAll('[data-remote-close]').forEach((element) => element.addEventListener('click', closeLogin));
  document.querySelectorAll('[data-manager-close]').forEach((element) => element.addEventListener('click', closeManager));
  $('#remote-editor-login-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); setError('Checking passcode…');
    try {
      const result = await api('login', { method: 'POST', body: { action: 'login', passcode: $('#remote-editor-passcode').value } });
      sessionStorage.setItem(tokenKey, result.token);
      const portfolio = await api('content', { auth: true });
      applyPortfolio(portfolio); closeLogin(); setMode(true);
    } catch (error) { setError(error.message); $('#remote-editor-passcode').select(); }
  });

  textElements.forEach((element) => element.addEventListener('click', (event) => { if (state.active && element.closest('a')) event.preventDefault(); }, true));
  linkElements.forEach((link) => {
    link.addEventListener('click', (event) => { if (state.active) event.preventDefault(); }, true);
    link.addEventListener('dblclick', (event) => { if (!state.active) return; event.preventDefault(); event.stopImmediatePropagation(); const value = window.prompt('Edit link URL', link.href); if (value) link.href = value.trim(); }, true);
  });
  imageElements.forEach((image) => image.addEventListener('click', (event) => { if (!state.active) return; event.preventDefault(); event.stopImmediatePropagation(); state.selectedImage = image; image.classList.add('editor-image-selected'); imageInput.click(); }, true));
  imageInput?.addEventListener('change', async () => { const file = imageInput.files?.[0]; const image = state.selectedImage; imageInput.value = ''; if (!file || !image) return; try { image.src = await uploadImage(file); } catch (error) { window.alert(error.message); } finally { image.classList.remove('editor-image-selected'); } });

  $('#manager-add')?.addEventListener('click', () => showManagerForm());
  $('#manager-list')?.addEventListener('click', (event) => { const button = event.target.closest('button'); if (!button) return; const index = Number(button.dataset.index); if (button.classList.contains('manager-edit')) showManagerForm(index); if (button.classList.contains('manager-delete')) { state.data[state.manager].splice(index, 1); renderManagerList(); state.manager === 'services' ? renderServices(state.data.services) : renderProjects(state.data.projects); } });
  managerForm?.addEventListener('click', (event) => { if (event.target.id === 'manager-cancel') hideManagerForm(); });
  managerForm?.addEventListener('submit', async (event) => {
    event.preventDefault(); const formData = new FormData(managerForm); const index = state.editingIndex;
    try {
      const item = index === null ? { id: `${state.manager.slice(0, -1)}-${crypto.randomUUID()}` } : { ...state.data[state.manager][index] };
      if (state.manager === 'services') Object.assign(item, { title: formData.get('title'), number: formData.get('number'), icon: formData.get('icon'), description: formData.get('description') });
      else { Object.assign(item, { title: formData.get('title'), copy: formData.get('copy'), captionTitle: formData.get('captionTitle'), captionMeta: formData.get('captionMeta'), layout: formData.get('layout') }); const file = formData.get('image'); if (file instanceof File && file.size) item.image = await uploadImage(file); }
      if (index === null) state.data[state.manager].push(item); else state.data[state.manager][index] = item;
      state.manager === 'services' ? renderServices(state.data.services) : renderProjects(state.data.projects); renderManagerList(); hideManagerForm();
    } catch (error) { window.alert(error.message); }
  });

  $('#remote-editor-save')?.addEventListener('click', async (event) => {
    const button = event.currentTarget; button.disabled = true; button.textContent = 'SAVING…';
    try { state.data.content = captureContent(); state.data.services = captureServices(); state.data.projects = captureProjects(); await api('save', { method: 'POST', body: state.data, auth: true }); button.textContent = 'SAVED ONLINE'; } catch (error) { button.textContent = 'SAVE FAILED'; window.alert(error.message); } finally { button.disabled = false; setTimeout(() => { button.textContent = 'SAVE ONLINE'; }, 1600); }
  });
  $('#remote-editor-services')?.addEventListener('click', () => openManager('services'));
  $('#remote-editor-projects')?.addEventListener('click', () => openManager('projects'));
  $('#remote-editor-exit')?.addEventListener('click', () => setMode(false));
  $('#remote-editor-signout')?.addEventListener('click', async () => { try { await api('logout', { method: 'POST', auth: true }); } finally { sessionStorage.removeItem(tokenKey); setMode(false); } });

  api('public').then((portfolio) => {
    applyPortfolio(portfolio);
    finishPortfolioLoading();
  }).catch((error) => {
    console.warn('Portfolio defaults are active:', error.message);
    finishPortfolioLoading();
  });
}
