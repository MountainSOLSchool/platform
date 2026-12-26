# class-pages

Public pages for Mountain SOL's classes, made for search engines and shared links: `/our-classes` lists each semester on offer, and every published class has its own page with an Enroll button. They are plain HTML and work without JavaScript.

The `classPages` Cloud Function (`libs/firebase/enrollment-functions/class-pages`) serves them at https://enrollment.mountainsol.org/our-classes. To see them with made-up classes:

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

## Serving them

- `classPages` loads the classes, calls `respond` and sends the result. It's a plain `onRequest`, because `Functions.endpoint` refuses visitors without an `Origin` header.
- `firebase.json` sends `/our-classes` and everything under it to the function. Its `Cache-Control` rule for them must come after the portal's `no-store` rule for `/**`: the last match wins and replaces what the function sends. Hosting does this for 200s only, so errors keep the function's `no-store`. The emulator does it for every answer.
- Hosting keeps each page for 10 minutes, so an edited class can take that long to change.
- The portal's `robots.txt` names the sitemap.
- When a class changes shape, check a real page in Google's Rich Results Test.
