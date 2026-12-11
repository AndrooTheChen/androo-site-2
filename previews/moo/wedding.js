const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const photoLayers = Array.from(document.querySelectorAll('[data-parallax]'));
const scrollScenes = Array.from(document.querySelectorAll('[data-scroll-scene]'), (element) => ({
  element,
  stage: element.querySelector('[data-scene-stage]'),
  progress: null,
}));
const siteHeader = document.querySelector('.site-header');
let queuedFrame = 0;

function positionPhotos() {
  queuedFrame = 0;
  siteHeader.classList.toggle('is-scrolled', window.scrollY > 28);
  if (motionPreference.matches) return;

  for (const scene of scrollScenes) {
    const bounds = scene.element.getBoundingClientRect();
    const travel = Math.max(1, bounds.height - scene.stage.offsetHeight);
    const progress = Math.min(1, Math.max(0, -bounds.top / travel)).toFixed(3);
    if (progress !== scene.progress) {
      scene.element.style.setProperty('--scene-progress', progress);
      scene.progress = progress;
    }
  }

  const viewportHeight = window.innerHeight;

  for (const layer of photoLayers) {
    const bounds = layer.parentElement.getBoundingClientRect();
    if (bounds.bottom < 0 || bounds.top > viewportHeight) continue;

    const strength = Number(layer.dataset.parallax);
    const progress = (viewportHeight / 2 - bounds.top - bounds.height / 2) / (viewportHeight / 2 + bounds.height / 2);
    const distance = Math.min(bounds.height * strength, 148);
    layer.style.setProperty('--photo-offset', `${(progress * distance).toFixed(1)}px`);
  }
}

function queuePhotoUpdate() {
  if (!queuedFrame) queuedFrame = window.requestAnimationFrame(positionPhotos);
}

function updateMotionPreference() {
  if (motionPreference.matches) {
    for (const scene of scrollScenes) {
      scene.element.style.removeProperty('--scene-progress');
      scene.progress = null;
    }
    for (const layer of photoLayers) layer.style.removeProperty('--photo-offset');
  }
  queuePhotoUpdate();
}

window.addEventListener('scroll', queuePhotoUpdate, { passive: true });
window.addEventListener('resize', queuePhotoUpdate);
motionPreference.addEventListener('change', updateMotionPreference);
updateMotionPreference();

const menuButton = document.querySelector('.menu-button');
const siteNavigation = document.querySelector('.site-nav');

function setMenuOpen(isOpen) {
  siteHeader.classList.toggle('menu-open', isOpen);
  menuButton.setAttribute('aria-expanded', String(isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
}

menuButton.addEventListener('click', () => setMenuOpen(menuButton.getAttribute('aria-expanded') === 'false'));
siteNavigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenuOpen(false);
});
siteHeader.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuButton.focus();
  }
});

const rsvpDialog = document.querySelector('#rsvp-dialog');
const rsvpForm = rsvpDialog.querySelector('form');
const rsvpConfirmation = rsvpDialog.querySelector('.rsvp-confirmation');
const responseSummary = rsvpConfirmation.querySelector('[data-response-summary]');
const partyMembers = Array.from(rsvpForm.querySelectorAll('[data-party-member]'));
let currentResponse = null;

function updateGuestFields(member) {
  const attending = member.querySelector('input[value="attending"]').checked;
  const details = member.querySelector('.guest-details');
  details.hidden = !attending;
  for (const field of details.querySelectorAll('input, select, textarea')) field.disabled = !attending;
}

function restoreResponse() {
  rsvpForm.reset();
  if (currentResponse) {
    for (const [name, value] of currentResponse) rsvpForm.elements.namedItem(name).value = value;
  }
  for (const member of partyMembers) updateGuestFields(member);
}

function showRsvpForm() {
  rsvpConfirmation.hidden = true;
  rsvpForm.hidden = false;
  rsvpForm.querySelector('input').focus();
}

for (const opener of document.querySelectorAll('[data-rsvp-open]')) {
  opener.addEventListener('click', () => {
    restoreResponse();
    rsvpDialog.showModal();
    showRsvpForm();
  });
}

for (const closer of document.querySelectorAll('[data-rsvp-close]')) {
  closer.addEventListener('click', () => rsvpDialog.close());
}

rsvpConfirmation.querySelector('[data-rsvp-edit]').addEventListener('click', showRsvpForm);
rsvpForm.addEventListener('change', (event) => {
  const member = event.target.closest('[data-party-member]');
  if (member && event.target.type === 'radio') updateGuestFields(member);
});

rsvpForm.addEventListener('submit', (event) => {
  event.preventDefault();
  currentResponse = new FormData(rsvpForm);
  const attendingCount = partyMembers.filter((member) => member.querySelector('input[value="attending"]').checked).length;
  if (attendingCount === 0) {
    responseSummary.textContent = 'You marked both guests as unable to attend.';
  } else {
    responseSummary.textContent = `${attendingCount} ${attendingCount === 1 ? 'guest attending' : 'guests attending'}.`;
  }
  rsvpForm.hidden = true;
  rsvpConfirmation.hidden = false;
  rsvpConfirmation.querySelector('h3').focus();
  rsvpDialog.scrollTop = 0;
});
