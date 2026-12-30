import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { registerSlingshotOffline } from './register';

@Component({ template: '' })
class AroundTheScreensComponent {
    constructor() {
        registerSlingshotOffline();
        registerSlingshotOffline();
    }
}

const manifests = () =>
    Array.from(document.querySelectorAll('link[rel="manifest"]'), (link) =>
        link.getAttribute('href')
    );

it('can be installed from the Slingshot pages only', () => {
    const fixture = TestBed.createComponent(AroundTheScreensComponent);
    expect(manifests()).toEqual(['/slingshot/manifest.webmanifest']);
    fixture.destroy();
    expect(manifests()).toEqual([]);
    expect(document.querySelector('[data-slingshot]')).toBeNull();
});
