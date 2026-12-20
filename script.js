'use strict';

const STORAGE_KEY = 'blog_v1';
const ARTICLES_PER_PAGE = 5;

let articles = [];
let comments = [];
let currentPage = 1;
let currentCategory = 'all';
let currentSearch = '';

const $ = (id) => document.getElementById(id);
const view = $('view');

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function debounce(fn, delay = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function formatDate(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function loadData() {
  try {
    const rawArticles = localStorage.getItem(STORAGE_KEY + '_articles');
    const rawComments = localStorage.getItem(STORAGE_KEY + '_comments');
    articles = rawArticles ? JSON.parse(rawArticles) : [];
    comments = rawComments ? JSON.parse(rawComments) : [];
    if (!Array.isArray(articles)) articles = [];
    if (!Array.isArray(comments)) comments = [];
  } catch (e) {
    console.warn('Erreur lecture localStorage :', e);
    articles = [];
    comments = [];
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY + '_articles', JSON.stringify(articles));
    localStorage.setItem(STORAGE_KEY + '_comments', JSON.stringify(comments));
  } catch (e) {
    console.warn('Erreur écriture localStorage :', e);
  }
}

function getArticleById(id) {
  return articles.find(a => a.id === id);
}

function getCommentsForArticle(articleId) {
  return comments
    .filter(c => c.articleId === articleId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function countComments(articleId) {
  return comments.filter(c => c.articleId === articleId).length;
}

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function getFilteredArticles() {
  let visible = articles.slice();

  if (currentCategory !== 'all') {
    visible = visible.filter(a => a.category === currentCategory);
  }

  if (currentSearch) {
    const q = currentSearch;
    visible = visible.filter(a =>
      a.title.toLowerCase().includes(q) ||
      a.content.toLowerCase().includes(q)
    );
  }

  visible.sort((a, b) => b.createdAt - a.createdAt);

  return visible;
}

function getCategories() {
  const cats = new Set(articles.map(a => a.category));
  return ['all', ...Array.from(cats).sort()];
}

function getRoute() {
  const hash = window.location.hash || '#/';
  const parts = hash.slice(2).split('/');
  return { name: parts[0] || '', param: parts[1] || '' };
}

function navigate(hash) {
  window.location.hash = hash;
}

function router() {
  const route = getRoute();

  if (route.name === '' || route.name === '/') {
    renderList();
  } else if (route.name === 'new') {
    renderForm(null);
  } else if (route.name === 'edit' && route.param) {
    const article = getArticleById(route.param);
    if (!article) {
      navigate('#/');
      return;
    }
    renderForm(article);
  } else if (route.name === 'article' && route.param) {
    const article = getArticleById(route.param);
    if (!article) {
      navigate('#/');
      return;
    }
    renderDetail(article);
  } else {
    navigate('#/');
  }

  updateNavLinks();
}

function updateNavLinks() {
  const route = getRoute();
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
    const href = link.getAttribute('href');
    if (href === '#/' && (route.name === '' || route.name === 'article')) {
      link.classList.add('active');
    }
    if (href === '#/new' && route.name === 'new') {
      link.classList.add('active');
    }
  });
}

function renderList() {
  const filtered = getFilteredArticles();
  const totalPages = Math.max(1, Math.ceil(filtered.length / ARTICLES_PER_PAGE));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * ARTICLES_PER_PAGE;
  const pageArticles = filtered.slice(start, start + ARTICLES_PER_PAGE);

  const cats = getCategories();
  const catOptions = cats.map(c =>
    `<option value="${c}" ${c === currentCategory ? 'selected' : ''}>${c === 'all' ? 'Toutes catégories' : escapeHTML(c)}</option>`
  ).join('');

  const cardsHtml = pageArticles.map(a => `
    <li class="article-card">
      <div class="article-meta">
        <span class="article-category">${escapeHTML(a.category)}</span>
        <span>${formatDate(a.createdAt)}</span>
        <span>Par ${escapeHTML(a.author)}</span>
      </div>
      <h3 class="article-title">
        <a href="#/article/${a.id}">${escapeHTML(a.title)}</a>
      </h3>
      <p class="article-excerpt">${escapeHTML(a.content.slice(0, 150))}${a.content.length > 150 ? '...' : ''}</p>
      <div class="article-footer">
        <span>${countComments(a.id)} commentaire(s)</span>
        <div class="article-actions">
          <button class="icon-btn" data-action="edit" data-id="${a.id}">Modifier</button>
          <button class="icon-btn danger" data-action="delete" data-id="${a.id}">Supprimer</button>
        </div>
      </div>
    </li>
  `).join('');

  view.innerHTML = `
    <div class="view-header">
      <h2>Articles (${filtered.length})</h2>
    </div>

    <div class="toolbar">
      <input type="search" id="searchInput" class="search-input" placeholder="Rechercher..." value="${escapeHTML(currentSearch)}">
      <select id="categoryFilter" class="filter-select">${catOptions}</select>
    </div>

    ${pageArticles.length === 0
      ? '<p class="empty">Aucun article</p>'
      : `<ul class="article-list">${cardsHtml}</ul>`}

    ${totalPages > 1 ? `
      <div class="pagination">
        <button class="page-btn" id="prevBtn" ${currentPage === 1 ? 'disabled' : ''}>Précédent</button>
        <span class="page-info">Page ${currentPage} / ${totalPages}</span>
        <button class="page-btn" id="nextBtn" ${currentPage === totalPages ? 'disabled' : ''}>Suivant</button>
      </div>
    ` : ''}
  `;

  bindListEvents();
}

function bindListEvents() {
  const searchInput = $('searchInput');
  const categoryFilter = $('categoryFilter');
  const prevBtn = $('prevBtn');
  const nextBtn = $('nextBtn');

  if (searchInput) {
    searchInput.addEventListener('input', debounce(() => {
      currentSearch = searchInput.value.trim().toLowerCase();
      currentPage = 1;
      renderList();
    }, 150));
  }

  if (categoryFilter) {
    categoryFilter.addEventListener('change', () => {
      currentCategory = categoryFilter.value;
      currentPage = 1;
      renderList();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentPage = Math.max(1, currentPage - 1);
      renderList();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      currentPage++;
      renderList();
    });
  }

  view.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (action === 'edit') {
        navigate(`#/edit/${id}`);
      } else if (action === 'delete') {
        if (confirm('Supprimer cet article et ses commentaires ?')) {
          deleteArticle(id);
        }
      }
    });
  });
}

function renderDetail(article) {
  const articleComments = getCommentsForArticle(article.id);

  const commentsHtml = articleComments.length === 0
    ? '<p class="empty" style="padding:20px;">Aucun commentaire</p>'
    : articleComments.map(c => `
        <li class="comment-item">
          <div>
            <span class="comment-author">${escapeHTML(c.author)}</span>
            <span class="comment-date">${formatDate(c.createdAt)}</span>
          </div>
          <div class="comment-content">${escapeHTML(c.content)}</div>
          <div class="comment-actions">
            <button class="icon-btn danger" data-comment-id="${c.id}">Supprimer</button>
          </div>
        </li>
      `).join('');

  view.innerHTML = `
    <article class="article-detail">
      <h1>${escapeHTML(article.title)}</h1>
      <div class="article-meta">
        <span class="article-category">${escapeHTML(article.category)}</span>
        <span>${formatDate(article.createdAt)}</span>
        <span>Par ${escapeHTML(article.author)}</span>
      </div>

      <div class="article-content">${escapeHTML(article.content)}</div>

      <div class="article-actions" style="margin-bottom: 24px;">
        <button class="icon-btn" data-action="edit">Modifier</button>
        <button class="icon-btn danger" data-action="delete">Supprimer</button>
      </div>

      <section class="comments-section">
        <h3>Commentaires (${articleComments.length})</h3>

        <form class="comment-form" id="commentForm" novalidate>
          <input type="text" id="commentAuthor" placeholder="Votre nom" required>
          <textarea id="commentContent" placeholder="Votre commentaire..." required></textarea>
          <button type="submit">Ajouter le commentaire</button>
        </form>

        <ul class="comment-list">${commentsHtml}</ul>
      </section>
    </article>
  `;

  bindDetailEvents(article);
}

function bindDetailEvents(article) {
  view.querySelector('[data-action="edit"]').addEventListener('click', () => {
    navigate(`#/edit/${article.id}`);
  });

  view.querySelector('[data-action="delete"]').addEventListener('click', () => {
    if (confirm('Supprimer cet article et ses commentaires ?')) {
      deleteArticle(article.id);
    }
  });

  $('commentForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const author = $('commentAuthor').value.trim();
    const content = $('commentContent').value.trim();
    if (!author || !content) {
      alert('Nom et commentaire obligatoires.');
      return;
    }
    addComment(article.id, author, content);
  });

  view.querySelectorAll('[data-comment-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (confirm('Supprimer ce commentaire ?')) {
        deleteComment(btn.dataset.commentId);
      }
    });
  });
}

function renderForm(article) {
  const isEdit = Boolean(article);

  view.innerHTML = `
    <div class="view-header">
      <h2>${isEdit ? 'Modifier' : 'Nouvel'} article</h2>
    </div>

    <form class="form" id="articleForm" novalidate>
      <div class="field">
        <label for="title">Titre <span style="color:#dc2626">*</span></label>
        <input type="text" id="title" required maxlength="120" value="${isEdit ? escapeHTML(article.title) : ''}">
        <small class="error" id="titleError"></small>
      </div>

      <div class="field">
        <label for="author">Auteur <span style="color:#dc2626">*</span></label>
        <input type="text" id="author" required maxlength="60" value="${isEdit ? escapeHTML(article.author) : ''}">
        <small class="error" id="authorError"></small>
      </div>

      <div class="field">
        <label for="category">Catégorie <span style="color:#dc2626">*</span></label>
        <input type="text" id="category" required maxlength="40" placeholder="Ex : Tech, Voyage..." value="${isEdit ? escapeHTML(article.category) : ''}">
        <small class="error" id="categoryError"></small>
      </div>

      <div class="field">
        <label for="content">Contenu <span style="color:#dc2626">*</span></label>
        <textarea id="content" required maxlength="5000">${isEdit ? escapeHTML(article.content) : ''}</textarea>
        <small class="error" id="contentError"></small>
      </div>

      <div class="form-actions">
        <button type="submit" class="submit-btn">${isEdit ? 'Enregistrer' : 'Publier'}</button>
        <button type="button" class="cancel-btn" id="cancelBtn">Annuler</button>
      </div>
    </form>
  `;

  bindFormEvents(article);
}

function validateField(name, input, errorId) {
  const value = input.value.trim();
  const errorEl = $(errorId);

  if (value.length === 0) {
    errorEl.textContent = 'Ce champ est obligatoire.';
    input.classList.add('invalid');
    return false;
  }
  if (name === 'title' && value.length < 5) {
    errorEl.textContent = 'Le titre doit contenir au moins 5 caractères.';
    input.classList.add('invalid');
    return false;
  }
  if (name === 'content' && value.length < 20) {
    errorEl.textContent = 'Le contenu doit contenir au moins 20 caractères.';
    input.classList.add('invalid');
    return false;
  }

  errorEl.textContent = '';
  input.classList.remove('invalid');
  return true;
}

function validateForm() {
  const titleInput = $('title');
  const authorInput = $('author');
  const categoryInput = $('category');
  const contentInput = $('content');

  const results = [
    validateField('title', titleInput, 'titleError'),
    validateField('author', authorInput, 'authorError'),
    validateField('category', categoryInput, 'categoryError'),
    validateField('content', contentInput, 'contentError'),
  ];

  return results.every(Boolean);
}

function bindFormEvents(article) {
  const form = $('articleForm');
  const titleInput = $('title');
  const authorInput = $('author');
  const categoryInput = $('category');
  const contentInput = $('content');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const valid = validateForm();
    if (!valid) return;

    if (article) {
      article.title = titleInput.value.trim();
      article.author = authorInput.value.trim();
      article.category = categoryInput.value.trim();
      article.content = contentInput.value.trim();
      article.updatedAt = Date.now();
      saveData();
      navigate(`#/article/${article.id}`);
    } else {
      const newArticle = {
        id: generateId(),
        title: titleInput.value.trim(),
        author: authorInput.value.trim(),
        category: categoryInput.value.trim(),
        content: contentInput.value.trim(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      articles.push(newArticle);
      saveData();
      navigate(`#/article/${newArticle.id}`);
    }
  });

  $('cancelBtn').addEventListener('click', () => {
    if (article) {
      navigate(`#/article/${article.id}`);
    } else {
      navigate('#/');
    }
  });

  titleInput.addEventListener('input', () => validateField('title', titleInput, 'titleError'));
  authorInput.addEventListener('input', () => validateField('author', authorInput, 'authorError'));
  categoryInput.addEventListener('input', () => validateField('category', categoryInput, 'categoryError'));
  contentInput.addEventListener('input', () => validateField('content', contentInput, 'contentError'));
}

function deleteArticle(id) {
  articles = articles.filter(a => a.id !== id);
  comments = comments.filter(c => c.articleId !== id);
  saveData();
  navigate('#/');
  renderList();
}

function addComment(articleId, author, content) {
  const comment = {
    id: generateId(),
    articleId,
    author,
    content,
    createdAt: Date.now(),
  };
  comments.push(comment);
  saveData();
  const article = getArticleById(articleId);
  if (article) renderDetail(article);
}

function deleteComment(id) {
  const comment = comments.find(c => c.id === id);
  if (!comment) return;
  comments = comments.filter(c => c.id !== id);
  saveData();
  const article = getArticleById(comment.articleId);
  if (article) renderDetail(article);
}

function init() {
  loadData();
  window.addEventListener('hashchange', router);
  router();
}

init();