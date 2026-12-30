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
export {
    CannotMakeVideoError,
    RecordingError,
    SaveFailedError,
    StorageFullError,
    UnreadableFileError,
} from './errors';
export { Player, type PlayerOptions } from './player';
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
