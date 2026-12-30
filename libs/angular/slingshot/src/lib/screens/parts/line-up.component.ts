import { Component, input } from '@angular/core';
import type { Project } from '../../model';

/** Offers to match the captions to the moments the words are said. */
@Component({ selector: 'sol-line-up', template: '' })
export class LineUpComponent {
    readonly project = input.required<Project>();
}
