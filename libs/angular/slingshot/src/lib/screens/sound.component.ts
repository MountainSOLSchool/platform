import { Component } from '@angular/core';
import { injectProject } from '../state/route-state';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-sound',
    imports: [StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="4"
            [back]="['/slingshot', project().id, 'finish']"
        />
        <div class="scroll"><h1>Music and sound</h1></div>
    `,
})
export class SoundComponent {
    protected readonly project = injectProject();
}
