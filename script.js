const header = document.querySelector('.site-header');
const menuToggle = document.querySelector('#menu-toggle');
const mobileNav = document.querySelector('#mobile-nav');

window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 30), { passive: true });
menuToggle?.addEventListener('click', () => {
  const open = mobileNav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(open));
});
mobileNav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
  mobileNav.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
}));

const revealObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (entry.isIntersecting) {
    entry.target.classList.add('visible');
    revealObserver.unobserve(entry.target);
  }
}), { threshold: .1 });
document.querySelectorAll('.reveal').forEach((element) => revealObserver.observe(element));

const modal = document.querySelector('#project-modal');
const closeModal = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; };
const openProject = (tile) => {
  if (!tile || document.body.classList.contains('editor-active')) return;
  document.querySelector('#modal-title').textContent = tile.dataset.title || 'Project';
  document.querySelector('#modal-copy').textContent = tile.dataset.copy || 'Details coming soon.';
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
};
document.querySelector('.project-collage')?.addEventListener('click', (event) => {
  const tile = event.target.closest('.project-tile');
  if (tile) openProject(tile);
});
modal?.querySelectorAll('[data-close]').forEach((element) => element.addEventListener('click', closeModal));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeModal(); });

// Local equivalent of the supplied WP Armour honeypot behavior.
const contactForm = document.querySelector('#contact-form');
contactForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const secondaryUrl = contactForm.querySelector('[name="field_9c4e21a7"]')?.value.trim();
  const wpaField = contactForm.querySelector('[name="wpa_field"]')?.value.trim();
  const status = document.querySelector('#form-status');

  // Bots that complete either hidden field are ignored without revealing the trap.
  if (secondaryUrl || wpaField) {
    contactForm.reset();
    return;
  }

  status.textContent = 'Thank you — your enquiry is ready. Please continue via Instagram for the quickest reply.';
  contactForm.reset();
});
