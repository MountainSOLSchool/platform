import type { Route, Routes } from '@angular/router';
import { BeginComponent } from './screens/begin.component';
import { CameraComponent } from './screens/camera.component';
import { CaptionsComponent } from './screens/captions.component';
import { ClipsComponent } from './screens/clips.component';
import { EffectsComponent } from './screens/effects.component';
import { FilmComponent } from './screens/film.component';
import { FinishComponent } from './screens/finish.component';
import { FootageComponent } from './screens/footage.component';
import { GroupComponent } from './screens/group.component';
import { HomeComponent } from './screens/home.component';
import { IdeaComponent } from './screens/idea.component';
import { IdeasComponent } from './screens/ideas.component';
import { LayoutComponent } from './screens/layout.component';
import { MoveComponent } from './screens/move.component';
import { PlanComponent } from './screens/plan.component';
import { ProjectComponent } from './screens/project.component';
import { SceneComponent } from './screens/scene.component';
import { SendComponent } from './screens/send.component';
import { ShellComponent } from './screens/shell.component';
import { SoundComponent } from './screens/sound.component';
import { VoiceComponent } from './screens/voice.component';
import { ClipPictures } from './state/clip-pictures';
import { IdeaBrowser } from './state/idea-browser';
import { StorageWarning } from './state/storage-warning';
import { Notices } from './state/notices';
import { ShownPhotoGroup } from './state/photo-group';
import { ShownClips } from './state/shown-clips';
import { Recordings } from './state/recordings';
import {
    hasScenes,
    ideaExists,
    projectExists,
    questionExists,
    sceneExists,
    topicExists,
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
            ShownPhotoGroup,
            ShownClips,
            StorageWarning,
            ClipPictures,
        ],
        children: [
            {
                path: '',
                pathMatch: 'full',
                title: 'National Geographic Slingshot Challenge | Mountain SOL',
                component: HomeComponent,
            },
            {
                path: 'group',
                title: titled('Register your class or group'),
                component: GroupComponent,
            },
            {
                path: 'topics',
                title: titled('Topics'),
                component: IdeasComponent,
            },
            {
                path: 'topics/:ideaId',
                title: titled('A topic'),
                component: IdeaComponent,
                canActivate: [topicExists],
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
                        title: titled('Choose a topic'),
                        component: IdeasComponent,
                    },
                    {
                        path: 'ideas/:ideaId',
                        title: titled('A topic'),
                        component: IdeaComponent,
                        canActivate: [ideaExists],
                    },
                    {
                        path: 'begin',
                        title: titled('From a topic to your story'),
                        component: BeginComponent,
                    },
                    {
                        path: 'plan/:question',
                        title: titled('Plan'),
                        component: PlanComponent,
                        canActivate: [questionExists],
                    },
                    {
                        path: 'layout',
                        title: titled('Choose a layout'),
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
                        'Mountain SOL photos',
                        FootageComponent
                    ),
                    scene(
                        'film/:scene/clips',
                        'Free nature clips',
                        ClipsComponent
                    ),
                    scene('voice/:scene', 'Voice', VoiceComponent),
                    {
                        path: 'move',
                        title: titled('Continue on another phone'),
                        component: MoveComponent,
                    },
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
                        path: 'sound',
                        title: titled('Music and sound'),
                        component: SoundComponent,
                        canActivate: [hasScenes],
                    },
                    {
                        path: 'captions',
                        title: titled('Captions'),
                        component: CaptionsComponent,
                        canActivate: [hasScenes],
                    },
                    {
                        path: 'effects',
                        title: titled('Effects'),
                        component: EffectsComponent,
                        canActivate: [hasScenes],
                    },
                    {
                        path: 'send',
                        title: titled('Send in your video'),
                        component: SendComponent,
                    },
                    { path: '**', redirectTo: '' },
                ],
            },
        ],
    },
];
