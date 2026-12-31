# Topic photos for the Slingshot video maker

Each topic shows a real photo printed in two inks on cream paper: dots of its area's color and dots of navy. This replaces drawings that were made with AI, which some families and students mind.

**Only photos by Mountain SOL that are already on its website or Facebook page, or in the public domain (CC0 included).** No recognizable students. The photo has to show what the topic is about, its own page must fit too because students can open it, and still be clear as dots at the size of a phone card: one big subject, plain background.

**Adding or changing one**

1. Put the original in a folder as `<topic id>.jpg`. Originals aren't in Git.
2. Add it to `sources.json`: its area, where it came from, and `crop` (center across, center down, share of the width, each 0 to 1). `ink` replaces the area's color, only where the color is the point, as for orange creeks.
3. `python3 tools/slingshot-topics/print.py <folder> <topic id>` writes the `.webp` and removes the topic's drawing. Needs Pillow and numpy.
4. Add who took it to `libs/angular/slingshot/src/lib/content/idea-photos.ts`.

**Still a drawing, because no clear free photo was found:** ramps.
