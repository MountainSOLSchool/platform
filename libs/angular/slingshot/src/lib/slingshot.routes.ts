import type { Route, Routes } from '@angular/router';
import { CameraComponent } from './screens/camera.component';
import { FilmComponent } from './screens/film.component';
import { FinishComponent } from './screens/finish.component';
import { FootageComponent } from './screens/footage.component';
import { HomeComponent } from './screens/home.component';
import { IdeaComponent } from './screens/idea.component';
import { IdeasComponent } from './screens/ideas.component';
import { LayoutComponent } from './screens/layout.component';
import { PlanComponent } from './screens/plan.component';
import { ProjectComponent } from './screens/project.component';
import { SceneComponent } from './screens/scene.component';
import { SendComponent } from './screens/send.component';
import { ShellComponent } from './screens/shell.component';
import { VoiceComponent } from './screens/voice.component';
import { ClipPictures } from './state/clip-pictures';
import { IdeaBrowser } from './state/idea-browser';
import { InstallHint } from './state/install-hint';
import { Notices } from './state/notices';
import { Recordings } from './state/recordings';
import {
    hasScenes,
    ideaExists,
    projectExists,
    questionExists,
    sceneExists,
} from './state/route-state';
import { SlingshotStore } from './state/slingshot-store';

const titled = (title: string): string => `${title} | Slingshot video maker`;

const scene = (
    path: string,
    title: string,
    component: Route['component']
): Route => ({
    path,
    title: titled(title),
    component,
    canActivate: [sceneExists],
});

export const slingshotRoutes: Routes = [
    {
        path: '',
        component: ShellComponent,
        providers: [
            Notices,
            SlingshotStore,
            Recordings,
            IdeaBrowser,
            InstallHint,
            ClipPictures,
        ],
        children: [
            {
                path: '',
                pathMatch: 'full',
                title: 'Slingshot video maker | Mountain SOL',
                component: HomeComponent,
            },
            {
                path: ':projectId',
                canActivate: [projectExists],
                children: [
                    {
                        path: '',
                        pathMatch: 'full',
                        title: titled('Your video'),
                        component: ProjectComponent,
                    },
                    {
                        path: 'ideas',
                        title: titled('Pick an idea'),
                        component: IdeasComponent,
                    },
                    {
                        path: 'ideas/:ideaId',
                        title: titled('An idea'),
                        component: IdeaComponent,
                        canActivate: [ideaExists],
                    },
                    {
                        path: 'plan/:question',
                        title: titled('Plan'),
                        component: PlanComponent,
                        canActivate: [questionExists],
                    },
                    {
                        path: 'layout',
                        title: titled('Pick a layout'),
                        component: LayoutComponent,
                    },
                    {
                        path: 'film',
                        title: titled('Film'),
                        component: FilmComponent,
                        canActivate: [hasScenes],
                    },
                    scene('film/:scene', 'Film a scene', SceneComponent),
                    scene('film/:scene/camera', 'Camera', CameraComponent),
                    scene(
                        'film/:scene/footage',
                        'Nature footage',
                        FootageComponent
                    ),
                    scene('voice/:scene', 'Voice', VoiceComponent),
                    {
                        path: 'finish',
                        title: titled('Finish'),
                        component: FinishComponent,
                        canActivate: [hasScenes],
                        canDeactivate: [
                            (finish: FinishComponent) => finish.canLeave(),
                        ],
                    },
                    {
                        path: 'send',
                        title: titled('Send it in'),
                        component: SendComponent,
                    },
                    { path: '**', redirectTo: '' },
                ],
            },
        ],
    },
];
