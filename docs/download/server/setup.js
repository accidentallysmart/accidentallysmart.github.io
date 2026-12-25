'use strict';
for (const panel of document.querySelectorAll('.install-command')) {
  const copyButton = panel.querySelector('button');
  const command = panel.querySelector('code');
  const statusLine = panel.querySelector('[role="status"]');
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    for (const line of document.querySelectorAll('.install-command [role="status"]')) line.textContent = '';
    try {
      await navigator.clipboard.writeText(command.textContent);
      statusLine.textContent = 'Copied. In the Debian terminal press Ctrl+Shift+V, then Enter.';
    } catch {
      const details = command.closest('details');
      if (details) details.open = true;
      window.getSelection().selectAllChildren(command);
      statusLine.textContent = 'Command selected. Press Ctrl+C here, then Ctrl+Shift+V in the Debian terminal.';
    }
  });
}
