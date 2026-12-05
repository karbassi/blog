// Click-to-load YouTube facade. Swaps <a class="yt-facade" data-yt="VIDEO_ID"> for a youtube-nocookie iframe.
// Without JS (or with a modified click) the link just opens the video on YouTube.
(function () {
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a.yt-facade[data-yt]');
    var f;
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault();
    f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(a.dataset.yt) + '?autoplay=1';
    f.title = a.dataset.title || 'YouTube video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.style.cssText = 'display:block;width:100%;aspect-ratio:4/3;border:0';
    a.replaceWith(f);
    f.focus();
  });
})();
