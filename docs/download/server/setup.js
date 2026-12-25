'use strict';
const copyButton = document.querySelector('#copy-command');
const command = document.querySelector('#command');
const statusLine = document.querySelector('#copy-result');
copyButton.hidden = false;
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(command.textContent);
    statusLine.textContent = 'Copied. Paste into your Debian terminal.';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(command);
    statusLine.textContent = 'Command selected. Use Copy or press Ctrl+C.';
  }
});
