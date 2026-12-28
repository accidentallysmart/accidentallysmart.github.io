'use strict';
const tour = document.querySelector('.app-tour');
const choices = tour.querySelector('.tour-choices');
const preview = tour.querySelector('.app-shot');
const screenshot = preview.querySelector('img');
choices.hidden = false;
choices.addEventListener('click', event => {
  const choice = event.target.closest('button[data-shot]');
  if (!choice) return;
  for (const button of choices.children) button.setAttribute('aria-pressed', String(button === choice));
  preview.href = choice.dataset.shot;
  screenshot.src = choice.dataset.shot;
  screenshot.alt = 'Enlarge the ' + choice.textContent + ' tab in AccidentallySmart for Windows';
});
