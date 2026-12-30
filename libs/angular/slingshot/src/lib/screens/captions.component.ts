import { Component } from '@angular/core';
import { injectProject } from '../state/route-state';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-captions',
    imports: [StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="4"
            [back]="['/slingshot', project().id, 'finish']"
        />
        <div class="scroll"><h1>Captions</h1></div>
    `,
})
export class CaptionsComponent {
    protected readonly project = injectProject();
}
