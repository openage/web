import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConstantService } from '../../services/constant.service';
import { ContextService } from '../../services/context.service';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  const applicationHeaderLayout = { code: 'header', sections: [] };
  let getPageMeta: jasmine.Spy;

  beforeEach(() => {
    getPageMeta = jasmine.createSpy('getPageMeta').and.callFake((key: string) => {
      if (key === 'header.layout') {
        return applicationHeaderLayout;
      }
      return undefined;
    });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ContextService,
          useValue: {
            errors: signal([]),
            role: signal(null),
            device: signal(null),
            getPageMeta
          }
        },
        { provide: ConstantService, useValue: { populate: jasmine.createSpy('populate').and.resolveTo({}) } }
      ]
    });
  });

  it('should create', () => {
    const component = TestBed.runInInjectionContext(() => new HeaderComponent());
    expect(component).toBeTruthy();
  });

  it('uses the inherited application header layout when the page only configures visibility', () => {
    const component = TestBed.runInInjectionContext(() => new HeaderComponent());
    component.ngOnInit();

    expect(component.layout).toBe(applicationHeaderLayout);
    expect(getPageMeta).toHaveBeenCalledWith('header.layout');
  });
});
