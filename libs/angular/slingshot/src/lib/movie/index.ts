export { canMakeVideo, makeVideo } from './export';
export {
    openCamera,
    openMicrophone,
    record,
    type Recording,
    type RecordingOptions,
} from './capture';
export { clipFromFile, drawFilmstrip, voiceFromFile } from './clips';
export { openDraft, packDraft } from './draft-file';
export { loadImage } from './elements';
export {
    CannotMakeVideoError,
    RecordingError,
    SaveFailedError,
    StorageFullError,
    UnreadableFileError,
} from './errors';
export { MUSIC_PLACE, soundKinds } from './mixing';
export { Player, type PlayerOptions } from './player';
export {
    keepMusicFile,
    keepSong,
    loadSample,
    playSample,
    SongError,
} from './songs';
export {
    deleteMedia,
    isStorageLasting,
    keepStorage,
    loadMedia,
    loadProjects,
    removeProject,
    saveMedia,
    saveProject,
} from './storage';
export { sceneAt, totalSeconds, type SceneMoment } from './time';
