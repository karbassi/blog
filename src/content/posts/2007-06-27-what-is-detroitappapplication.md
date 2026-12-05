---
title: What is detroit.app.Application?
date: 2007-06-27
type: article
tags: [google, javascript]
changes:
  - date: 2026-12-05
    note: "The \"new version\" link to the Google Docs & Spreadsheets blog announcement now points to an Internet Archive copy. Removed the \"javascript source\" link, a Google Docs script file that is gone with no archived copy, and changed \"(notice the link might change)\" to \"(the link has since gone)\"."
---

Recently [Google Docs & Spreadsheets] released a [new version] of their wonderful application. It's a wonderful new interface and foreshadows what Google Docs is going to turn into.

Like always, I went snooping around to see what I could find. It's usually fun to see what they didn't implement yet. Taking a look at the javascript source (the link has since gone) I found something very interesting.

```javascript
ac[_P].Ca = function()
{
   throw Error("[detroit.app.Application] Not implemented");
};
```

Apart from it being "Google Code" (no useful variable names), it shows that their is an application called "detroit.app" being developed. There is a [Google Sales office in Detroit], but apart from that, I could not find anything related.

Most applications will have a codename before it's final release. So now our part is to figure out what "detroit.app.Application" is.

> **Update:** There seems to be many calls to "detroit.ui." however. One of them is "detroit.ui.Pager". The name "detroit" could be the code-name for the next release.

[Google Docs & Spreadsheets]: https://docs.google.com
[new version]: https://web.archive.org/web/20070629184907/http://google-d-s.blogspot.com/2007/06/entirely-new-way-to-stay-organized.html
[Google Sales office in Detroit]: https://maps.google.com/maps?q=2000+Town+Center,+Suite+1900,+Southfield,+MI+(Google+Detroit)
