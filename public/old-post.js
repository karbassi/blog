// Appends "(N years ago)" to a post's date line, from its <time class="dt-published">.
// Same year math as src/lib/age.ts. Exits early on pages without a post date or posts under a year old.
(function () {
  var t = document.querySelector('.h-entry .post-meta time.dt-published'), d, n, y, e;
  if (!t || !t.dateTime) return;
  d = new Date(t.dateTime);
  n = new Date();
  y = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() * 32 + n.getUTCDate() < d.getUTCMonth() * 32 + d.getUTCDate()) y--;
  if (y < 1) return;
  e = document.createElement('span');
  e.className = 'post-age';
  e.textContent = '(' + new Intl.RelativeTimeFormat('en').format(-y, 'year') + ')';
  t.closest('.post-meta').append(e);
})();
