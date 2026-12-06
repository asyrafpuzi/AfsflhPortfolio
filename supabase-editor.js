import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const config = window.ARTASUFLET_SUPABASE || {};
const isConfigured = Boolean(
  config.url &&
  config.publishableKey &&
  !config.url.includes('YOUR_PROJECT_REF') &&
  !config.publishableKey.includes('YOUR_SUPABASE')
);

if (isConfigured) {
  const supabase = createClient(config.url, config.publishableKey);
  const SITE_ID = 'artasuflet';
  const MEDIA_BUCKET = 'portfolio-media';
  const footerTrigger = document.querySelector('.footer-bottom > span');
  const localLogin = document.querySelector('#site-editor-login');
  const localToolbar = document.querySelector('#editor-toolbar');
  const textSelector = 'header .logo > span:last-child, header nav a, header .mobile-nav a, main .small-label, main h1, main h2, main h3, main p, main strong, main b, main .role, main .line-icon, main .contact-button, main label, footer .footer-logo strong, footer .footer-bottom > span, footer nav a';
  const textElements = [...document.querySelectorAll(textSelector)];
  const imageElements = [...document.querySelectorAll('main img')];
  const linkElements = [...document.querySelectorAll('header a, footer a')];
  const projectElements = [...document.querySelectorAll('.project-tile')];

  localLogin?.remove();
  localToolbar?.remove();

  textElements.forEach((element, index) => {
    element.dataset.remoteEditKey ||= `text-${index}`;
  });
  imageElements.forEach((element, index) => {
    element.dataset.remoteEditKey ||= `image-${index}`;
  });
  linkElements.forEach((element, index) => {
    element.dataset.remoteEditKey ||= `link-${index}`;
  });
  projectElements.forEach((element, index) => {
    element.dataset.remoteEditKey ||= `project-${index}`;
  });

  const editorState = { active: false, selectedImage: null };
  const shell = document.createElement('div');
  shell.innerHTML = `
    <div class="site-editor-modal" id="remote-editor-login" aria-hidden="true">
      <div class="editor-backdrop" data-remote-close></div>
      <div class="editor-login-card" role="dialog" aria-modal="true" aria-labelledby="remote-editor-title">
        <button class="editor-close" type="button" data-remote-close aria-label="Close">×</button>
        <p class="editor-kicker">ArtaSuflet admin</p>
        <h2 id="remote-editor-title">Sign in to edit</h2>
        <p>Your portfolio can be edited from any device after you sign in.</p>
        <form id="remote-editor-login-form">
          <label>Email<input id="remote-editor-email" type="email" autocomplete="email" required /></label>
          <label>Password<input id="remote-editor-password" type="password" autocomplete="current-password" required /></label>
          <button class="contact-button" type="submit">SIGN IN</button>
        </form>
        <p class="editor-error" id="remote-editor-error" role="alert"></p>
      </div>
    </div>
    <div class="editor-toolbar" id="remote-editor-toolbar" aria-hidden="true">
      <strong>ADMIN EDIT MODE</strong><span class="editor-help">Click text to edit · double-click links/projects for details · click an image to replace</span>
      <button type="button" id="remote-editor-save">SAVE ONLINE</button>
      <button type="button" id="remote-editor-exit">EXIT</button>
      <button type="button" id="remote-editor-signout">SIGN OUT</button>
      <input id="remote-editor-image-input" type="file" accept="image/*" hidden />
    </div>`;
  document.body.appendChild(shell);

  const loginModal = document.querySelector('#remote-editor-login');
  const toolbar = document.querySelector('#remote-editor-toolbar');
  const errorBox = document.querySelector('#remote-editor-error');
  const imageInput = document.querySelector('#remote-editor-image-input');
  const showError = (message) => { errorBox.textContent = message || ''; };
  const closeLogin = () => {
    loginModal.classList.remove('open');
    loginModal.setAttribute('aria-hidden', 'true');
    showError('');
  };
  const openLogin = () => {
    loginModal.classList.add('open');
    loginModal.setAttribute('aria-hidden', 'false');
    setTimeout(() => document.querySelector('#remote-editor-email')?.focus(), 30);
  };
  const setEditMode = (enabled) => {
    editorState.active = enabled;
    document.body.classList.toggle('editor-active', enabled);
    toolbar.setAttribute('aria-hidden', String(!enabled));
    textElements.forEach((element) => { element.contentEditable = enabled ? 'true' : 'false'; });
  };

  const getPageContent = () => {
    const content = { texts: {}, images: {}, links: {}, projects: {} };
    textElements.forEach((element) => { content.texts[element.dataset.remoteEditKey] = element.innerHTML; });
    imageElements.forEach((element) => {
      content.images[element.dataset.remoteEditKey] = { src: element.src, alt: element.alt || '' };
    });
    linkElements.forEach((element) => { content.links[element.dataset.remoteEditKey] = element.href; });
    projectElements.forEach((element) => {
      content.projects[element.dataset.remoteEditKey] = { title: element.dataset.title || '', copy: element.dataset.copy || '' };
    });
    return content;
  };

  const applyPageContent = (content) => {
    if (!content) return;
    Object.entries(content.texts || {}).forEach(([key, value]) => {
      const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`);
      if (element) element.innerHTML = value;
    });
    Object.entries(content.images || {}).forEach(([key, value]) => {
      const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`);
      if (!element || !value) return;
      element.src = value.src || value;
      if (value.alt) element.alt = value.alt;
    });
    Object.entries(content.links || {}).forEach(([key, value]) => {
      const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`);
      if (element && value) element.href = value;
    });
    Object.entries(content.projects || {}).forEach(([key, value]) => {
      const element = document.querySelector(`[data-remote-edit-key="${CSS.escape(key)}"]`);
      if (!element || !value) return;
      element.dataset.title = value.title || '';
      element.dataset.copy = value.copy || '';
    });
  };

  const loadPublishedContent = async () => {
    const { data, error } = await supabase.from('portfolio_content')
      .select('content').eq('site_id', SITE_ID).maybeSingle();
    if (error) throw error;
    if (data?.content) applyPageContent(data.content);
  };

  const savePublishedContent = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) throw new Error('Your admin session has expired. Please sign in again.');
    const { error } = await supabase.from('portfolio_content').upsert({
      site_id: SITE_ID, content: getPageContent(), updated_by: user.id
    }, { onConflict: 'site_id' });
    if (error) throw error;
  };

  const uploadImage = async (file, image) => {
    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `portfolio/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
      cacheControl: '3600', contentType: file.type || 'image/jpeg', upsert: false
    });
    if (error) throw error;
    const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    image.src = data.publicUrl;
  };

  const showSaved = (button, label) => {
    button.textContent = label;
    setTimeout(() => { button.textContent = 'SAVE ONLINE'; }, 1600);
  };

  footerTrigger?.addEventListener('click', (event) => {
    event.preventDefault(); event.stopImmediatePropagation();
    if (!editorState.active) openLogin();
  }, true);
  document.querySelectorAll('[data-remote-close]').forEach((element) => element.addEventListener('click', closeLogin));

  document.querySelector('#remote-editor-login-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError('Signing in…');
    const email = document.querySelector('#remote-editor-email').value.trim();
    const password = document.querySelector('#remote-editor-password').value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { showError(error.message); return; }
    closeLogin();
    try {
      await loadPublishedContent();
      setEditMode(true);
    } catch (loadError) {
      showError(`Signed in, but the editor could not load: ${loadError.message}`);
      openLogin();
    }
  });

  textElements.forEach((element) => element.addEventListener('click', (event) => {
    if (editorState.active && element.closest('a')) event.preventDefault();
  }, true));
  linkElements.forEach((link) => link.addEventListener('click', (event) => {
    if (!editorState.active) return;
    event.preventDefault();
  }, true));
  linkElements.forEach((link) => link.addEventListener('dblclick', (event) => {
    if (!editorState.active) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const nextUrl = window.prompt('Edit link URL', link.href);
    if (nextUrl) link.href = nextUrl.trim();
  }, true));
  projectElements.forEach((project) => project.addEventListener('dblclick', (event) => {
    if (!editorState.active) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const title = window.prompt('Project title', project.dataset.title || '');
    if (title === null) return;
    const copy = window.prompt('Project description', project.dataset.copy || '');
    if (copy !== null) { project.dataset.title = title; project.dataset.copy = copy; }
  }, true));
  imageElements.forEach((image) => image.addEventListener('click', (event) => {
    if (!editorState.active) return;
    event.preventDefault(); event.stopImmediatePropagation();
    editorState.selectedImage = image;
    image.classList.add('editor-image-selected');
    imageInput.click();
  }, true));

  imageInput?.addEventListener('change', async () => {
    const file = imageInput.files?.[0];
    const image = editorState.selectedImage;
    imageInput.value = '';
    if (!file || !image) return;
    try {
      image.classList.add('editor-image-uploading');
      await uploadImage(file, image);
      image.alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    } catch (error) {
      window.alert(`Image upload failed: ${error.message}`);
    } finally {
      image.classList.remove('editor-image-selected', 'editor-image-uploading');
    }
  });

  document.querySelector('#remote-editor-save')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true; button.textContent = 'SAVING…';
    try {
      await savePublishedContent();
      showSaved(button, 'SAVED ONLINE');
    } catch (error) {
      button.textContent = 'SAVE FAILED';
      window.alert(`Could not save the portfolio: ${error.message}`);
      setTimeout(() => { button.textContent = 'SAVE ONLINE'; }, 2000);
    } finally { button.disabled = false; }
  });
  document.querySelector('#remote-editor-exit')?.addEventListener('click', () => setEditMode(false));
  document.querySelector('#remote-editor-signout')?.addEventListener('click', async () => {
    setEditMode(false); await supabase.auth.signOut();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && loginModal.classList.contains('open')) closeLogin();
  });

  loadPublishedContent().catch((error) => {
    console.warn('ArtaSuflet portfolio content is using the built-in defaults:', error.message);
  });
}
