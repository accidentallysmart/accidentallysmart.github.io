'use strict';

const setComposerGuild = (() => {
  const form = document.querySelector('#discord-post');
  const field = id => form.querySelector('#post-' + id);
  const channel = field('channel');
  const result = field('result');
  const send = field('send');
  let guildId;

  function values(key) {
    return Array.from(field(key).children, item => {
      const [label, value] = item.querySelectorAll('input');
      return { label: label.value.trim(), value: value.value.trim() };
    });
  }

  function draft() {
    return { channelId: channel.value, content: field('text').value, title: field('title').value,
      description: field('body').value, footer: field('footer').value, color: field('color').value,
      links: values('links'), answers: values('answers') };
  }

  function preview() {
    const data = draft();
    const box = field('preview');
    box.replaceChildren();
    function append(parent, tag, value) {
      const element = document.createElement(tag);
      element.textContent = value;
      parent.append(element);
      return element;
    }
    if (data.content) append(box, 'p', data.content);
    if (data.title || data.description || data.footer) {
      const embed = append(box, 'article', '');
      embed.style.borderLeftColor = data.color;
      if (data.title) append(embed, 'strong', data.title);
      if (data.description) append(embed, 'p', data.description);
      if (data.footer) append(embed, 'small', data.footer);
    }
    for (const link of data.links) append(box, 'span', (link.label || 'Link') + ' ↗');
    if (data.answers.length) {
      const select = append(box, 'select', '');
      select.setAttribute('aria-label', 'Preview dropdown');
      select.add(new Option('Choose a question', ''));
      for (const answer of data.answers) select.add(new Option(answer.label, answer.value));
      const reply = append(box, 'small', 'Select a question to preview the private reply.');
      select.onchange = () => { reply.textContent = select.value; };
    }
    if (!box.children.length) append(box, 'small', 'Blank message');
    send.textContent = channel.value ? 'Send to ' + channel.selectedOptions[0].text : 'Send to Discord';
  }

  function collection(key, button, limit, labels) {
    const list = field(key);
    button.onclick = () => {
      if (list.children.length >= limit) return;
      const item = document.createElement('div');
      for (const [placeholder, length, type] of labels) {
        const input = document.createElement('input');
        input.placeholder = placeholder;
        input.setAttribute('aria-label', placeholder);
        input.type = type || 'text';
        input.maxLength = length;
        input.required = true;
        item.append(input);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.className = 'button button-secondary';
      remove.onclick = () => { item.remove(); button.disabled = false; preview(); };
      item.append(remove);
      list.append(item);
      button.disabled = list.children.length >= limit;
      item.firstElementChild.focus();
      preview();
    };
  }

  collection('links', form.querySelector('#add-link'), 5, [['Button label', 80], ['https://…', 512, 'url']]);
  collection('answers', form.querySelector('#add-answer'), 25, [['Question', 100], ['Private reply', 100]]);
  form.oninput = preview;
  form.onsubmit = async event => {
    event.preventDefault();
    const selected = guildId;
    if (!selected || send.disabled || !channel.value) return;
    send.disabled = true;
    result.textContent = 'Posting…';
    try {
      const response = await api('/api/guilds/' + selected + '/messages', { method: 'POST', body: JSON.stringify(draft()) });
      if (selected !== guildId) return;
      result.textContent = 'Posted. ';
      const link = document.createElement('a');
      link.href = response.url;
      link.textContent = 'View message ↗';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      result.append(link);
    } catch (error) {
      if (selected === guildId) result.textContent = error.message;
    } finally {
      if (selected === guildId) send.disabled = false;
    }
  };

  return data => {
    const next = data?.guild.id;
    if (guildId === next && next) return;
    guildId = next;
    form.reset();
    field('links').replaceChildren();
    field('answers').replaceChildren();
    form.querySelector('#add-answer').disabled = form.querySelector('#add-link').disabled = false;
    channel.replaceChildren(new Option('Choose a text channel', ''));
    for (const item of data?.channels || []) {
      if (item.canPost) channel.add(new Option('#' + item.name, item.id));
    }
    send.disabled = channel.length < 2;
    result.textContent = send.disabled ? 'No channels available. Check your permissions and the bot connection.' : '';
    preview();
  };
})();
