---
title: Uninstall Inquisitor and/or Glims
date: 2008-10-16
type: article
tags: [mac, bash]
changes:
  - date: 2026-12-05
    note: "The Inquisitor link (inquisitorx.com) now points to an Internet Archive copy. Removed the Flickr link around the opening screenshot; the photo page is gone with no archived copy, and the image itself stays."
---

![1]

Recently I've giving [Glims] a try. Even though it **tries** to combine what Inquisitor and Saft both do into one single free application, I was very disappointed in the ease of use and look.

Before trying Glims, I had to uninstall (remove) [Inquisitor] that was already running on my version of [Webkit] and Safari. To do this, I opened up terminal and typed the following commands (with my password that is):

```bash
sudo rm -rf "/Library/InputManagers/Inquisitor/"
sudo rm -rf "/Library/Receipts/inquisitor*"
sudo rm -rf "~/Library/Application Support/Inquisitor/"
```

After couple hours of use, I wanted to switch back to Inquisitor, which meant that I had to remove Glims. To do that action, I pulled up terminal, yet again, and typed the follow:

```bash
sudo rm -rf "/Library/InputManagers/Glims/"
sudo rm -rf "~/Library/Application Support/Glims/"
```

That should take care of everything, leaving my computer nice and clean.

[1]: /blog/assets/img/posts/2008-10-16/schoschie.jpg "Schoschie vs. Apple"
[Glims]: https://www.machangout.com/
[Inquisitor]: https://web.archive.org/web/20080516031026/http://www.inquisitorx.com/safari/
[Webkit]: https://www.webkit.org
