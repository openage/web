import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { AppComponent } from './app.component';
import { ContextService } from '../lib/oa/core/services/context.service';
import { NavService } from '../lib/oa/core/services/nav.service';
import { UxService } from '../lib/oa/core/services/ux.service';

describe('AppComponent', () => {
  let pageState: WritableSignal<any>;

  beforeEach(async () => {
    pageState = signal<any>(null);
    const context = {
      page: pageState,
      application: signal<any>(null),
      theme: signal<any>(null),
      isProcessing: signal(false),
      underMaintenance: signal(false),
      getPageMeta: (key: string) => key.split('.').reduce((value: any, part) => value?.[part], pageState()?.meta),
      getAppMeta: () => undefined
    };

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: ContextService, useValue: context },
        { provide: NavService, useValue: { init: jasmine.createSpy('init') } },
        { provide: UxService, useValue: { init: jasmine.createSpy('init'), addStyle: jasmine.createSpy('addStyle') } },
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: {} }
      ]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have the 'oa' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('oa');
  });

  it('respects enabled, disabled, and default visibility for shared page headers', () => {
    pageState.set({
      meta: {
        header: { enabled: false },
        'context-bar': { enabled: false }
      }
    });
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;

    expect(app.header()).toBeFalse();
    expect(app.contextBar()).toBeFalse();

    pageState.set({
      meta: {
        header: { disabled: true },
        'context-bar': { disabled: true }
      }
    });
    expect(app.header()).toBeFalse();
    expect(app.contextBar()).toBeFalse();

    pageState.set({ meta: {} });
    expect(app.header()).toBeTrue();
    expect(app.contextBar()).toBeTrue();
  });
});
