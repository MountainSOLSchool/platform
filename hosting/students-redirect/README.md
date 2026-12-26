# students.mountainsol.org

The student portal used to live here. This site only sends people on, so links they saved still work:

| Old address             | Goes to                                             |
| ----------------------- | --------------------------------------------------- |
| `/units/student/<link>` | that child's learning path in the enrollment portal |
| `/units`                | the staff Student Units tool                        |
| anything else           | Account → Students                                  |

It isn't part of the usual deploy and shouldn't need to change. To deploy it by hand, from this folder:

```bash
firebase deploy --only hosting --project mountain-sol-platform
```

Every address redirects, so nobody should see `site/404.html`. It's there because Firebase needs a folder to deploy, and Git ignores any folder named `public` in this repository.
