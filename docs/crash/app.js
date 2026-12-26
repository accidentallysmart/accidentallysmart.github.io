'use strict';
const findings={
  "HEAP": "Stop other programs. Check free RAM before changing the server memory limit. If the same world keeps growing, review recent mods and view distance.",
  "JAVA": "Check which Java runtime starts this server. Match it to the game and loader version, then retry on a backup copy.",
  "PORT": "Check for another running copy of the server. Stop your duplicate instance or assign the second server its own port. Leave server-ip blank unless needed.",
  "MODS": "Compare loader, game and mod versions. On a copy, undo your latest mod change and install the matching dependency from its publisher.",
  "SPACE": "Stop writes and check free space on the world and temporary drives. Move older verified backups to another disk before retrying.",
  "ACCESS": "Confirm that the server account can write its own world folder. Check the folder location and locks. Avoid granting broad administrator access.",
  "LOCK": "Close the other server or game using this world. Confirm it has exited before restarting. Keep lock files intact.",
  "TICK": "Check CPU load and the latest world or mod changes. Test lower simulation distance on a copy. A single startup warning may be temporary.",
  "WORLD": "Stop the server, copy the entire world and preserve the original. Test a known good backup in a separate folder before considering a restore.",
  "AUTH": "Check the service status, clock and game sign-in. Keep online account verification enabled.",
  "EULA": "Review the publisher terms in server setup. Only accept them if you agree.",
  "CONFIG": "Compare recent configuration edits with a known good copy. Check indentation, missing quotes and the file format before restarting."
};
const symptom=document.getElementById('symptom');
function show(){
  document.getElementById('code').textContent=symptom.value+' · First steps';
  document.getElementById('advice').textContent=findings[symptom.value];
}
symptom.addEventListener('change',show);
show();
