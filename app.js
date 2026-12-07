const byId = (id) => document.getElementById(id);
const chapterList = byId('chapter-list');
const editorTabs = byId('editor-tabs');
const lessonTitle = byId('slide-title');
const copyLabel = byId('copy-label');
const announce = byId('announcement');
const menuToggle = byId('menu-toggle');
const presentationButton = byId('present');
const codePanel = byId('editor-panel');
const walkthroughSection = byId('walkthrough');
const walkthroughJump = byId('walkthrough-jump');
const screenshotDialog = byId('screenshot-dialog');

const languageNames = { dockerfile: 'Dockerfile', bash: 'Bash', html: 'HTML', yaml: 'YAML' };
const syntaxRules = {
  dockerfile: /(?<comment>^\s*#.*)|(?<keyword>\b(?:FROM|COPY|EXPOSE)\b)|(?<number>\b\d+\b)|(?<string>\/[\w./-]+|\b[\w-]+:[\w.-]+)/g,
  yaml: /(?<comment>^\s*#.*)|(?<keyword>[\w-]+(?=:(?:\s|$)))|(?<string>"[^"]*"|'[^']*')|(?<number>\b(?:true|false|\d+)\b)/g,
  bash: /(?<comment>^\s*#.*)|(?<string>"[^"]*"|'[^']*')|(?<keyword>\b(?:docker|kubectl|curl|sudo|read|printf|unset)\b)|(?<number>\b\d+(\.\d+)*\b)/g,
  html: /(?<keyword><\/?[\w!-]+|>)|(?<string>"[^"]*")/g,
};

let currentPage = 0;
let currentSnippet = 0;
let copyTimer;

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function inlineCode(target, text) {
  const pieces = text.split('`');
  target.replaceChildren(...pieces.map((piece, index) =>
    index % 2 ? element('code', '', piece) : document.createTextNode(piece)));
}

function twoDigits(number) {
  return String(number).padStart(2, '0');
}

function buildCurriculum() {
  chapters.forEach((chapter, i) => {
    const row = element('li', 'chapter');
    row.dataset.chapter = chapter.id;
    const first = slides.find((slide) => slide.chapter === chapter.id);
    const link = element('a', 'chapter-link');
    link.href = '#' + first.id;
    const text = element('span', 'chapter-text');
    text.append(element('strong', '', chapter.label), element('small', '', chapter.subtitle));
    link.append(element('span', 'chapter-index', twoDigits(i + 1)), text);
    const pages = element('ol', 'chapter-pages');
    slides.filter((slide) => slide.chapter === chapter.id).forEach((slide) => {
      const page = element('li');
      const pageLink = element('a', '', slide.title);
      pageLink.href = '#' + slide.id;
      pageLink.dataset.page = slide.id;
      page.append(pageLink);
      pages.append(page);
    });
    row.append(link, pages);
    chapterList.append(row);
  });
}

function updateCurriculum(slide) {
  for (const row of chapterList.children) {
    const active = row.dataset.chapter === slide.chapter;
    row.classList.toggle('chapter-active', active);
    row.querySelector('.chapter-pages').hidden = !active;
  }
  for (const link of chapterList.querySelectorAll('[data-page]')) {
    if (link.dataset.page === slide.id) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}

function highlight(line, type, index) {
  const content = element('span', 'code-line');
  content.dataset.line = index + 1;
  let position = 0;
  for (const match of line.matchAll(syntaxRules[type])) {
    content.append(line.slice(position, match.index));
    const token = Object.keys(match.groups).find((kind) => match.groups[kind] !== undefined);
    content.append(element('span', 'syntax-' + token, match[0]));
    position = match.index + match[0].length;
  }
  content.append(line.slice(position));
  return content;
}

function showSnippet(index) {
  currentSnippet = index;
  clearTimeout(copyTimer);
  copyLabel.textContent = '복사';
  const snippet = slides[currentPage].snippets[index];
  const lines = snippet.code.split('\n');
  for (const [i, tab] of Array.from(editorTabs.children).entries()) {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  }
  codePanel.setAttribute('aria-labelledby', editorTabs.children[index].id);
  byId('code').replaceChildren(...lines.map((line, i) => highlight(line, snippet.type, i)));
  codePanel.firstElementChild.scrollTo(0, 0);
  byId('code-type').textContent = languageNames[snippet.type];
  byId('code-lines').textContent = lines.length + '줄';
}

function populateEditor(slide) {
  editorTabs.replaceChildren(...slide.snippets.map((snippet, index) => {
    const tab = element('button', 'editor-tab', snippet.label);
    tab.type = 'button';
    tab.id = 'snippet-tab-' + index;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'editor-panel');
    tab.addEventListener('click', () => showSnippet(index));
    return tab;
  }));
  showSnippet(0);
}

function renderWalkthrough(walkthrough) {
  walkthroughSection.hidden = !walkthrough;
  walkthroughJump.hidden = !walkthrough;
  if (!walkthrough) {
    byId('walkthrough-screens').replaceChildren();
    return;
  }

  byId('walkthrough-title').textContent = walkthrough.title;
  byId('walkthrough-summary').textContent = walkthrough.summary;
  byId('walkthrough-screens').replaceChildren(...walkthrough.shots.map((shot) => {
    const figure = element('figure', 'walkthrough-card');
    const imageButton = element('button', 'walkthrough-image');
    imageButton.type = 'button';
    imageButton.setAttribute('aria-haspopup', 'dialog');
    imageButton.setAttribute('aria-controls', 'screenshot-dialog');
    imageButton.setAttribute('aria-label', shot.title + ' 스크린샷 확대');
    const screenshot = element('img');
    screenshot.src = shot.path;
    screenshot.alt = shot.alt;
    screenshot.loading = 'lazy';
    screenshot.decoding = 'async';
    imageButton.append(screenshot);
    imageButton.addEventListener('click', () => {
      byId('screenshot-title').textContent = shot.title;
      const image = byId('screenshot-image');
      image.src = shot.path;
      image.alt = shot.alt;
      imageButton.focus({ preventScroll: true });
      screenshotDialog.showModal();
    });

    const caption = element('figcaption');
    const description = element('p');
    inlineCode(description, shot.caption);
    const source = element('a', 'walkthrough-source', 'GitHub Docs');
    source.href = shot.source;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    caption.append(element('h3', '', shot.title), description, source);
    figure.append(imageButton, caption);
    return figure;
  }));

  byId('walkthrough-result').hidden = !walkthrough.result;
  if (walkthrough.result) {
    byId('walkthrough-result-title').textContent = walkthrough.result.title;
    inlineCode(byId('walkthrough-result-body'), walkthrough.result.body);
    const link = byId('walkthrough-result-link');
    link.hidden = !walkthrough.result.link;
    if (walkthrough.result.link) {
      link.href = '#' + walkthrough.result.link.page;
      link.textContent = walkthrough.result.link.label;
    }
  }
}

function renderPage(index, moveFocus = false) {
  if (screenshotDialog.open) screenshotDialog.close();
  currentPage = index;
  const slide = slides[index];
  const chapterIndex = chapters.findIndex((chapter) => chapter.id === slide.chapter);
  const chapter = chapters[chapterIndex];
  const chapterStart = slides.findIndex((page) => page.chapter === chapter.id);
  const chapterLength = slides.filter((page) => page.chapter === chapter.id).length;

  document.title = slide.title + ' · Deploy Lab';
  byId('hero').dataset.tone = chapter.tone;
  byId('chapter-label').textContent = chapter.label;
  byId('chapter-number').textContent = 'CHAPTER ' + twoDigits(chapterIndex + 1);
  byId('chapter-step').textContent = twoDigits(index - chapterStart + 1) + ' / ' + twoDigits(chapterLength);
  lessonTitle.replaceChildren(...slide.headline.flatMap((line, i) => i
    ? [document.createTextNode(' '), element('span', 'title-accent', line)]
    : [element('span', '', line)]));
  byId('slide-intro').textContent = slide.intro;
  byId('points').replaceChildren(...slide.points.map((point, i) => {
    const item = element('li', 'point');
    const number = element('span', 'point-index', String(i + 1));
    number.setAttribute('aria-hidden', 'true');
    const body = element('p');
    inlineCode(body, point.body);
    const copy = element('div');
    copy.append(element('h3', '', point.title), body);
    item.append(number, copy);
    return item;
  }));
  byId('note-title').textContent = slide.note.title;
  inlineCode(byId('note-body'), slide.note.body);
  byId('source').href = slide.docs.url;
  byId('source-label').textContent = slide.docs.label;
  populateEditor(slide);
  renderWalkthrough(slide.walkthrough);
  updateCurriculum(slide);

  byId('progress').max = slides.length;
  byId('progress').value = index + 1;
  byId('sidebar-count').textContent = twoDigits(index + 1) + ' / ' + twoDigits(slides.length);
  byId('page-count').replaceChildren(
    element('strong', '', twoDigits(index + 1)),
    document.createTextNode(' / ' + twoDigits(slides.length)),
  );
  byId('previous').disabled = index === 0;
  byId('next-label').textContent = index === slides.length - 1 ? '처음으로' : '다음 페이지';

  if (moveFocus) {
    window.scrollTo(0, 0);
    lessonTitle.focus({ preventScroll: true });
  }
}

function pageFromHash() {
  const index = slides.findIndex((slide) => '#' + slide.id === location.hash);
  return Math.max(index, 0);
}

function goToPage(index) {
  if (index >= 0 && index < slides.length) location.hash = slides[index].id;
}

function toggleMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
}

async function togglePresentation() {
  const active = document.body.classList.toggle('presenting');
  presentationButton.setAttribute('aria-pressed', String(active));
  byId('present-label').textContent = active ? '발표 종료' : '발표 모드';
  toggleMenu(false);
  if (active) {
    window.scrollTo(0, 0);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // The layout still works when the browser disallows fullscreen.
    }
  } else if (document.fullscreenElement) {
    await document.exitFullscreen();
  }
}

function legacyCopy(text) {
  const focus = document.activeElement;
  const field = element('textarea', 'clipboard-input');
  field.value = text;
  field.readOnly = true;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    focus?.focus({ preventScroll: true });
  }
}

async function copyCode() {
  const snippet = slides[currentPage].snippets[currentSnippet];
  let copied;
  try {
    await navigator.clipboard.writeText(snippet.code);
    copied = true;
  } catch {
    try {
      copied = legacyCopy(snippet.code);
    } catch {
      copied = false;
    }
  }
  if (slides[currentPage].snippets[currentSnippet] !== snippet) return;
  if (!copied) {
    window.getSelection()?.selectAllChildren(byId('code'));
  }
  copyLabel.textContent = copied ? '복사됨' : '선택됨';
  announce.textContent = copied ? '실습 코드를 복사했습니다.' : '코드를 선택했습니다. 복사 단축키를 사용하세요.';
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { copyLabel.textContent = '복사'; }, 2200);
}

buildCurriculum();
renderPage(pageFromHash());

window.addEventListener('hashchange', () => {
  if (location.hash === '#lesson-content') return;
  toggleMenu(false);
  renderPage(pageFromHash(), true);
});
menuToggle.addEventListener('click', () => toggleMenu(menuToggle.getAttribute('aria-expanded') === 'false'));
chapterList.addEventListener('click', (event) => {
  if (event.target.closest('a')) toggleMenu(false);
});
presentationButton.addEventListener('click', togglePresentation);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('presenting')) togglePresentation();
});
byId('previous').addEventListener('click', () => goToPage(currentPage - 1));
byId('next').addEventListener('click', () => goToPage((currentPage + 1) % slides.length));
byId('copy-code').addEventListener('click', copyCode);
walkthroughJump.addEventListener('click', () => {
  walkthroughSection.focus({ preventScroll: true });
  walkthroughSection.scrollIntoView();
});

editorTabs.addEventListener('keydown', (event) => {
  const count = editorTabs.children.length;
  const targets = {
    ArrowLeft: (currentSnippet + count - 1) % count,
    ArrowRight: (currentSnippet + 1) % count,
    Home: 0,
    End: count - 1,
  };
  const next = targets[event.key];
  if (typeof next !== 'number') return;
  event.preventDefault();
  event.stopPropagation();
  showSnippet(next);
  editorTabs.children[next].focus();
});

document.addEventListener('keydown', (event) => {
  if (screenshotDialog.open) return;
  if (event.key === 'Escape' && !document.fullscreenElement && document.body.classList.contains('presenting')) {
    togglePresentation();
    return;
  }
  if (event.key === 'Escape' && document.body.classList.contains('menu-open')) {
    toggleMenu(false);
    menuToggle.focus();
    return;
  }
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest('input, textarea, pre, [contenteditable]')) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  goToPage(currentPage + (event.key === 'ArrowRight' ? 1 : -1));
});
