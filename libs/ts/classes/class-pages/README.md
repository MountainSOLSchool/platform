# class-pages

Public pages for Mountain SOL's classes, made for search engines and shared links: `/our-classes` lists each semester on offer, and every published class has its own page with an Enroll button. They are plain HTML and work without JavaScript.

**Prototype: nothing serves these pages yet.** See them with made-up classes:

```bash
npx nx run classes-class-pages:preview   # http://localhost:4310/our-classes
```

## How it works

`respond(path, semesters, now)` answers any address under `/our-classes`, including the sitemap. It reads no database.

| Class is                      | Page                                                             | In the listing and sitemap |
| ----------------------------- | ---------------------------------------------------------------- | -------------------------- |
| Open                          | Enroll button to `/enroll/classes?add=<class id>`                | Yes                        |
| For information only          | "Email us" button                                                | Yes                        |
| Full, or enrollment closed    | Says so, and links to the other classes                          | Yes                        |
| Over                          | Says so, and asks search engines to drop it (`noindex`)          | No                         |
| Unpublished, or never existed | 404 with a link to the listing                                   | No                         |
| Renamed                       | The old address redirects: the ID finds the class, not the title | Yes, at the new address    |

Teachers, enrolled counts and units are never printed; a test checks.

## To go live

Not before the new enrollment is open to families.

1. Add a `classPages` Cloud Function in its own library: load the semesters through `_toPublicClass`, call `respond`, send the result. Use plain `onRequest`, because `Functions.endpoint` refuses visitors without an `Origin` header. Load past semesters too, or pages of finished classes become 404s.
2. In `firebase.json`, send `/our-classes` and `/our-classes/**` to it, before the `**` rewrite. Add a `Cache-Control` header rule for those paths and check the response on dev: the portal's `no-store` rule for `/**` may otherwise win, and then every visit runs the function.
3. Add a `robots.txt` to the portal that names `/our-classes/sitemap.xml`. Today that address returns the portal's own page.
4. Link to the pages from www.mountainsol.org, and submit the sitemap in Google Search Console.
5. Check a real class in Google's Rich Results Test.
