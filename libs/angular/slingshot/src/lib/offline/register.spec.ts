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

const icons = () =>
    Array.from(
        document.querySelectorAll('link[rel="apple-touch-icon"]'),
        (link) => link.getAttribute('href')
    );

it('dresses only the Slingshot pages, and offers no install', () => {
    const fixture = TestBed.createComponent(AroundTheScreensComponent);
    expect(icons()).toEqual(['/slingshot/icon-180.png']);
    expect(document.querySelector('[rel="manifest"]')).toBeNull();
    fixture.destroy();
    expect(icons()).toEqual([]);
    expect(document.querySelector('[data-slingshot]')).toBeNull();
});
