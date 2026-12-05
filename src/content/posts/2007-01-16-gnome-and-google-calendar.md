---
title: Gnome and Google Calendar
date: 2007-01-16
type: article
tags: [linux, google]
changes:
  - date: 2026-12-05
    note: "Three links now point to Internet Archive copies because the pages are gone: the lukewarmtapioca \"Google Calendar and Ubuntu\" post, Bryan Clark's gnome.org homepage, and his \"Mashing Google Calendar and GNOME\" post."
---

Britt Selvitelle writes on how to combine [Google Calendar and Ubuntu]. His post is based on [Bryan Clark's] post on [Mashing Google Calendar and GNOME][1].

Let's get down to business.

First open up a `terminal` by going to **Applications > Accessories > Terminal** (in Ubuntu) or press `Alt + F2` and type in `terminal`. Now that you have a terminal open, let's get down to viewing your history.

Ubuntu users type:

```bash
/usr/lib/evolution-webcal/evolution-webcal $GOOGLE_ICAL_URL
```

For any other [GNOME][2] environment:

```bash
/usr/libexec/evolution-webcal $GOOGLE_ICAL_URL
```

I hope you notice the difference.

[Google Calendar and Ubuntu]: https://web.archive.org/web/20070321234654/http://lukewarmtapioca.com/2006/12/8/google-calendar-meet-ubuntu
[Bryan Clark's]: https://web.archive.org/web/20070208174822/https://www.gnome.org/~clarkbw/
[1]: https://web.archive.org/web/20070123020305/https://www.gnome.org/~clarkbw/blog/Mashing_Google_Calendar_and_GNOME
[2]: https://www.gnome.org/
