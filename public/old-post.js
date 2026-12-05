// Old-post banner: shows "This post is from YYYY, N years ago" once a post is 5+ years old.
// Runs synchronously right after the <aside>, so the banner never shifts the layout.
(function (s) {
  var e = s && s.previousElementSibling, d, n, y;
  if (!e || !e.dataset.date) return;
  d = new Date(e.dataset.date);
  n = new Date();
  y = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() * 32 + n.getUTCDate() < d.getUTCMonth() * 32 + d.getUTCDate()) y--;
  e.hidden = y < 5;
  if (y >= 5) e.textContent = 'This post is from ' + d.getUTCFullYear() + ', ' + y + ' years ago. Links, tools and advice may be out of date.';
})(document.currentScript);
