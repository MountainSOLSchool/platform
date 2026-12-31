# The video engine's interface

Plain TypeScript, no Angular. The screens only use what `movie/index.ts` exports:

- `saveMedia(blob): Promise<string>`: saves a recording, returns its key. Throws `StorageFullError`, or `SaveFailedError` when the phone is not full but saving did not work. So do the other functions that save.
- `loadMedia(key): Promise<Blob | undefined>`, `deleteMedia(key): Promise<void>`
- `loadProjects(): Promise<Project[] | undefined>`: newest first, undefined when nothing was ever saved here. Rejects when they could not be read; then keep showing what is there, not the example
- `saveProject(project): Promise<void>`, `removeProject(id): Promise<void>`: each project is its own record, so two tabs can save different ones
- `keepStorage(): Promise<boolean>`: asks the browser not to clear the work away, true when it agreed. The first project and the first recording saved in a visit ask by themselves.
- `totalSeconds(project): number`
- `sceneAt(project, t): { index: number; localTime: number; start: number }` (`index` is -1 on the card)
- `class Player(project, canvas, { from?, to?, isSilent? })`: `ready: Promise<void>`, `play()`, `stop()`, `destroy()`, `isPlaying`, `onEnd?: () => void`, `onTime?: (t) => void`, `missingSound: string[]` (names of scenes whose voice or talking cannot be heard, known after `ready`), `showStart(sceneIndex, start)` (redraws while trimming)
- `canMakeVideo(): boolean`
- `makeVideo(project, onProgress, signal?): Promise<Blob>`: throws `CannotMakeVideoError`, also when a voice is missing or the clip of a `live` scene has no sound
- `openCamera(facing: 'user' | 'environment'): Promise<MediaStream>`, `openMicrophone(): Promise<MediaStream>`
- `record(stream, { kind: 'video' | 'audio', maxSeconds, onTime }): { done: Promise<Blob>; stop(): void; wasInterrupted: boolean }`
- `clipFromFile(blob, seconds): Promise<Clip>`: a photo or a video, saved. Throws `UnreadableFileError`.
- `voiceFromFile(blob): Promise<Voice>`: throws `UnreadableFileError`
- `drawFilmstrip(clip: VideoClip, canvas): Promise<void>`

Also exported:

- `isStorageLasting(): Promise<boolean>`: false in browsers that store nothing, where the work is lost once the page is closed
- `RecordingError`: `record(...).done` rejects with it when it is shorter than a second. It resolves early, with what there is, when the camera is taken away or the page is hidden. `wasInterrupted` is then true.
- `Player.isSilent` can be changed between plays. `onEnd` is also called when hiding the page stops the playing.

Good to know:

- `play()` must be called right from a tap, or phones stay silent.
- The screen that opened a camera or microphone stops its tracks.
- `makeVideo` pauses while the page is hidden. Aborting throws the signal's `AbortError`.
- `loadProjects` clears away recordings that no project uses and that are older than a day.
- Text in the video uses the font `Archivo` in weights 700 and 900, which the page has to provide.
