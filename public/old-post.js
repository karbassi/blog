// Old-post note: on posts 5+ years old, appends "N years old, may be outdated" to the date line.
// Reads the post's <time class="dt-published">; exits early anywhere else.
(function () {
  var t = document.querySelector('.h-entry .post-meta time.dt-published'), d, n, y, e;
  if (!t || !t.dateTime) return;
  d = new Date(t.dateTime);
  n = new Date();
  y = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() * 32 + n.getUTCDate() < d.getUTCMonth() * 32 + d.getUTCDate()) y--;
  if (y < 5) return;
  e = document.createElement('span');
  e.className = 'old-post';
  e.textContent = y + ' years old, may be outdated';
  e.title = 'Published ' + y + ' years ago. Links, tools and advice may be out of date.';
  t.closest('.post-meta').append(e);
})();
