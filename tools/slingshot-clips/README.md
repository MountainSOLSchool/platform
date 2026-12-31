# Free clips for the Slingshot video maker

Short public domain clips that students can use when they can't film something themselves. The list is `libs/angular/slingshot/src/lib/content/clips.ts`. `sources.json` says which original each one was cut from, and at which second.

**Only public domain.** National Geographic wants all content to be "original or copyright-free". The first clips are National Park Service videos that archive.org marks with the Public Domain Mark. Stock sites like Pexels are free to use but still copyrighted, so leave them out.

**The files are not in Git.** They are in each project's storage under `slingshot/clips/`, an `.mp4` (720x1280, H.264, no sound, up to 4 MB) and a `.jpg` (240 px wide) for each. They are readable by everyone, like class photos.

| Project    | Has the clips                                      |
| ---------- | -------------------------------------------------- |
| dev        | since December 31, 2026                            |
| production | **not yet: copy them before releasing the picker** |

    gcloud storage cp "gs://mountain-sol-platform-dev.firebasestorage.app/slingshot/clips/*" gs://mountain-sol-platform.appspot.com/slingshot/clips/
    gcloud storage objects update "gs://mountain-sol-platform.appspot.com/slingshot/clips/*" --add-acl-grant=entity=allUsers,role=READER

**Adding one:** watch it to the end. Leave out faces, logos, words in the picture and jumps to another shot. Crop around the subject. Name it for what it shows, and say where it was filmed. Never put a different clip under a name that was used before.
