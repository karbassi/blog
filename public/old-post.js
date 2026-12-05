// Old-post banner: inserts "This post is from YYYY, N years ago" once a post is 5+ years old.
// Loaded as <script src data-date> where the banner belongs; runs synchronously, so nothing shifts.
(function (s) {
  var d, n, y, e;
  if (!s || !s.dataset.date) return;
  d = new Date(s.dataset.date);
  n = new Date();
  y = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() * 32 + n.getUTCDate() < d.getUTCMonth() * 32 + d.getUTCDate()) y--;
  if (y < 5) return;
  e = document.createElement('aside');
  e.className = 'old-post-banner';
  e.setAttribute('role', 'note');
  e.textContent = 'This post is from ' + d.getUTCFullYear() + ', ' + y + ' years ago. Links, tools and advice may be out of date.';
  s.before(e);
})(document.currentScript);
