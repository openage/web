import { signal, WritableSignal } from '@angular/core';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';

import { ListComponent } from './list.component';
import { ContextService } from '../../core/services/context.service';
import { TransformService } from '../../core/services/transform.service';
import { StringService } from '../../core/services';
import { ContentService } from '../../core/services/content.service';
import { NavService } from '../../core/services/nav.service';
import { ConstantService } from '../../core/services/constant.service';
import { DataService } from '../../core/services/data.service';

describe('ListComponent', () => {
  let component: ListComponent;
  let fixture: ComponentFixture<ListComponent>;
  let contextData: WritableSignal<Map<string, any>>;
  let currentSessionId: string | undefined;
  const template = '<div class="custom-applications">{{name}}</div>';
  const constantService = {
    templates: { get: jasmine.createSpy('get') }
  };
  const contentService = {
    inject: jasmine.createSpy('inject').and.callFake((_template: string, data: any) =>
      `<div class="custom-applications">${Array.isArray(data)
        ? data.map((row: any) => `<span>${row.name}</span>`).join('')
        : data.name}</div>`)
  };
  const dataService = {
    remove: jasmine.createSpy('remove').and.returnValue(Promise.resolve(true))
  };

  beforeEach(async () => {
    contextData = signal(new Map<string, any>());
    currentSessionId = 'current-session';
    constantService.templates.get.calls.reset();
    contentService.inject.calls.reset();
    dataService.remove.calls.reset();
    dataService.remove.and.returnValue(Promise.resolve(true));
    constantService.templates.get.and.callFake(async (code: string) =>
      code.endsWith('.skeleton') ? '<div>Loading applications</div>' : template);

    await TestBed.configureTestingModule({
      imports: [ListComponent],
      providers: [
        {
          provide: ContextService,
          useValue: {
            data: contextData,
            hasPermission: () => true,
            session: () => currentSessionId ? { id: currentSessionId } : undefined
          }
        },
        { provide: Router, useValue: { navigateByUrl: jasmine.createSpy('navigateByUrl') } },
        { provide: Location, useValue: { path: () => '/console/applications' } },
        { provide: TransformService, useValue: { apply: (rows: any[]) => rows } },
        { provide: DataService, useValue: dataService },
        { provide: StringService, useValue: { inject: (_value: any) => _value } },
        { provide: ContentService, useValue: contentService },
        { provide: NavService, useValue: { goto: jasmine.createSpy('goto') } },
        { provide: ConstantService, useValue: constantService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ListComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render rows with the configured HTML template', async () => {
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' }
    });

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(constantService.templates.get).toHaveBeenCalledWith('applications');
    expect(contentService.inject).toHaveBeenCalledWith(template, [{ name: 'Console' }]);
    expect(fixture.nativeElement.querySelector('.custom-applications')?.textContent).toContain('Console');
  });

  it('should resolve nested data paths and pass template context to each row', async () => {
    contextData.set(new Map([['application', {
      code: 'console',
      services: [{ code: 'directory', name: 'Directory' }]
    }]]));
    fixture.componentRef.setInput('value', 'application.services');
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: {
        code: 'application-services-table',
        context: { applicationCode: 'application.code' }
      }
    });

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(contentService.inject).toHaveBeenCalledWith(template, [{
      code: 'directory',
      name: 'Directory',
      __template: { applicationCode: 'console' }
    }]);
  });

  it('should refresh a nested list when its parent data emits an update', async () => {
    const changes = new Subject<void>();
    const application: any = {
      code: 'console',
      services: [{ code: 'directory', name: 'Directory' }],
      subscribe: changes.subscribe.bind(changes)
    };
    contextData.set(new Map([['application', application]]));
    fixture.componentRef.setInput('value', 'application.services');
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'application-services-table' }
    });

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    application.services = [{ code: 'drive', name: 'Drive' }];
    changes.next();
    fixture.detectChanges();

    expect(contentService.inject.calls.mostRecent().args[1]).toEqual(application.services);
  });

  it('should render the built-in table when no template is configured', () => {
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [{ key: 'name', label: 'Name' }]
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.list-table .header')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.list-table .data-row .name')?.textContent).toContain('Console');
    expect(fixture.nativeElement.querySelector('.custom-applications')).toBeNull();
  });

  it('should show the configured skeleton while a context-bound value is loading', async () => {
    let resolveTemplate!: (value: string) => void;
    constantService.templates.get.and.callFake((code: string) => code.endsWith('.skeleton')
      ? Promise.resolve('<div>Loading applications</div>')
      : new Promise(resolve => { resolveTemplate = resolve; }));

    fixture.componentRef.setInput('value', 'applications');
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' },
    });
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')?.textContent).toContain('Loading applications');

    resolveTemplate(template);
    contextData.set(new Map([['applications', [{ name: 'Console' }]]]));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.custom-applications')?.textContent).toContain('Console');
  });

  it('should finish loading when a subscribable page emits its updated state', async () => {
    let emitPage!: (page: any) => void;
    const page = {
      items: [] as any[],
      subscribe: (callback: (value: any) => void) => {
        emitPage = callback;
      }
    };
    fixture.componentRef.setInput('value', page);
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' }
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeTruthy();

    page.items = [{ name: 'Console' }];
    emitPage(page);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.custom-applications')?.textContent).toContain('Console');
  });

  it('should render page items when the page resolved before the list subscribed', async () => {
    const page = {
      items: [{ name: 'Console' }],
      limit: 1,
      count: 1,
      subscribe: jasmine.createSpy('subscribe')
    };
    fixture.componentRef.setInput('value', page);
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' }
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.subscribe).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.custom-applications')?.textContent).toContain('Console');
  });

  it('should render a table without configured actions', () => {
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [{ key: 'name', label: 'Name' }]
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.list-table .header .name')?.textContent).toContain('Name');
    expect(fixture.nativeElement.querySelector('.list-table .data-row .name')?.textContent).toContain('Console');
    expect(fixture.nativeElement.querySelector('.actions')).toBeNull();

    spyOn(component.changed, 'emit');
    component.onSubmit([]);
    expect(component.changed.emit).toHaveBeenCalledWith([{ name: 'Console' }]);
  });

  it('should show expandable row details without requiring an action column', () => {
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [{ key: 'name', label: 'Name' }],
      details: { fields: [{ key: 'name', label: 'Name' }] }
    });
    fixture.detectChanges();

    const detailsButton = fixture.nativeElement.querySelector('.list-details-action-col button');
    expect(detailsButton?.textContent).toContain('View details');
    expect(fixture.nativeElement.querySelector('.list-details-heading')?.textContent).toContain('Details');

    detailsButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.list-row-details')?.textContent).toContain('Console');
  });

  it('should render the complete list from a template without fields', async () => {
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' }
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.list-template .custom-applications')?.textContent)
      .toContain('Console');
    expect(fixture.nativeElement.querySelector('.list-table')).toBeNull();
  });

  it('should render input and HTML table fields', () => {
    const row = { name: 'Console', description: '<strong>Applications</strong>' };
    fixture.componentRef.setInput('value', [row]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [
        { key: 'name', label: 'Name', control: 'input' },
        { key: 'description', label: 'Description', control: 'html' }
      ]
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('oa-text-input')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.description strong')?.textContent).toBe('Applications');
    component.setFieldValue(component.cols[0], row, 'Updated');
    expect(row.name).toBe('Updated');
  });

  it('should report template mode when the skeleton asset is missing', async () => {
    constantService.templates.get.and.callFake(async (code: string) =>
      code.endsWith('.skeleton') ? '' : template);
    fixture.componentRef.setInput('value', [{ name: 'Console' }]);
    fixture.componentRef.setInput('options', {
      view: 'template',
      template: { code: 'applications' }
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load list template');
  });

  it('should show selected row details and confirm configured remote removal', async () => {
    const sessions = [
      { id: 'current-session', user: { email: 'current@example.com' }, expiry: '2026-11-28T10:00:00Z' },
      { id: 'other-session', user: { email: 'other@example.com' }, expiry: '2026-11-29T10:00:00Z' }
    ];
    const source = { provider: 'oa', src: ':directory/sessions' };
    fixture.componentRef.setInput('value', sessions);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [
        { key: 'user.email', label: 'User' },
        {
          key: 'action',
          label: 'Actions',
          config: { actions: [{ code: 'remove', title: 'Expire session', icon: 'logout' }] }
        }
      ],
      details: {
        fields: [
          { key: 'user.email', label: 'User' },
          { key: 'expiry', label: 'Expires' }
        ]
      },
      remove: {
        source,
        preventCurrentSession: true,
        confirmationMessage: 'Expire this session?',
        successMessage: 'Session expired.'
      }
    });
    fixture.detectChanges();

    const otherSession = component.rows.find(item => item.id === 'other-session');
    expect(otherSession).toBeDefined();
    component.toggleDetails(otherSession);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.list-row-details')?.textContent).toContain('other@example.com');
    expect(component.actionsFor(otherSession).some(action => action.code === 'remove')).toBe(true);

    const expireButton = fixture.nativeElement.querySelector('.list-remove-action');
    expect(expireButton?.textContent).toContain('Expire session');
    expireButton.click();
    fixture.detectChanges();
    expect(dataService.remove).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.list-remove-confirmation')?.textContent)
      .toContain('Expire this session?');

    await component.confirmRemove(otherSession);
    fixture.detectChanges();

    expect(dataService.remove).toHaveBeenCalledWith('other-session', source);
    expect(component.rows.some(item => item.id === 'other-session')).toBe(false);
    expect(component.operationMessage).toBe('Session expired.');
  });

  it('should hide and reject removal of the current session', () => {
    const currentSession = { id: 'current-session', user: { email: 'current@example.com' } };
    fixture.componentRef.setInput('value', [currentSession]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [
        { key: 'user.email', label: 'User' },
        {
          key: 'action',
          label: 'Actions',
          config: { actions: [{ code: 'remove', title: 'Expire session', icon: 'logout' }] }
        }
      ],
      details: { fields: [{ key: 'user.email', label: 'User' }] },
      remove: {
        source: { provider: 'oa', src: ':directory/sessions' },
        preventCurrentSession: true
      }
    });
    fixture.detectChanges();

    const row = component.rows[0];
    component.toggleDetails(row);
    component.onRemove(row);
    fixture.detectChanges();

    expect(component.actionsFor(row).some(action => action.code === 'remove')).toBe(false);
    expect(component.operationError).toContain('current session');
    expect(dataService.remove).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Current session');
  });

  it('should disable protected removal when the active session cannot be identified', () => {
    currentSessionId = undefined;
    const row = { id: 'other-session', user: { email: 'other@example.com' } };
    fixture.componentRef.setInput('value', [row]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [
        { key: 'user.email', label: 'User' },
        {
          key: 'action',
          label: 'Actions',
          config: { actions: [{ code: 'remove', title: 'Expire session', icon: 'logout' }] }
        }
      ],
      details: { fields: [{ key: 'user.email', label: 'User' }] },
      remove: {
        source: { provider: 'oa', src: ':directory/sessions' },
        preventCurrentSession: true
      }
    });
    fixture.detectChanges();

    component.toggleDetails(component.rows[0]);
    component.onRemove(component.rows[0]);

    expect(component.actionsFor(component.rows[0]).some(action => action.code === 'remove')).toBe(false);
    expect(component.operationError).toContain('could not be verified');
    expect(dataService.remove).not.toHaveBeenCalled();
  });

  it('should keep a row and show an error when remote removal fails', async () => {
    dataService.remove.and.returnValue(Promise.reject(new Error('request failed')));
    const row = { id: 'other-session', user: { email: 'other@example.com' } };
    fixture.componentRef.setInput('value', [row]);
    fixture.componentRef.setInput('options', {
      view: 'table',
      fields: [
        { key: 'user.email', label: 'User' },
        {
          key: 'action',
          label: 'Actions',
          config: { actions: [{ code: 'remove', title: 'Expire session', icon: 'logout' }] }
        }
      ],
      details: { fields: [{ key: 'user.email', label: 'User' }] },
      remove: {
        source: { provider: 'oa', src: ':directory/sessions' },
        preventCurrentSession: true,
        errorMessage: 'The session could not be expired. Try again.'
      }
    });
    fixture.detectChanges();

    component.toggleDetails(component.rows[0]);
    component.onRemove(component.rows[0]);
    await component.confirmRemove(component.rows[0]);
    fixture.detectChanges();

    expect(component.rows).toHaveLength(1);
    expect(component.rows[0].removalError).toBe('The session could not be expired. Try again.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('The session could not be expired');
  });
});
