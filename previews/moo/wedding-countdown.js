(() => {
  const countdown = document.querySelector('[data-wedding-countdown]');
  const start = Date.parse(document.querySelector('#wedding-start')?.dateTime);
  if (!countdown || !Number.isFinite(start)) return;

  const timer = countdown.querySelector('[data-countdown-units]');
  const complete = countdown.querySelector('[data-countdown-complete]');
  const parts = Object.fromEntries(
    Array.from(timer.querySelectorAll('[data-countdown-part]'), (element) => [element.dataset.countdownPart, element]),
  );

  function tick() {
    const remaining = start - Date.now();
    if (remaining <= 0) {
      timer.hidden = true;
      complete.hidden = false;
      return;
    }

    const total = Math.ceil(remaining / 1_000);
    parts.days.textContent = String(Math.floor(total / 86_400));
    parts.hours.textContent = String(Math.floor(total / 3_600) % 24).padStart(2, '0');
    parts.minutes.textContent = String(Math.floor(total / 60) % 60).padStart(2, '0');
    parts.seconds.textContent = String(total % 60).padStart(2, '0');
    timer.hidden = false;
    window.setTimeout(tick, remaining % 1_000 || 1_000);
  }

  tick();
})();
