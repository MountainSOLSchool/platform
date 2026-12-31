import type { Project } from '../model';
import { drawScene, type Picture } from './draw';
import { sceneAt } from './time';

/**
 * Keeps the last picture of a scene, without its caption. The way to the next
 * scene shows it when its clip is already closed.
 */
export class LastPicture {
    private canvas?: HTMLCanvasElement;
    private index?: number;

    constructor(
        private readonly width: number,
        private readonly height: number
    ) {}

    /** Call it with every picture. Only those near the end cost any work. */
    notice(
        project: Project,
        t: number,
        picture: Picture | undefined,
        margin: number
    ): void {
        const { index, localTime } = sceneAt(project, t);
        const scene = project.scenes[index];
        const isLast = index === project.scenes.length - 1;
        if (!scene?.cut || isLast || localTime < scene.seconds - margin) {
            return;
        }
        this.keep(project, index, localTime, picture);
    }

    keep(
        project: Project,
        index: number,
        localTime: number,
        picture: Picture | undefined
    ): void {
        this.canvas ??= document.createElement('canvas');
        if (this.canvas.width !== this.width) {
            this.canvas.width = this.width;
            this.canvas.height = this.height;
        }
        const context = this.canvas.getContext('2d');
        if (context) {
            drawScene(context, project, index, localTime, picture);
            this.index = index;
        }
    }

    /** The picture to come from in this scene, if it was kept. */
    before(index: number): HTMLCanvasElement | undefined {
        return index > 0 && this.index === index - 1 ? this.canvas : undefined;
    }

    forget(): void {
        this.index = undefined;
    }

    /** iPhones free a canvas only once it is empty. */
    close(): void {
        this.forget();
        if (this.canvas) {
            this.canvas.width = this.canvas.height = 0;
        }
    }
}
